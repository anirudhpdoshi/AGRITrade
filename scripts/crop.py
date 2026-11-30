#!/usr/bin/env python3
"""USDA NASS weekly Crop Progress, tracked (owner, Nov 30 2026).

Source: the official report text on USDA's ESMIS archive (esmis.nal.usda.gov / usda.library.cornell.edu, publication
8336h188j) — public, keyless. Released Mondays 4:00 PM ET (Tuesday after a Monday holiday), April to late November.

Per report, the national ("18 States") rows of:
  * condition  — corn, soybeans, winter wheat, spring wheat: very poor … excellent, good/excellent (G/E), and the same
                 for the previous week and the previous year as NASS prints them
  * progress   — every stage NASS lists for those crops (planted, emerged, silking, harvested …): this week, last week,
                 last year and the 5-year average
Everything is the report's own number. The market read is a RULE (a G/E drop of 2+ points = supportive, harvest well
behind average = supportive short term, ahead = pressure …) and is labelled inference wherever it is shown. Analyst
"trade expectations" are not public data, so they are not shown.

Archive: crop.json on the orphan branch `crop` — one record per release, kept for the season chart. Run:
  python scripts/crop.py [--dry-run] [--backfill]
"""
import json, os, re, subprocess, sys, time
from datetime import date, datetime, timedelta, timezone
from zoneinfo import ZoneInfo

import requests

ETZ = ZoneInfo("America/Toronto")
UA = {"User-Agent": "Mozilla/5.0 (AGRITrade desk; contact via repository)"}
BASE = "https://esmis.nal.usda.gov"
PUB = BASE + "/publication/crop-progress"
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WT = os.path.join(ROOT, ".crop-wt")
BRANCH = "crop"
CROPS = {"corn": "corn", "soybean": "soybeans", "soybeans": "soybeans", "winter wheat": "winter_wheat", "spring wheat": "spring_wheat"}
NAMES = {"corn": "Corn", "soybeans": "Soybeans", "winter_wheat": "Winter wheat", "spring_wheat": "Spring wheat"}
MARKET = {"corn": "corn", "soybeans": "soybeans", "winter_wheat": "wheat", "spring_wheat": "wheat"}
STAGES = ["planted", "emerged", "headed", "jointed", "silking", "blooming", "setting pods", "dough", "dented", "coloring",
          "dropping leaves", "mature", "harvested"]   # season order, used to pick the stage that matters now


def get(url):
    for i in range(3):
        try:
            r = requests.get(url, headers=UA, timeout=45)
            if r.status_code == 200:
                return r
        except requests.RequestException:
            pass
        time.sleep(3 * (i + 1))
    raise RuntimeError(f"{url}: unreachable")


def num(x):
    x = x.strip()
    return 0 if x == "-" else int(x) if re.fullmatch(r"\d+", x) else None


def row(lines, i0, label):
    for ln in lines[i0:i0 + 60]:
        m = re.match(r"^\s*" + label + r"\s*\.*:(.*)$", ln)
        if m:
            return [num(v) for v in m.group(1).split()]
        if ln.startswith("-  Represents") or (ln and not ln[0].isspace() and "Selected States" in ln):
            break
    return None


def parse(txt, url=""):
    m = re.search(r"Released (\w+ \d{1,2}, \d{4})", txt)
    if not m:
        raise ValueError("no release date")
    rel = datetime.strptime(m.group(1), "%B %d, %Y").date()
    week = rel - timedelta(days=(rel.weekday() + 1) % 7 or 7)   # the Sunday the survey week ended
    lines = txt.replace("\r", "").split("\n")
    cond, prog = {}, {}
    for i, ln in enumerate(lines):
        t = re.match(r"^(Corn|Soybeans?|Winter Wheat|Spring Wheat) (.+?) - Selected States", ln)
        if not t:
            continue
        crop, what = CROPS[t.group(1).lower()], t.group(2).strip().lower()
        if what == "condition":
            n = row(lines, i + 1, r"\d+ States")
            if not n or len(n) < 5 or None in n[:5]:
                continue
            pw, py = row(lines, i + 1, "Previous week"), row(lines, i + 1, "Previous year")
            ge = lambda r: r[3] + r[4] if r and len(r) >= 5 and None not in r[3:5] else None
            cond[crop] = {"vp": n[0], "p": n[1], "f": n[2], "g": n[3], "e": n[4], "ge": ge(n), "pvp": n[0] + n[1],
                          "ge_wk": ge(pw), "ge_yr": ge(py)}
        else:
            n = row(lines, i + 1, r"\d+ States")
            if n and len(n) >= 4 and n[2] is not None:   # NA for last year / the average is kept as missing, not dropped
                prog.setdefault(crop, {})[what] = {"ly": n[0], "lw": n[1], "tw": n[2], "avg": n[3]}
    if not cond and not prog:
        raise ValueError("no crop tables found")
    return {"released": rel.isoformat(), "week": week.isoformat(), "url": url, "cond": cond, "prog": prog}


def listing(pages):
    out = []
    for p in range(pages):
        t = get(PUB + (f"?page={p}" if p else "")).text
        out += ["/" + u for u in re.findall(r'(sites/default/release-files/\d+/prog\d+[^"]*\.txt)', t)]
    res = sorted(set(out), key=lambda u: int(re.search(r"release-files/(\d+)/", u).group(1)))   # oldest -> newest
    return [BASE + u for u in res]


def read(r, crop):
    """Rule-based read of one report for one crop (labelled inference in the UI)."""
    c, pr, notes, s = r["cond"].get(crop), r["prog"].get(crop) or {}, [], 0
    if c and c.get("ge_wk") is not None:
        d = c["ge"] - c["ge_wk"]
        if d <= -2:
            s += 1; notes.append(f"condition down {abs(d)} pts on the week — a smaller crop is supportive")
        elif d >= 2:
            s -= 1; notes.append(f"condition up {d} pts on the week — a bigger crop is pressure")
    live = [(st, v) for st, v in pr.items() if v["tw"] is not None and 0 < v["tw"] < 100]
    if live:
        st, v = max(live, key=lambda x: STAGES.index(x[0]) if x[0] in STAGES else -1)
        gap = v["tw"] - v["avg"] if v.get("avg") is not None else 0
        if st in ("harvested", "planted") and abs(gap) >= 5:
            if gap < 0:
                s += 1 if st == "harvested" else 0
                notes.append(f"{st} {abs(gap)} pts behind the 5-yr average" + (" — slower harvest selling is supportive short term" if st == "harvested" else " — late planting adds yield risk"))
            else:
                s -= 1 if st == "harvested" else 0
                notes.append(f"{st} {gap} pts ahead of average" + (" — faster harvest brings hedge selling" if st == "harvested" else ""))
    return {"score": s, "lean": "supportive" if s > 0 else "pressure" if s < 0 else "neutral", "notes": notes}


def facts(errs=None):
    """The latest report as desk facts (for the cue engine / WHY line / signals card)."""
    try:
        r = parse(get(listing(1)[-1]).text)
    except Exception as e:
        if errs is not None:
            errs["facts:nass-crop"] = str(e)[:140]
        return []
    ts = datetime(*map(int, r["released"].split("-")), 16, 0, tzinfo=ETZ).astimezone(timezone.utc).isoformat(timespec="seconds")
    out = []
    for crop in ("corn", "soybeans", "winter_wheat", "spring_wheat"):
        c, pr = r["cond"].get(crop), r["prog"].get(crop) or {}
        if not c and not pr:
            continue
        bits = []
        if c:
            bits.append(f"condition {c['ge']}% good/excellent" + (f" ({'+' if c['ge'] - c['ge_wk'] >= 0 else '−'}{abs(c['ge'] - c['ge_wk'])} pts w/w" if c.get("ge_wk") is not None else "") +
                        (f", {'+' if c['ge'] - c['ge_yr'] >= 0 else '−'}{abs(c['ge'] - c['ge_yr'])} vs last year)" if c.get("ge_yr") is not None else ")" if c.get("ge_wk") is not None else ""))
        live = sorted(pr.items(), key=lambda x: STAGES.index(x[0]) if x[0] in STAGES else -1)
        if live:
            st, v = live[-1]
            bits.append(f"{st} {v['tw']}%" + (f" (avg {v['avg']}%" + (f", last year {v['ly']}%)" if v.get("ly") is not None else ")") if v.get("avg") is not None else ""))
        rd = read(r, crop)
        k = MARKET[crop]
        out.append({"id": f"nass-{crop}-{r['week']}", "src": "USDA NASS", "ts": ts, "url": PUB,
                    "title": f"{NAMES[crop]} {'; '.join(bits)}, week ended {datetime.fromisoformat(r['week']):%b %-d} — USDA Crop Progress",
                    "markets": [k] + (["soymeal", "soyoil"] if k == "soybeans" else []), "bias": {k: {"supportive": "up", "pressure": "down"}.get(rd["lean"], "")},
                    "drivers": ["harvest" if live and live[-1][0] in ("harvested", "planted") else "weather"], "key": {"crop": crop, **(c or {})}})
    return out


def main():
    now = datetime.now(timezone.utc)
    arch = load()
    PV = 2   # parser version: a change re-reads every archived report
    if arch.get("v") != PV:
        arch = {}
    have = {r["url"] for r in arch.get("reports", [])}
    urls = listing(4 if ("--backfill" in sys.argv or len(have) < 25) else 1)
    new = 0
    for u in urls:
        if u in have:
            continue
        try:
            arch.setdefault("reports", []).append(parse(get(u).text, u)); new += 1
        except Exception as e:
            print(f"! {u}: {e}")
        time.sleep(0.5)
    R = sorted({r["released"]: r for r in arch.get("reports", [])}.values(), key=lambda r: r["released"])
    for r in R:
        r["read"] = {c: read(r, c) for c in set(r["cond"]) | set(r["prog"])}
    body = {"v": PV, "updated_at": now.isoformat(timespec="seconds"), "source": "USDA NASS Crop Progress (ESMIS archive, official report text)",
            "release_rule": "Mondays 4:00 PM ET, April–November (Tuesday after a Monday holiday)", "reports": R[-60:],
            "method": "Numbers are the report's national rows. The lean is a rule: condition down 2+ pts w/w = supportive, up 2+ = pressure; harvest 5+ pts behind average = supportive short term, ahead = pressure. Inference, not a signal."}
    print(f"{new} new report(s); {len(R)} in archive; latest {R[-1]['released'] if R else '-'}")
    if "--dry-run" in sys.argv:
        json.dump(body, open("/tmp/crop.json", "w"), indent=1); return
    if new or not arch.get("reports"):
        publish(body)


def load():
    try:
        r = subprocess.run(["git", "show", f"origin/{BRANCH}:crop.json"], cwd=ROOT, capture_output=True, text=True)
        if r.returncode != 0:
            subprocess.run(["git", "fetch", "-q", "--depth", "1", "origin", f"{BRANCH}:refs/remotes/origin/{BRANCH}"], cwd=ROOT, capture_output=True)
            r = subprocess.run(["git", "show", f"origin/{BRANCH}:crop.json"], cwd=ROOT, capture_output=True, text=True)
        return json.loads(r.stdout) if r.returncode == 0 else {}
    except Exception:
        return {}


def sh(*a, cwd=None, check=True):
    return subprocess.run(list(a), cwd=cwd, check=check, capture_output=True, text=True)


def publish(body):
    for k, v in (("user.name", "desk-crop-bot"), ("user.email", "41898282+github-actions[bot]@users.noreply.github.com")):
        sh("git", "config", k, v, cwd=ROOT)
    sh("rm", "-rf", WT, check=False); sh("git", "worktree", "prune", cwd=ROOT, check=False)
    exists = sh("git", "ls-remote", "--exit-code", "--heads", "origin", BRANCH, cwd=ROOT, check=False).returncode == 0
    if exists:
        sh("git", "fetch", "-q", "--depth", "1", "origin", f"{BRANCH}:refs/remotes/origin/{BRANCH}", cwd=ROOT, check=False)
        sh("git", "worktree", "add", "-f", "-B", BRANCH, WT, f"origin/{BRANCH}", cwd=ROOT)
    else:
        sh("git", "worktree", "add", "--detach", WT, cwd=ROOT)
        sh("git", "checkout", "-q", "--orphan", BRANCH, cwd=WT); sh("git", "rm", "-rfq", ".", cwd=WT, check=False)
    with open(os.path.join(WT, "crop.json"), "w", encoding="utf-8") as f:
        json.dump(body, f, separators=(",", ":"), ensure_ascii=False)
    sh("git", "add", "crop.json", cwd=WT)
    sh("git", "commit", "-q", *([] if not exists else ["--amend"]), "-m", "crop: " + body["updated_at"], cwd=WT)
    sh("git", "push", "-q", "-f", "origin", BRANCH, cwd=WT)


if __name__ == "__main__":
    main()

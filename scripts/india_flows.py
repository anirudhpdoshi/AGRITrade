"""India Markets — foreign portfolio investor (FPI) flows from NSDL (owner brief, Dec 1–2 2026, phase 2).

Source: NSDL FPI Monitor, the depository's public reports (www.fpi.nsdl.co.in): no login, no use restriction on the page.
  Latest.aspx   Daily Trends in FPI Investments (equity / debt / hybrid / MF / AIF: gross purchases, gross sales, net, ₹ crore
                and US$ million) and Daily Trends in FPI Derivative Trades (index / stock futures and options: buy, sell,
                contracts and ₹ crore, open interest at the end of the day).
  Monthly.aspx  the same daily tables for every reporting date of the current month.
  Yearwise.aspx?RptType=6  monthly net investment by asset class for the calendar year.
The figures are custodian-confirmed and NSDL's reporting date covers trades of the previous trading day(s) — labelled so.
FPI only: DII, proprietary and client flows and NSE participant-wise F&O open interest come from NSE reports, which are not
collected (NSE's website terms prohibit systematic automated collection without written consent).

Daily rows accumulate in inflows.json on the `inflows` branch (previous file merged by reporting date, never overwritten
with less). Runs a few times each weekday.
"""
import json, os, re, subprocess, sys, time, urllib.request
from datetime import datetime, timezone

BASE = "https://www.fpi.nsdl.co.in/web/Reports/"
PREV = "https://raw.githubusercontent.com/anirudhpdoshi/AGRITrade/inflows/inflows.json"
WT = "/tmp/inflows-wt"
H = {"User-Agent": "Mozilla/5.0 (AGRITrade desk; daily FPI report)"}
MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]
CAT = {"Equity": "equity", "Debt-General Limit": "debt_gl", "Debt-VRR": "debt_vrr", "Debt-FAR": "debt_far", "Hybrid": "hybrid", "Mutual Funds": "mf", "AIFs": "aif"}
DER = {"Index Futures": "idx_fut", "Index Options": "idx_opt", "Stock Futures": "stk_fut", "Stock Options": "stk_opt",
       "Interest Rate Futures": "irf", "Currency Futures": "ccy_fut", "Currency Options": "ccy_opt", "Commodity Futures": "cmd_fut", "Commodity Options": "cmd_opt"}
YCOLS = ["equity", "debt_gl", "debt_vrr", "debt_far", "hybrid", "mf_equity", "mf_debt", "mf_hybrid", "mf_solution", "mf_other", "aif", "total"]


def text_rows(html):
    t = re.sub(r"<script.*?</script>|<style.*?</style>", " ", html, flags=re.S | re.I)
    t = re.sub(r"<(td|th)[^>]*>", " | ", t, flags=re.I); t = re.sub(r"</tr>", "\n", t, flags=re.I); t = re.sub(r"<[^>]+>", " ", t)
    t = t.replace("&nbsp;", " ").replace("&amp;", "&"); t = re.sub(r"[ \t\r]+", " ", t)
    return [l.strip() for l in t.split("\n") if l.strip()]


def num(x):
    x = x.strip().replace(",", "")
    if not x or x in ("-", "--"): return None
    neg = x.startswith("(") and x.endswith(")")
    try: v = float(x.strip("()"))
    except ValueError: return None
    return -v if neg else v


def iso(d):   # 01-Dec-2026 -> 2026-12-01
    return datetime.strptime(d, "%d-%b-%Y").date().isoformat()


def parse_daily(lines):
    """-> {date: {"cash": {cat: {route: [buy, sell, net_cr, net_usd]}}, "fx": rate, "der": {prod: [buyC, buyCr, sellC, sellCr, oiC, oiCr]}}}"""
    out, mode, date, cat = {}, None, None, None
    for l in lines:
        if "Daily Trends in FPI Investments" in l: mode = "cash"; continue
        if "Daily Trends in FPI Derivative Trades" in l: mode = "der"; continue
        if "Reporting Date" in l and "Debt/Equity" in l: mode = "cash"; continue      # archive pages carry the table without the title
        if not l.startswith("|"): continue
        c = [x.strip() for x in l.strip("|").split("|")]
        if c and re.match(r"\d\d-[A-Z][a-z]{2}-\d{4}$", c[0]):
            date = iso(c[0]); c = c[1:]
        if date is None or mode is None: continue
        D = out.setdefault(date, {"cash": {}, "der": {}})
        if mode == "cash":
            if c and c[0] in CAT: cat = CAT[c[0]]; c = c[1:]
            if c and c[0] == "Total":
                v = [num(x) for x in c[1:5]]
                if all(x is not None for x in v) and "total" not in D["cash"]: D["cash"]["total"] = {"Sub-total": v}   # archive pages end with a month total: keep the day's own
                continue
            if cat and len(c) >= 5:
                v = [num(x) for x in c[1:5]]
                if all(x is not None for x in v): D["cash"].setdefault(cat, {})[c[0]] = v
                if len(c) >= 6 and "Rs." in c[5]:
                    try: D["fx"] = float(c[5].replace("Rs.", "").strip())
                    except ValueError: pass
        elif mode == "der":
            if c and c[0] in DER and len(c) >= 7:
                v = [num(x) for x in c[1:7]]
                if all(x is not None for x in v): D["der"][DER[c[0]]] = v
    return {d: v for d, v in out.items() if v["cash"] or v["der"]}


def fix_total(day):
    """The day's total must equal the sum of its asset classes; a month total parsed into a day is replaced by that sum."""
    c = day.get("cash") or {}
    subs = [c[k]["Sub-total"] for k in CAT.values() if k in c and "Sub-total" in c[k]]
    if not subs: return
    sm = [round(sum(x[i] for x in subs), 2) for i in range(4)]
    t = (c.get("total") or {}).get("Sub-total")
    if not t or abs(t[2] - sm[2]) > 1 or abs(t[0] - sm[0]) > 1: c["total"] = {"Sub-total": sm}


def parse_year(lines):
    """Calendar-year page -> (year, {month: {col: ₹ crore}})"""
    blob = " ".join(lines)
    m = re.search(r"Monthly FPI Net Investments \(Calendar Year - (\d{4})\)", blob)
    if not m: return None, {}
    yr = int(m.group(1)); out = {}
    for i, mn in enumerate(MONTHS):
        mm = re.search(r"\|\s*" + mn + r"\s*((?:\|\s*-?[\d,.]+\s*){12})", blob)
        if not mm: continue
        v = [num(x) for x in mm.group(1).strip().strip("|").split("|")]
        if len(v) == 12 and all(x is not None for x in v):
            out["%d-%02d" % (yr, i + 1)] = dict(zip(YCOLS, v))
    return yr, out


ARCH = BASE + "Archive.aspx"


def archive_month(sess, last_day):
    """NSDL's archive returns every reporting date of a month up to the date asked (an ASP.NET postback: the page's hidden
    fields + hdnDate + the 'View Report' event)."""
    h = sess.get(ARCH, headers=H, timeout=40).text
    f = {k: v for k, v in re.findall(r'<input[^>]*name="([^"]+)"[^>]*value="([^"]*)"', h) if k != "txtDate"}
    f.update(hdnDate=last_day.strftime("%d-%b-%Y"), hdnFlag="", __EVENTTARGET="btnSubmit1", __EVENTARGUMENT="")
    r = sess.post(ARCH, data=f, headers=H, timeout=90); r.raise_for_status()
    return parse_daily(text_rows(r.text))


def get(u):
    req = urllib.request.Request(u, headers=H)
    with urllib.request.urlopen(req, timeout=40) as r:
        return r.read().decode("utf-8", "replace")


def sh(*a, cwd=None, check=True):
    from gitretry import run as _run   # retries transient network errors on git push / fetch only
    return _run(a, cwd=cwd, check=check)


def main():
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    dry = "--dry-run" in sys.argv
    now = datetime.now(timezone.utc)
    try: prev = json.loads(urllib.request.urlopen(PREV + "?t=" + str(int(time.time())), timeout=30).read())
    except Exception: prev = {}
    daily = prev.get("daily", {}) or {}; months = prev.get("months", {}) or {}
    errs = []
    for page in ("Monthly.aspx", "Latest.aspx"):
        try:
            for d, v in parse_daily(text_rows(get(BASE + page))).items():
                old = daily.get(d) or {}
                if len(json.dumps(v)) >= len(json.dumps(old)) * 0.8: daily[d] = v   # never replace a fuller day with less
        except Exception as e:
            errs.append(f"{page}: {type(e).__name__}: {str(e)[:100]}")
    # one-time backfill of daily history from Jan 2025 (owner, Dec 2: trend and average lines need history); a few months per run
    import calendar, requests
    done = set(prev.get("backfilled") or []); todo = []
    y, m = 2025, 1
    while (y, m) < (now.year, now.month):
        k = "%d-%02d" % (y, m)
        if k not in done: todo.append((k, y, m))
        y, m = (y + 1, 1) if m == 12 else (y, m + 1)
    sess = requests.Session()
    for k, y, m in todo[:8]:
        try:
            got = archive_month(sess, datetime(y, m, calendar.monthrange(y, m)[1]))
            for d, v in got.items():
                if d not in daily: daily[d] = {"cash": v["cash"], "der": {}, **({"fx": v["fx"]} if v.get("fx") else {})}
            if got: done.add(k)
            else: errs.append(f"archive {k}: no rows")
            time.sleep(1.5)
        except Exception as e:
            errs.append(f"archive {k}: {type(e).__name__}: {str(e)[:80]}")
    try:
        yr, ym = parse_year(text_rows(get(BASE + "Yearwise.aspx?RptType=6")))
        months.update(ym)
    except Exception as e:
        errs.append(f"Yearwise: {type(e).__name__}: {str(e)[:100]}")
    for v in daily.values(): fix_total(v)
    daily = {k: v for k, v in daily.items() if v.get("cash") or v.get("der")}
    daily = dict(sorted(daily.items())[-600:])
    body = {"updated_at": now.isoformat(), "source": "NSDL FPI Monitor (www.fpi.nsdl.co.in) — custodian-confirmed FPI trades; a reporting date covers trades of the previous trading day(s)",
            "units": {"cash": "₹ crore: [gross purchases, gross sales, net, net US$ million]", "der": "[buy contracts, buy ₹ crore, sell contracts, sell ₹ crore, open-interest contracts, open-interest ₹ crore]"},
            "daily": daily, "months": dict(sorted(months.items())), "backfilled": sorted(done), "errors": errs}
    print(f"inflows: {len(daily)} reporting days (latest {max(daily) if daily else '-'}), {len(months)} months, errors {errs}")
    if not daily and not months: sys.exit("nothing parsed")
    if dry:
        json.dump(body, open(os.path.join(root, "inflows.dry.json"), "w"), indent=1); return
    for k, v in (("user.name", "desk-inflows-bot"), ("user.email", "41898282+github-actions[bot]@users.noreply.github.com")):
        sh("git", "config", k, v, cwd=root)
    sh("rm", "-rf", WT, check=False); sh("git", "worktree", "prune", cwd=root, check=False)
    exists = sh("git", "ls-remote", "--exit-code", "--heads", "origin", "inflows", cwd=root, check=False).returncode == 0
    if exists:
        sh("git", "fetch", "-q", "--depth", "1", "origin", "inflows:refs/remotes/origin/inflows", cwd=root, check=False)
        sh("git", "worktree", "add", "-f", "-B", "inflows", WT, "origin/inflows", cwd=root)
    else:
        sh("git", "worktree", "add", "--detach", WT, cwd=root)
        sh("git", "checkout", "-q", "--orphan", "inflows", cwd=WT); sh("git", "rm", "-rfq", ".", cwd=WT, check=False)
    with open(os.path.join(WT, "inflows.json"), "w", encoding="utf-8") as f:
        json.dump(body, f, separators=(",", ":"), ensure_ascii=False)
    sh("git", "add", "inflows.json", cwd=WT)
    sh("git", "commit", "-q", *([] if not exists else ["--amend"]), "-m", "inflows: " + body["updated_at"], cwd=WT)
    sh("git", "push", "-q", "-f", "origin", "inflows", cwd=WT)


if __name__ == "__main__":
    main()

#!/usr/bin/env python3
"""TOP 6 release watcher (owner, Dec 2 2026: "as soon as it hits wires it must be updated").
Every few minutes on reporting mornings it checks, for each bank with a scheduled results date in top6.json:
  - the bank's own results document at its usual address (RBC, CIBC, National Bank publish a PDF per quarter), and
  - SEC EDGAR 6-K filings (RBC, TD, Scotiabank, BMO, CIBC file their releases there; National Bank does not).
It records only WHEN a release appeared and WHERE (a link) -> top6_live.json on the `top6live` branch. It does not
read or guess any figure: the page shows "Released — figures being added" with the link until the sourced ledger
(top6.json) carries the numbers. Run: python scripts/top6_watch.py [--dry-run]"""
import json, os, subprocess, sys, time, urllib.request
from datetime import datetime, timezone, timedelta
import requests
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import desknet

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WT = os.path.join(ROOT, ".top6live-wt")
PREV = "https://raw.githubusercontent.com/anirudhpdoshi/AGRITrade/top6live/top6_live.json"
CIK = {"RY": "0001000275", "TD": "0000947263", "BNS": "0000009631", "BMO": "0000927971", "CM": "0001045520"}
UA = {"User-Agent": "Mozilla/5.0 (desk release watcher)"}


def doc_urls(b, fy, q):
    return {"RY": [f"https://www.rbc.com/investor-relations/_assets-custom/pdf/{fy}q{q}release.pdf"],
            "CM": [f"https://www.cibc.com/content/dam/cibc-public-assets/about-cibc/investor-relations/pdfs/quarterly-results/{fy}/q{q}{str(fy)[2:]}newsrelease-en.pdf"],
            "NA": [f"https://www.nbc.ca/content/dam/bnc/a-propos-de-nous/relations-investisseurs/resultats-trimestriels/{fy}/comm-q{q}-{fy}.pdf"]}.get(b, [])


def live(u):
    try:
        r = requests.head(u, headers=UA, timeout=20, allow_redirects=True)
        return r.status_code == 200 and "pdf" in r.headers.get("content-type", "pdf")
    except Exception:
        return False


def sec_6k(b, since, day=None):
    try:
        j = requests.get(f"https://data.sec.gov/submissions/CIK{CIK[b]}.json", headers=desknet.sec_ua(Accept="application/json"), timeout=30).json()
    except Exception:
        return []
    R, out = j["filings"]["recent"], []
    for i in range(min(40, len(R["form"]))):
        if R["form"][i] != "6-K" or R["filingDate"][i] < since:
            continue
        doc, desc = R["primaryDocument"][i], (R["primaryDocDescription"][i] or "")
        txt = (doc + " " + desc).lower()
        # results-day 6-K: named for earnings/results, or (TD files its release as an exhibit, e.g. ex994.htm) an exhibit filed on the scheduled day
        acc = R["accessionNumber"][i].replace("-", "")
        if any(w in txt for w in ("earning", "result", "quarter", "q1", "q2", "q3", "q4")):
            out.append({"at": R["acceptanceDateTime"][i], "u": f"https://www.sec.gov/Archives/edgar/data/{int(CIK[b])}/{acc}/{doc}", "t": desc or doc})
        elif day and R["filingDate"][i] == day:   # results day: TD files its release as an exhibit to a plainly named 6-K — link the filing
            out.append({"at": R["acceptanceDateTime"][i], "u": f"https://www.sec.gov/Archives/edgar/data/{int(CIK[b])}/{acc}/", "t": "Form 6-K filed on the results day"})
    return out


def main():
    D = json.load(open(os.path.join(ROOT, "top6.json")))
    now = datetime.now(timezone.utc)
    try:
        prev = json.loads(urllib.request.urlopen(PREV + "?t=" + str(int(time.time())), timeout=20).read())
    except Exception:
        prev = {}
    seen = prev.get("released", {})
    for e in D["events"]:
        if not e.get("next") and e.get("d", "") < (now.date() - timedelta(days=1)).isoformat():
            continue   # keep watching the day after a release so the column still gets its link
        b, d = e["b"], e["d"]
        if now.date().isoformat() < d:                       # not due yet
            continue
        fy = int(d[:4])   # Oct-31 fiscal year: Q1 (Feb/Mar), Q2 (May/Jun), Q3 (Aug) and Q4 (Dec) all fall in the FY label's calendar year
        q = {"12": 4, "11": 4, "02": 1, "03": 1, "05": 2, "06": 2, "08": 3, "09": 3}.get(d[5:7], 4)
        key = f"{b}:{fy}Q{q}"
        if key in seen:
            continue
        hit = None
        for u in doc_urls(b, fy, q):
            if live(u):
                hit = {"u": u, "t": "Bank results document", "via": "bank"}
                break
        if not hit and b in CIK:
            ks = sec_6k(b, (datetime.fromisoformat(d) - timedelta(days=1)).date().isoformat(), d)
            if ks:
                hit = {"u": ks[0]["u"], "t": ks[0]["t"], "via": "SEC 6-K", "sec_at": ks[0]["at"]}
        if hit:
            hit.update({"b": b, "per": f"Q{q} {fy}", "event": e["t"], "detected": now.isoformat(timespec="seconds")})
            seen[key] = hit
            print("released:", key, hit["via"], hit["u"])
        else:
            print("not yet:", key)
    body = {"checked": now.isoformat(timespec="seconds"), "released": seen}
    if "--dry-run" in sys.argv:
        print(json.dumps(body)[:600]); return
    if body["released"] == prev.get("released") and prev.get("checked", "")[:13] == body["checked"][:13]:
        return                                              # nothing new this hour; skip the commit
    publish(body)


def sh(*a, cwd=None, check=True):
    from gitretry import run as _run   # retries transient network errors on git push / fetch only
    return _run(a, cwd=cwd, check=check)


def publish(body):
    for k, v in (("user.name", "desk-top6-bot"), ("user.email", "41898282+github-actions[bot]@users.noreply.github.com")):
        sh("git", "config", k, v, cwd=ROOT)
    sh("rm", "-rf", WT, check=False); sh("git", "worktree", "prune", cwd=ROOT, check=False)
    exists = sh("git", "ls-remote", "--exit-code", "--heads", "origin", "top6live", cwd=ROOT, check=False).returncode == 0
    if exists:
        sh("git", "fetch", "-q", "--depth", "1", "origin", "top6live:refs/remotes/origin/top6live", cwd=ROOT, check=False)
        sh("git", "worktree", "add", "-f", "-B", "top6live", WT, "origin/top6live", cwd=ROOT)
    else:
        sh("git", "worktree", "add", "--detach", WT, cwd=ROOT)
        sh("git", "checkout", "-q", "--orphan", "top6live", cwd=WT); sh("git", "rm", "-rfq", ".", cwd=WT, check=False)
    with open(os.path.join(WT, "top6_live.json"), "w", encoding="utf-8") as f:
        json.dump(body, f, separators=(",", ":"))
    sh("git", "add", "top6_live.json", cwd=WT)
    sh("git", "commit", "-q", *([] if not exists else ["--amend"]), "-m", "top6 watch: " + body["checked"], cwd=WT)
    sh("git", "push", "-q", "-f", "origin", "top6live", cwd=WT)


if __name__ == "__main__":
    main()

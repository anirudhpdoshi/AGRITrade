"""Dev-only: download a few SEC filings (XBRL instances, earnings releases, company facts) as test fixtures for the Earnings
dashboard parser. Run by .github/workflows/sec-fixtures.yml; the files go to a workflow artifact, never to the site or repo."""
import json, os, re, sys, time
import requests
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
import desknet

H = desknet.sec_ua(**{"Accept-Encoding": "gzip, deflate"})
OUT = "fixtures"
os.makedirs(OUT, exist_ok=True)


def get(url):
    for i in range(3):
        r = requests.get(url, headers=H, timeout=60)
        if r.ok:
            return r
        time.sleep(1 + i)
    r.raise_for_status()


for t in (sys.argv[1:] or ["ADM", "AAPL"]):
    tick = get("https://www.sec.gov/files/company_tickers_exchange.json").json()
    f = tick["fields"]
    row = next(r for r in tick["data"] if r[f.index("ticker")] == t)
    cik = row[f.index("cik")]
    sub = get(f"https://data.sec.gov/submissions/CIK{cik:010d}.json").json()
    json.dump(sub, open(f"{OUT}/{t}_sub.json", "w"))
    open(f"{OUT}/{t}_facts.json", "wb").write(get(f"https://data.sec.gov/api/xbrl/companyfacts/CIK{cik:010d}.json").content)
    rf = sub["filings"]["recent"]
    want = {"10-K": 2, "10-Q": 3, "8-K": 3}
    for i, fm in enumerate(rf["form"]):
        if want.get(fm, 0) <= 0 or (fm == "8-K" and "2.02" not in (rf["items"][i] or "")):
            continue
        acc = rf["accessionNumber"][i]
        base = f"https://www.sec.gov/Archives/edgar/data/{cik}/{acc.replace('-', '')}/"
        names = [x["name"] for x in get(base + "index.json").json()["directory"]["item"]]
        if fm == "8-K":
            pick = next((n for n in names if re.search(r"ex-?99[._-]?0?1|ex991|ex99", n, re.I) and n.lower().endswith((".htm", ".html"))), None)
        else:
            pick = next((n for n in names if n.lower().endswith("_htm.xml")), None)
        if pick:
            open(f"{OUT}/{t}_{fm}_{rf['reportDate'][i]}_{acc}{os.path.splitext(pick)[1]}", "wb").write(get(base + pick).content)
            want[fm] -= 1
        time.sleep(0.3)
print(os.listdir(OUT))

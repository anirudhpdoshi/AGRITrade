"""Manual diagnostic (workflow 'Data source probe'): Bank of Montreal on the Earnings page — which IFRS XBRL facts SEC holds for
a 40-F / 6-K filer (forms, periods) and its latest 6-K filings. Publishes nothing to the site."""
import os, sys, requests
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import desknet
H = desknet.sec_ua(Accept="application/json")
cik = "0000927971"
j = requests.get(f"https://data.sec.gov/api/xbrl/companyfacts/CIK{cik}.json", headers=H, timeout=60).json()
F = j.get("facts", {})
print("taxonomies:", {k: len(v) for k, v in F.items()})
I = F.get("ifrs-full", {})
forms = {}
for tag, v in I.items():
    for unit, rows in v["units"].items():
        for r in rows:
            forms[(r.get("form"), r.get("fp"))] = forms.get((r.get("form"), r.get("fp")), 0) + 1
print("ifrs rows by form/fp:", sorted(forms.items(), key=lambda x: -x[1])[:20])
for k in ["Revenue", "ProfitLoss", "ProfitLossAttributableToOwnersOfParent", "BasicEarningsLossPerShare", "DilutedEarningsLossPerShare", "InterestIncome", "InterestExpense",
          "RevenueFromInterest", "FeeAndCommissionIncome", "Assets", "Equity", "EquityAttributableToOwnersOfParent", "CashAndCashEquivalents", "DividendsPaid", "NetCashFlowsFromUsedInOperatingActivities"]:
    if k in I:
        u = list(I[k]["units"].items())[0]
        print(k, u[0], [(r.get("fy"), r.get("fp"), r.get("form"), r.get("start"), r.get("end"), r.get("val")) for r in u[1][-5:]])
    else:
        print(k, "—")
ext = {t: v for t, v in F.items() if t not in ("ifrs-full", "dei")}
for t, v in ext.items():
    print("extension", t, len(v), sorted(v)[:40])
s = requests.get(f"https://data.sec.gov/submissions/CIK{cik}.json", headers=H, timeout=60).json()
R = s["filings"]["recent"]
print("latest filings:", [(R["form"][i], R["filingDate"][i], R["acceptanceDateTime"][i], R["primaryDocument"][i], R["primaryDocDescription"][i]) for i in range(10)])

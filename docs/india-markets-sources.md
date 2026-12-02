# India Markets — data-source registry (Dec 1 2026)

| Dataset | Source (official first) | Access | Timing | History | Terms / status in the app |
|---|---|---|---|---|---|
| Index values: NIFTY 50, BANKNIFTY, SENSEX, INDIA VIX, 32 NSE broad/sector/thematic indices | Yahoo Finance via yfinance (symbols verified from a GitHub runner, Dec 1 2026) | Free, no key | Intraday 5-min, delayed; job every 15 min 09:15–15:30 IST + EOD | Daily 5+ years for 24 indices; 12 indices intraday only (Yahoo returns no daily rows) | **Live in phase 1.** Labelled DELAYED / EOD / STALE; not an NSE licensed feed |
| Index universe, constituents, official OHLC | niftyindices.com (NSE Indices) | Website | EOD | Long | Terms clause 12: no systematic or automated data collection without express written consent; personal non-commercial use only. **Not automated.** |
| FII/DII cash-market activity (provisional, NSE and combined) | NSE reports → FII/DII | Website / report files | After the session (provisional) | Rolling | NSE website terms prohibit unauthorised systematic automated collection; NSE Data policy counts delayed/EOD/historical data as licensed market data. **Needs consent/licence.** |
| F&O participant-wise OI and volume (FII, DII, PRO, CLIENT) | NSE all-reports-derivatives (daily CSV files) | Report files | EOD | Archive by date | Same NSE terms. **Needs consent/licence.** |
| Bulk and block deals | NSE large deals; BSE deal disclosures | Website / files | Same day | Archive | Same NSE terms; BSE terms to be reviewed. **Needs consent/licence.** |
| Stock EOD (bhavcopy), delivery %, 52-week highs/lows — for stock scanners and breadth | NSE equity reports | Report files | EOD | Archive | Same NSE terms. **Needs consent/licence.** |
| FPI daily investment (equity/debt; gross purchase, sale, net ₹ cr and US$ mn; provisional vs confirmed) | NSDL FPI Monitor (fpi.nsdl.co.in), mirrored by SEBI statistics | Public web report | Daily (custodian-confirmed, previous trading day) | Monthly/CY/FY archives | Page carries no use restriction; FPI only (no DII). Candidate for phase 2. |
| Licensed real-time / EOD feeds | NSE authorised data vendors; broker APIs (personal use) | Paid / account | Real time | Vendor | Option if live data or redistribution is wanted |

Session hours and holidays: NSE 09:15–15:30 IST Mon–Fri; holidays from NSE's circular for 2026 (Dec 25 remaining). The 2027 list is published by NSE in December and is added when out.

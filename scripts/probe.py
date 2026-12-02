"""Manual diagnostic (workflow 'Data source probe'): NSE / BSE end-of-day files (owner approved a once-a-day personal-use
download, Dec 2 2026) — can a GitHub runner read them, and what do they look like. Publishes nothing to the site."""
import io, re, zipfile, requests
H = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36",
     "Accept": "*/*", "Accept-Language": "en-US,en;q=0.9", "Referer": "https://www.nseindia.com/"}
D, d2, d3 = "20261201", "01122026", "01-Dec-2026"
U = [
    f"https://nsearchives.nseindia.com/content/fo/BhavCopy_NSE_FO_0_0_0_{D}_F_0000.csv.zip",
    f"https://nsearchives.nseindia.com/content/nsccl/fao_participant_oi_{d2}.csv",
    f"https://nsearchives.nseindia.com/content/nsccl/fao_participant_vol_{d2}.csv",
    f"https://nsearchives.nseindia.com/content/fo/fii_stats_{d3}.xls",
    "https://nsearchives.nseindia.com/content/equities/bulk.csv",
    "https://nsearchives.nseindia.com/content/equities/block.csv",
    f"https://nsearchives.nseindia.com/content/CM_52_wk_High_low_{d2}.csv",
    f"https://nsearchives.nseindia.com/content/cm/BhavCopy_NSE_CM_0_0_0_{D}_F_0000.csv.zip",
    "https://www.nseindia.com/api/fiidiiTradeReact",
    f"https://www.bseindia.com/download/BhavCopy/Derivative/BhavCopy_BSE_FO_0_0_0_{D}_F_0000.CSV",
]
s = requests.Session()
try:
    r0 = s.get("https://www.nseindia.com/", headers=H, timeout=20); print("NSE home", r0.status_code, len(r0.content))
except Exception as e:
    print("NSE home ERROR", type(e).__name__, str(e)[:120])
for u in U:
    try:
        r = s.get(u, headers=H if "bseindia" not in u else {**H, "Referer": "https://www.bseindia.com/"}, timeout=40)
        b = r.content; print("=" * 90, "\n", u, r.status_code, len(b), r.headers.get("content-type"))
        if r.status_code != 200: print(b[:200]); continue
        if u.endswith(".zip"):
            z = zipfile.ZipFile(io.BytesIO(b)); n = z.namelist()[0]; t = z.read(n).decode("utf-8", "replace")
        else:
            t = b.decode("utf-8", "replace")
        lines = t.splitlines(); print(len(lines), "lines"); print("\n".join(lines[:4])[:1500])
        if "BhavCopy_NSE_FO" in u or "BSE_FO" in u:
            hits = [l for l in lines if (",NIFTY," in l or ",BANKNIFTY," in l or "SENSEX" in l) and ("IDO" in l or "OPTIDX" in l or ",CE," in l)]
            print("index option rows:", len(hits)); print("\n".join(hits[:3])[:900])
    except Exception as e:
        print(u, "ERROR", type(e).__name__, str(e)[:160])

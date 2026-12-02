"""Manual diagnostic (workflow 'Data source probe'): NIFTY Alpha 50 constituents from NSE (owner approved daily personal-use NSE
downloads, Dec 2 2026). Publishes nothing to the site."""
import requests
H = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36", "Referer": "https://www.nseindia.com/", "Accept": "application/json"}
for u in ["https://www.nseindia.com/api/equity-stockIndices?index=NIFTY%20ALPHA%2050", "https://www.nseindia.com/api/equity-stockIndices?index=NIFTY%2050"]:
    try:
        r = requests.get(u, headers=H, timeout=30); print(u, r.status_code, len(r.content))
        if r.status_code == 200:
            j = r.json(); d = j.get("data", []); print("  ", len(d), [x.get("symbol") for x in d[:8]], list(d[1].keys())[:20] if len(d) > 1 else "")
    except Exception as e:
        print(u, "ERROR", type(e).__name__, str(e)[:150])

"""Manual diagnostic (workflow 'Data source probe'): NSE archive constituent lists for NIFTY 50, NIFTY Alpha 50 and NIFTY Bank
(owner approved daily personal-use NSE downloads, Dec 2 2026). Publishes nothing to the site."""
import requests
H = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36", "Referer": "https://www.nseindia.com/"}
B = "https://nsearchives.nseindia.com/content/indices/"
for n in ["ind_nifty50list.csv", "ind_niftybanklist.csv", "ind_nifty_alpha50list.csv", "ind_niftyalpha50list.csv", "ind_nifty_alpha_50list.csv", "ind_NiftyAlpha50_list.csv",
          "ind_niftyalpha50_list.csv", "ind_nifty_Alpha_50_list.csv", "ind_niftyalpha50.csv"]:
    try:
        r = requests.get(B + n, headers=H, timeout=30); print(n, r.status_code, len(r.content)); 
        if r.status_code == 200: print("   ", r.text.splitlines()[:3])
    except Exception as e:
        print(n, "ERROR", e)
for u in ["https://www.niftyindices.com/IndexConstituent/ind_niftyalpha50list.csv", "https://archives.nseindia.com/content/indices/ind_niftyalpha50list.csv"]:
    try:
        r = requests.get(u, headers=H, timeout=30); print(u, r.status_code, len(r.content), r.text.splitlines()[:2] if r.status_code == 200 else "")
    except Exception as e:
        print(u, "ERROR", e)

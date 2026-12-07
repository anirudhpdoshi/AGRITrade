"""One-off probe (Dec 6 2026, Nasdaq / NYSE Arca 23/5 launch night): does Yahoo publish overnight-session prints?
Writes probe_overnight.txt; the workflow pushes it to the `probe` branch. Safe to delete after."""
import yfinance as yf, json
from datetime import datetime, timezone
out = {"run": datetime.now(timezone.utc).isoformat()}
for s in ["AAPL", "SPY", "QQQ", "NVDA", "TSLA", "ES=F", "^GSPC"]:
    try:
        d = yf.download(s, period="2d", interval="1m", prepost=True, progress=False, auto_adjust=False)
        d = d.dropna()
        out[s] = {"last_bar": str(d.index[-1]) if len(d) else None, "n": int(len(d)), "close": float(d["Close"].iloc[-1].iloc[0] if hasattr(d["Close"].iloc[-1], "iloc") else d["Close"].iloc[-1]) if len(d) else None}
    except Exception as e:
        out[s] = {"err": type(e).__name__ + ": " + str(e)[:120]}
    try:
        fi = yf.Ticker(s).info
        out[s]["info"] = {k: fi.get(k) for k in ("marketState", "regularMarketPrice", "postMarketPrice", "postMarketTime", "preMarketPrice", "overnightMarketPrice", "overnightMarketTime") if k in fi}
    except Exception as e:
        out[s]["info_err"] = type(e).__name__
open("probe_overnight.txt", "w").write(json.dumps(out, indent=1, default=str))
print(json.dumps(out, indent=1, default=str))

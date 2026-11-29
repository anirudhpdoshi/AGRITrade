"""Ad-hoc source diagnostics (no secrets). Output lands on the sec-audit branch as probe.txt."""
import yfinance as yf
for s in ["ZC=F", "ZCH27.CBT", "ZCZ26.CBT", "ZCU26.CBT", "ZCZ25.CBT", "ZCH25.CBT", "ZCZ24.CBT", "ZCZ22.CBT", "ZSF26.CBT", "ZSX24.CBT", "GCZ25.CMX", "CLZ25.NYM"]:
    try:
        h = yf.Ticker(s).history(period="10y", interval="1d")["Close"].dropna()
        print(s, len(h), h.index[0].date() if len(h) else "-", h.index[-1].date() if len(h) else "-", round(float(h.iloc[-1]), 3) if len(h) else "-")
    except Exception as e:
        print(s, "ERR", e)
try:
    print(yf.Ticker("ZC=F").info.get("underlyingSymbol"))
except Exception as e:
    print("info ERR", e)

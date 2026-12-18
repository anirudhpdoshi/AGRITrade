"""STD cone dashboard data (owner, Dec 18 2026) -> stdcone.json.

For every instrument on the desk's volatility-cone cards (indices, grains, oilseeds, metals, energy, USD/CAD):
  closes  the last 60 daily closes, dated. Futures use the contract Yahoo quotes now (its underlyingSymbol, e.g. ZCH27.CBT),
          so a roll never shows as a price move; if Yahoo names no contract, the continuous series is used and flagged.
  ema     EMA 9 / 20 / 50 / 100 / 200 aligned with those 60 closes, computed on ~15 months of the same series
          (k = 2/(n+1), seeded with the first n-close simple average — the desk's EMA convention); null where the
          history is too short for that period.
The page adds the live price from world.json and computes σ and the cones itself. Run by ranges.yml after the US close.
"""
import json, math, sys
from datetime import datetime, timezone

import yfinance as yf

INST = {
    "spx": "^GSPC", "ndx": "^NDX", "dji": "^DJI", "rut": "^RUT", "nifty": "^NSEI", "banknifty": "^NSEBANK", "sensex": "^BSESN",
    "gold": "GC=F", "silver": "SI=F", "platinum": "PL=F", "palladium": "PA=F", "copper": "HG=F",
    "corn": "ZC=F", "wheat": "ZW=F", "kcwheat": "KE=F", "soy": "ZS=F", "soyoil": "ZL=F", "soymeal": "ZM=F",
    "wti": "CL=F", "brent": "BZ=F", "natgas": "NG=F", "rbob": "RB=F", "heatoil": "HO=F",
    "usdcad": "CAD=X",
}
KEEP, EMAS = 60, (9, 20, 50, 100, 200)


def ema_series(c, n):
    out = [None] * len(c)
    if len(c) < n:
        return out
    k, e = 2 / (n + 1), sum(c[:n]) / n
    out[n - 1] = e
    for i in range(n, len(c)):
        e += k * (c[i] - e)
        out[i] = e
    return out


def history(sym):
    h = yf.Ticker(sym).history(period="15mo", interval="1d", auto_adjust=False)
    return [(x.strftime("%Y-%m-%d"), float(v)) for x, v in zip(h.index, h["Close"].astype(float)) if v == v and v > 0]


def one(id_, sym):
    contract, rows = None, None
    if sym.endswith("=F"):
        try:
            cs = (yf.Ticker(sym).info or {}).get("underlyingSymbol")
            if cs and cs != sym:
                r = history(cs)
                cont = history(sym)
                if len(r) >= 30 and cont and abs(r[-1][1] / cont[-1][1] - 1) < 0.03:
                    contract, rows = cs, r
        except Exception as e:
            print(f"  {id_}: contract lookup failed ({type(e).__name__})")
    if rows is None:
        rows = history(sym)
    if len(rows) < 25:
        raise ValueError(f"only {len(rows)} closes")
    c = [v for _, v in rows]
    ema = {str(n): [None if v is None else round(v, 6) for v in ema_series(c, n)[-KEEP:]] for n in EMAS}
    return {"sym": sym, "contract": contract, "continuous": sym.endswith("=F") and contract is None,
            "closes": [[d, round(v, 6)] for d, v in rows[-KEEP:]], "ema": ema, "n_hist": len(rows)}


def main():
    out, err = {}, {}
    for id_, sym in INST.items():
        try:
            out[id_] = one(id_, sym)
            print(f"  {id_:10s} {out[id_]['contract'] or sym:12s} {len(out[id_]['closes'])} closes, history {out[id_]['n_hist']}")
        except Exception as e:
            err[id_] = f"{type(e).__name__}: {e}"[:160]
            print(f"  {id_}: skipped — {err[id_]}")
    if not out:
        print("nothing fetched — stdcone.json left unchanged"); sys.exit(1)
    try:
        prev = json.load(open("stdcone.json")).get("inst", {})
    except Exception:
        prev = {}
    for k in err:   # keep yesterday's series rather than blank a card on a one-off fetch failure
        if k in prev:
            out[k] = prev[k]
    json.dump({"updated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"), "source": "Yahoo Finance daily closes",
               "inst": out, "errors": err}, open("stdcone.json", "w"), separators=(",", ":"))


if __name__ == "__main__":
    main()

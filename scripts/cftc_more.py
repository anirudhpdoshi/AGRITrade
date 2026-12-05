#!/usr/bin/env python3
"""CFTC positioning beyond grains and CAD (owner, Dec 4 2026: "add CFTC position similar to current format across precious
metals, WTI and Bonds") -> cftc_more.json at the repo root.

Same method as the grains (ud_fx.cftc_grains) and CAD (ud_fx.cftc_fx) blocks, so the page draws them with the same chart:
  - metals and WTI crude: CFTC Disaggregated, futures only (Socrata 72hh-3qpy) — Managed Money long / short / net
  - US Treasury futures:  CFTC Traders in Financial Futures, futures only (Socrata gpe5-46if) — Leveraged Funds long / short / net
Each market: last 10 weekly bars (with the week's mean futures price from Yahoo), 1-year / 3-year percentile of the net,
% of open interest, week-over-week change, 3-year max/min and the shared positioning KPIs.
A market whose CFTC name does not match what is expected is skipped (never mislabelled); a failed market keeps last week's entry.
Run: python scripts/cftc_more.py [--dry-run]"""
import json, os, re, sys, traceback
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from ud_common import pctile, UA  # noqa: E402
import ud_fx as F  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "cftc_more.json")
DIS = ("72hh-3qpy", "m_money_positions_long_all", "m_money_positions_short_all", r"^prod_merc_positions_long", r"^prod_merc_positions_short", "Managed money")
TFF = ("gpe5-46if", "lev_money_positions_long", "lev_money_positions_short", r"^dealer_positions_long", r"^dealer_positions_short", "Leveraged funds")
# key: (group, name, CFTC code, expected name pattern, report, Yahoo futures, price scale, price label)
MKTS = {
    "gold":      ("metals", "Gold (COMEX)", "088691", r"GOLD", DIS, "GC=F", 1, "$/oz"),
    "silver":    ("metals", "Silver (COMEX)", "084691", r"SILVER", DIS, "SI=F", 1, "$/oz"),
    "platinum":  ("metals", "Platinum (NYMEX)", "076651", r"PLATINUM", DIS, "PL=F", 1, "$/oz"),
    "palladium": ("metals", "Palladium (NYMEX)", "075651", r"PALLADIUM", DIS, "PA=F", 1, "$/oz"),
    "copper":    ("metals", "Copper (COMEX)", "085692", r"COPPER", DIS, "HG=F", 1, "$/lb"),
    "wti":       ("energy", "WTI crude oil (NYMEX)", "067651", r"CRUDE OIL, LIGHT SWEET|WTI", DIS, "CL=F", 1, "$/bbl"),
    "ust2":      ("rates", "2-year T-note", "042601", r"UST 2Y|2-YEAR|2 YEAR", TFF, "ZT=F", 1, "price"),
    "ust5":      ("rates", "5-year T-note", "044601", r"UST 5Y|5-YEAR|5 YEAR", TFF, "ZF=F", 1, "price"),
    "ust10":     ("rates", "10-year T-note", "043602", r"^UST 10Y|^10-YEAR|^10 YEAR", TFF, "ZN=F", 1, "price"),
    "ust_ultra10": ("rates", "Ultra 10-year T-note", "043607", r"ULTRA 10|ULTRA UST 10", TFF, "TN=F", 1, "price"),
    "ustbond":   ("rates", "T-bond (U.S. Treasury bonds)", "020601", r"U\.?S\.? TREASURY BONDS|UST BOND|TREASURY BONDS", TFF, "ZB=F", 1, "price"),
    "ust_ultra": ("rates", "Ultra T-bond", "020604", r"ULTRA U\.?S\.? TREASURY BONDS|ULTRA UST BOND|ULTRA", TFF, "UB=F", 1, "price"),
}


def one(key):
    grp, name, code, pat, rep, ysym, sc, plab = MKTS[key]
    ds, lk, sk, clp, csp, trader = rep
    rows = F.socrata(ds, code, 160)
    mname = rows[-1].get("market_and_exchange_names", "")
    if not re.search(pat, mname.upper()):
        raise RuntimeError(f"CFTC market name {mname!r} does not match {pat!r}")
    full = []
    for r in rows:
        lo, sh = int(float(r[lk])), int(float(r[sk]))
        full.append({"date": r["report_date_as_yyyy_mm_dd"][:10], "long": lo, "short": sh, "net": lo - sh, "oi": int(float(r.get("open_interest_all") or 0))})
    ser = [dict(x) for x in full[-10:]]
    nets = [x["net"] for x in full]
    st = {"p1y": pctile(nets[-52:], nets[-1]), "p3y": pctile(nets, nets[-1]), "weeks_hist": len(nets),
          "pct_oi": round(100.0 * full[-1]["net"] / full[-1]["oi"], 1) if full[-1]["oi"] else None,
          "max3y": max(nets), "min3y": min(nets), "wow": nets[-1] - nets[-2] if len(nets) > 1 else None}
    wm = None
    try:
        cl = F._daily_closes(ysym, sc, period="4y")
        F._tag_prices(ser, cl, key)
        wm = F._week_means([x["date"] for x in full], cl)
        st["basis"] = F._fund_basis(full, wm)
    except Exception as e:
        print(f"  {key} price tags failed: {type(e).__name__}")
    try:
        st["kpi"] = F._pos_kpis(rows, lk, sk, clp, csp, means=wm)
    except Exception as e:
        print(f"  {key} KPIs failed: {type(e).__name__}")
    return {"group": grp, "name": name, "cftc_name": mname, "code": code, "report": "Disaggregated, futures only" if ds == DIS[0] else "Traders in Financial Futures, futures only",
            "trader": trader, "price": ysym, "price_unit": plab, "series": ser, "stats": st, "date": full[-1]["date"]}


def main():
    try:
        prev = json.load(open(OUT))
    except Exception:
        prev = {}
    out = {"markets": {}, "errors": {}}
    for k in MKTS:
        try:
            out["markets"][k] = one(k)
            m = out["markets"][k]
            print(f"{k}: {m['cftc_name']} · {m['date']} · net {m['series'][-1]['net']:+,}")
        except Exception as e:
            out["errors"][k] = f"{type(e).__name__}: {e}"[:200]
            print(f"! {k}: {out['errors'][k]}")
            if k in (prev.get("markets") or {}):
                out["markets"][k] = prev["markets"][k]
                out["markets"][k]["stale"] = True
    if not out["markets"]:
        raise SystemExit("no CFTC market read")
    from datetime import datetime, timezone
    out["updated_at"] = datetime.now(timezone.utc).isoformat(timespec="seconds")
    out["source"] = "CFTC Commitments of Traders via publicreporting.cftc.gov (Socrata): Disaggregated 72hh-3qpy, TFF gpe5-46if · weekly prices: Yahoo Finance futures"
    if "--dry-run" in sys.argv:
        print(json.dumps(out)[:600]); return
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(out, f, separators=(",", ":"))


if __name__ == "__main__":
    try:
        main()
    except SystemExit:
        raise
    except Exception:
        traceback.print_exc(); sys.exit(1)

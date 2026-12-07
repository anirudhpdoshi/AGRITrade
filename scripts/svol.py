#!/usr/bin/env python3
"""S&P 500 individual-stock dynamic volatility-cone engine (owner, Dec 4 2026 spec) -> svol.json + svol_cones.json.

Universe: the S&P 500 constituents and shares in scripts/data/mcap_universe.json (Wikipedia list + Yahoo shares, refreshed
weekly by mcap.py). Current members only: removed names are not on Yahoo, so the backtest carries survivorship bias (stated).
Prices: Yahoo daily OHLC, split/dividend adjusted, ~11 years.
Per stock:
  realised vol (close-to-close log returns, annualised) at 5/10/21/42/63/126/252 sessions; cone over 2Y / 5Y / 10Y windows
  (min, 5th, 25th, median, 75th, 95th, max, n) with today's reading and its percentile; EWMA (λ 0.94); Yang-Zhang 21;
  GARCH(1,1) forecast of the next 21 sessions (variance targeting, fitted on 5 years); EVT 1-day loss at 99 % / 99.9 %
  (Hill estimator on the worst 5 % of 5-year daily losses);
  implied vol: at-the-money from Yahoo option chains (two-sided quotes only), interpolated in total variance to 7/30/60/90/180
  days — never extrapolated; IV percentile only once 60 days of our own daily IV history exist; anything missing is null;
  earnings: next date from Yahoo, reaction-day moves of the last 8 reports, 63-day RV with reaction days removed.
Sectors (GICS): equal-weight and cap-weight (current shares × prior close) sector return series and their cones, plus the
median member reading for the heatmap; the whole index the same way, against VIX and (if Yahoo has it) VIXEQ.
Backtest (last 5 years, every 21 sessions, current members): next-month RV against today's 2-year percentile quintile, and
which simple forecast (RV21, RV63, EWMA, 2Y cone median) tracked next-month RV best, with the ±1σ EWMA band hit rate.
Modes: --iv (in session, ~2:35 PM ET: refresh option chains + earnings; prices up to the previous close)
       default (after the close: prices through today; IV / earnings carried from the --iv run, dated).
Run: python scripts/svol.py [--iv] [--dry-run] [--limit N]"""
import json, math, os, sys, time, traceback
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone, date
from zoneinfo import ZoneInfo

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from ranges import rstd, pct_rank, r2, ema_set  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT, OUTC = os.path.join(ROOT, "svol.json"), os.path.join(ROOT, "svol_cones.json")
UNI = os.path.join(ROOT, "scripts", "data", "mcap_universe.json")
IVH = os.path.join(ROOT, "scripts", "data", "svol_ivhist.json")
HZ = [(5, "1W"), (10, "2W"), (21, "1M"), (42, "2M"), (63, "1Q"), (126, "6M"), (252, "1Y")]
LB = [("2y", 504), ("5y", 1260), ("10y", 2520)]
IVT = [7, 30, 60, 90, 180]
SQ = math.sqrt(252)
ET = ZoneInfo("America/New_York")
BUDGET = 22 * 60          # seconds for option chains + earnings


def yf():
    import yfinance
    return yfinance


def cone(rv, rvlast=None):
    out = {}
    for lbk, lbn in LB:
        e = {"n": {}, "pct": {}, "cur": {}, "rank": {}}
        for h, lab in HZ:
            s = rv[h][-lbn:]
            a = s[~np.isnan(s)]
            e["n"][lab] = int(len(a))
            if len(a) < max(lbn * 0.85, h + 30):
                continue
            e["pct"][lab] = [r2(np.min(a), 1), r2(np.percentile(a, 5), 1), r2(np.percentile(a, 25), 1), r2(np.percentile(a, 50), 1),
                             r2(np.percentile(a, 75), 1), r2(np.percentile(a, 95), 1), r2(np.max(a), 1)]
            e["cur"][lab] = r2(rv[h][-1], 1)
            e["rank"][lab] = pct_rank(a, rv[h][-1])
        if not e["pct"]:
            e = {"insufficient": True, "have": int((~np.isnan(rv[5])).sum())}
        out[lbk] = e
    return out


def rv_all(r):
    return {h: rstd(r, h) * SQ * 100 for h, _ in HZ}


def garch21(r):
    """GARCH(1,1) with variance targeting on the last 5 years; average variance over the next 21 sessions, annualised %."""
    from scipy.optimize import minimize
    from scipy.signal import lfilter
    x = r[-1260:] - r[-1260:].mean()
    V = x.var()
    if len(x) < 500 or V <= 0:
        return None
    x2 = x * x

    def path(a, b):   # s2[t] = w + a x2[t-1] + b s2[t-1], s2[0] = V; one extra step = tomorrow's variance
        u = np.empty(len(x) + 1); u[0] = V; u[1:] = V * (1 - a - b) + a * x2
        return lfilter([1.0], [1.0, -b], u)

    def nll(p):
        a, b = p
        if a < 0 or b < 0 or a + b >= 0.999:
            return 1e10
        s2 = path(a, b)[:-1]
        return float(np.sum(np.log(s2) + x2 / s2))
    res = minimize(nll, [0.06, 0.9], method="Nelder-Mead", options={"xatol": 1e-4, "fatol": 1e-3, "maxiter": 300})
    a, b = res.x
    if a < 0 or b < 0 or a + b >= 0.999:
        return None
    s2 = path(a, b)[-1]
    ab = a + b
    avg = np.mean([V + ab ** k * (s2 - V) for k in range(21)])
    return r2(math.sqrt(avg) * SQ * 100, 1)


def evt(r):
    L = np.sort(-r[-1260:])[::-1]
    L = L[L > 0]
    n, k = len(r[-1260:]), int(len(r[-1260:]) * 0.05)
    if k < 20 or len(L) <= k:
        return None
    u = L[k]
    xi = float(np.mean(np.log(L[:k] / u)))
    q = lambda p: (1 - math.exp(-u * (k / (n * (1 - p))) ** xi)) * 100
    return {"q99": r2(q(0.99)), "q999": r2(q(0.999)), "xi": r2(xi, 3)}


def yz(O, H, L, C, w=21):
    if len(C) < w + 2:
        return None
    o = np.log(O[-w:] / C[-w - 1:-1]); c = np.log(C[-w:] / O[-w:])
    u = np.log(H[-w:] / O[-w:]); d = np.log(L[-w:] / O[-w:])
    rs = (u * (u - c) + d * (d - c)).mean()
    k = 0.34 / (1.34 + (w + 1) / (w - 1))
    return r2(math.sqrt(max(o.var(ddof=1) + k * c.var(ddof=1) + (1 - k) * rs, 0)) * SQ * 100, 1)


def ewma(r):
    v = float(np.var(r[:60]))
    for x in r[-1260:]:
        v = 0.94 * v + 0.06 * x * x
    return math.sqrt(v) * SQ * 100


# ---------- implied vol ----------
def atm_iv(tk, exp, spot):
    ch = tk.option_chain(exp)
    best = []
    for df in (ch.calls, ch.puts):
        if df is None or not len(df):
            continue
        df = df.assign(d=(df["strike"] - spot).abs()).sort_values("d").head(3)
        for _, q in df.iterrows():
            bid, ask, iv = float(q.get("bid") or 0), float(q.get("ask") or 0), float(q.get("impliedVolatility") or 0)
            if bid > 0 and ask > 0 and (ask - bid) / ((ask + bid) / 2) < 0.5 and 0.02 < iv < 4:
                best.append(iv); break
    return float(np.mean(best)) if best else None


def iv_term(sym, spot, today):
    tk = yf().Ticker(sym)
    exps = []
    for e in tk.options or []:
        d = (date.fromisoformat(e) - today).days
        if d >= 2:
            exps.append((d, e))
    if not exps:
        return None
    want = set()
    for t in IVT:
        lo = [x for x in exps if x[0] <= t]; hi = [x for x in exps if x[0] >= t]
        if lo: want.add(lo[-1])
        if hi: want.add(hi[0])
    pts = []
    for d, e in sorted(want):
        try:
            v = atm_iv(tk, e, spot)
        except Exception:
            v = None
        if v:
            pts.append((d, v))
    if not pts:
        return None
    out = {}
    for t in IVT:
        lo = [p for p in pts if p[0] <= t]; hi = [p for p in pts if p[0] >= t]
        if not lo or not hi:
            out[str(t)] = None; continue
        (d1, v1), (d2, v2) = lo[-1], hi[0]
        if d1 == d2:
            out[str(t)] = r2(v1 * 100, 1); continue
        w1, w2 = v1 * v1 * d1, v2 * v2 * d2          # total variance, linear in time
        out[str(t)] = r2(math.sqrt((w1 + (w2 - w1) * (t - d1) / (d2 - d1)) / t) * 100, 1)
    return {"t": out, "exp": [e for _, e in sorted(want)][:8]}


def earnings(sym):
    df = yf().Ticker(sym).get_earnings_dates(limit=16)
    if df is None or not len(df):
        return None
    ts = []
    for ix in df.index:
        t = ix.tz_convert(ET) if ix.tzinfo else ix.tz_localize(ET)
        ts.append(t)
    return sorted(ts)


# ---------- main ----------
def main():
    t0 = time.time()
    ivmode, dry = "--iv" in sys.argv, "--dry-run" in sys.argv
    lim = int(sys.argv[sys.argv.index("--limit") + 1]) if "--limit" in sys.argv else None
    U = json.load(open(UNI))
    rows = U["rows"][:lim] if lim else U["rows"]
    syms = [r["s"] for r in rows]
    try:
        prev = json.load(open(OUT))
    except Exception:
        prev = {}
    pr = {x["s"]: x for x in prev.get("rows", [])}
    nowet = datetime.now(ET)
    today = nowet.date()
    insess = nowet.weekday() < 5 and (9, 30) <= (nowet.hour, nowet.minute) < (16, 0)

    # prices
    P = {}
    for i in range(0, len(syms), 80):
        ch = syms[i:i + 80]
        for k in range(3):
            try:
                df = yf().download(ch, period="11y", interval="1d", auto_adjust=True, group_by="ticker", threads=True, progress=False)
                break
            except Exception as e:
                print(f"! download {i}: {type(e).__name__}"); time.sleep(5 * (k + 1)); df = None
        if df is None:
            continue
        for s in ch:
            try:
                d = df[s].dropna(subset=["Open", "High", "Low", "Close"])
                d = d[(d["Close"] > 0) & (d["Low"] > 0) & (d["High"] >= d["Low"])]
                if insess and len(d) and d.index[-1].date() >= today:
                    d = d.iloc[:-1]                    # in session: today's bar is not final
                if len(d) > 300:
                    P[s] = d
            except Exception:
                pass
    for s in [x for x in syms if x not in P]:          # a batch can drop a ticker: retry one by one
        try:
            d = yf().Ticker(s).history(period="11y", interval="1d", auto_adjust=True).dropna(subset=["Open", "High", "Low", "Close"])
            d = d[(d["Close"] > 0) & (d["Low"] > 0) & (d["High"] >= d["Low"])]
            if insess and len(d) and d.index[-1].date() >= today:
                d = d.iloc[:-1]
            if len(d) > 300:
                P[s] = d
        except Exception:
            pass
    print(f"prices: {len(P)}/{len(syms)} in {time.time() - t0:.0f}s")

    # IV + earnings (in-session run only)
    IV, EA = {}, {}
    if ivmode:
        def job(s):
            if time.time() - t0 > BUDGET or s not in P:
                return s, None, None
            iv = ea = None
            try:
                iv = iv_term(s, float(P[s]["Close"].iloc[-1]), today)
            except Exception:
                pass
            try:
                ea = earnings(s)
            except Exception:
                pass
            return s, iv, ea
        with ThreadPoolExecutor(max_workers=8) as ex:
            for s, iv, ea in ex.map(job, syms):
                if iv: IV[s] = iv
                if ea: EA[s] = ea
        print(f"iv: {len(IV)}  earnings: {len(EA)}  ({time.time() - t0:.0f}s)")
    try:
        ivh = json.load(open(IVH))
    except Exception:
        ivh = {}

    meta = {r["s"]: r for r in rows}
    out_rows, cones, R, errs = [], {}, {}, {}
    for s in syms:
        if s not in P:
            errs[s] = "no price history"; continue
        try:
            d = P[s]
            O, H, L, C = (d[c].values.astype(float) for c in ("Open", "High", "Low", "Close"))
            dts = [x.date().isoformat() for x in d.index]
            r = np.diff(np.log(C))
            R[s] = (dts[1:], r, C)
            rv = rv_all(r)
            cn = cone(rv)
            cones[s] = cn
            c5 = cn.get("5y") if not cn.get("5y", {}).get("insufficient") else None
            row = {"s": s, "co": meta[s]["co"], "sec": meta[s]["sec"], "last": r2(C[-1]), "asof": dts[-1], "n": len(C),
                   "mcap": r2(meta[s]["sh"] * C[-1] / 1e9, 1) if meta[s].get("sh") else None,
                   "rv": {str(h): r2(rv[h][-1], 1) for h, _ in HZ},
                   "rk": {lb: (cn[lb].get("rank", {}) if not cn[lb].get("insufficient") else {}) for lb, _ in LB},
                   "ewma": r2(ewma(r), 1), "yz21": yz(O, H, L, C), "ema": ema_set(C)}
            try:
                row["garch21"] = garch21(r)
            except Exception:
                row["garch21"] = None
            row["evt"] = evt(r)
            # earnings
            ea = EA.get(s)
            if ea is None and s in pr and pr[s].get("earn"):
                row["earn"] = pr[s]["earn"]
            elif ea:
                past = [t for t in ea if t < nowet]
                fut = [t for t in ea if t >= nowet]
                idx = {x: i for i, x in enumerate(dts[1:])}
                rx = []
                for t in past[-8:]:
                    dd = t.date().isoformat()
                    nx = next((i for i, x in enumerate(dts[1:]) if x > dd), None)
                    if t.hour >= 16:
                        j = nx                         # after the close: the next session reacts
                    elif t.hour == 0 and t.minute == 0:  # time not given: the larger of the day and the next session
                        c = [i for i in (idx.get(dd), nx) if i is not None]
                        j = max(c, key=lambda i: abs(r[i])) if c else None
                    else:
                        j = idx.get(dd)
                    if j is not None:
                        rx.append(j)
                e = {"next": fut[0].date().isoformat() if fut else None, "time": (("after close" if fut[0].hour >= 16 else "before open" if fut[0].hour < 10 else None) if fut else None),
                     "moves": [r2(abs(math.expm1(r[j])) * 100, 1) for j in rx], "rx_days": [dts[1:][j] for j in rx]}
                e["avg_move"] = r2(np.mean(e["moves"]), 1) if e["moves"] else None
                row["earn"] = e
            ex = row.get("earn") or {}
            if ex.get("rx_days"):
                rd = set(ex["rx_days"])
                seg = [x for x, dd in zip(r[-63:], dts[1:][-63:]) if dd not in rd]
                row["exrv63"] = r2(np.std(seg, ddof=1) * SQ * 100, 1) if len(seg) > 40 and len(seg) < 63 else None
            if ex.get("next"):
                row["edays"] = (date.fromisoformat(ex["next"]) - today).days
            # implied
            if ivmode:
                if s in IV:
                    row["iv"] = IV[s]["t"]; row["iv_asof"] = nowet.strftime("%Y-%m-%d %H:%M ET") if insess else "last close quotes, fetched " + nowet.strftime("%b %d %H:%M ET")
                    if IV[s]["t"].get("30") is not None:
                        hh = [x for x in ivh.get(s, []) if x[0] != today.isoformat()] + [[today.isoformat(), IV[s]["t"]["30"]]]
                        ivh[s] = hh[-260:]
            elif s in pr and pr[s].get("iv"):
                row["iv"], row["iv_asof"] = pr[s]["iv"], pr[s].get("iv_asof")
            iv30 = (row.get("iv") or {}).get("30")
            hh = [x[1] for x in ivh.get(s, [])]
            row["ivdays"] = len(hh)
            row["ivpct"] = pct_rank(np.array(hh, float), iv30) if iv30 is not None and len(hh) >= 60 else None
            row["spread"] = r2(iv30 - row["rv"]["21"], 1) if iv30 is not None and row["rv"]["21"] is not None else None
            # classification
            k = (row["rk"].get("5y") or {}).get("1M")
            if k is None:
                k = (row["rk"].get("2y") or {}).get("1M")
            row["regime"] = None if k is None else "Compressed" if k < 10 else "Low" if k < 25 else "Normal" if k <= 75 else "Elevated" if k <= 95 else "Extreme"
            tags = []
            if iv30 is not None and row["rv"]["21"]:
                q = iv30 / row["rv"]["21"]
                tags.append("IV rich" if q > 1.3 else "IV cheap" if q < 0.9 else "IV ≈ RV")
            ivt = row.get("iv") or {}
            if ivt.get("30") and ivt.get("90") and ivt["30"] > ivt["90"] * 1.05:
                tags.append("Inverted term")
            if row.get("edays") is not None and 0 <= row["edays"] <= 30:
                tags.append("Earnings in 30D")
            row["tags"] = tags
            out_rows.append(row)
        except Exception as e:
            errs[s] = f"{type(e).__name__}: {e}"[:160]
    print(f"stocks: {len(out_rows)} ({time.time() - t0:.0f}s)")

    # sector and index series: equal weight and cap weight (current shares × prior close)
    import pandas as pd
    ret = pd.DataFrame({s: pd.Series(R[s][1], index=R[s][0]) for s in R}).sort_index()
    px = pd.DataFrame({s: pd.Series(R[s][2][1:], index=R[s][0]) for s in R}).sort_index()
    sh = pd.Series({s: meta[s].get("sh") or np.nan for s in R})
    capw = (px.shift(1) * sh).where(ret.notna())
    simple = np.expm1(ret)

    def series(cols):
        if not cols:
            return None
        ew = np.log1p(simple[cols].mean(axis=1, skipna=True)).dropna()
        cw_w = capw[cols].div(capw[cols].sum(axis=1), axis=0)
        cw = np.log1p((simple[cols] * cw_w).sum(axis=1, min_count=1)).dropna()
        return ew.tail(2700), cw.tail(2700)

    def blk(cols):
        sr = series(cols)
        if sr is None:
            return None
        o = {}
        for nm, s_ in zip(("eq", "cw"), sr):
            x = s_.values
            rv = rv_all(x)
            o[nm] = {"cone": cone(rv), "rv": {str(h): r2(rv[h][-1], 1) for h, _ in HZ}}
        mem = [x for x in out_rows if x["s"] in cols]
        med = lambda f: r2(np.median([v for v in (f(x) for x in mem) if v is not None]), 1) if any(f(x) is not None for x in mem) else None
        o["n"] = len(cols)
        o["med"] = {"rv21": med(lambda x: x["rv"]["21"]), "rv63": med(lambda x: x["rv"]["63"]), "rv252": med(lambda x: x["rv"]["252"]),
                    "iv30": med(lambda x: (x.get("iv") or {}).get("30")), "spread": med(lambda x: x.get("spread"))}
        o["heat"] = {lab: med(lambda x, lab=lab: (x["rk"].get("5y") or {}).get(lab)) for _, lab in HZ}
        return o
    secs = sorted(set(x["sec"] for x in out_rows))
    sectors = {}
    for sc in secs:
        try:
            sectors[sc] = blk([x["s"] for x in out_rows if x["sec"] == sc])
        except Exception as e:
            errs["sector " + sc] = f"{type(e).__name__}"[:80]
    index = blk([x["s"] for x in out_rows]) or {}
    # VIX / VIXEQ / SPX realised from Yahoo (null when Yahoo has none)
    for key, sym in (("vix", "^VIX"), ("vixeq", "^VIXEQ")):
        try:
            h = yf().Ticker(sym).history(period="1mo", interval="1d")["Close"].dropna()
            index[key] = {"val": r2(float(h.iloc[-1])), "date": h.index[-1].date().isoformat()} if len(h) else None
        except Exception:
            index[key] = None
    try:                                                 # VIX from the range engine when Yahoo throttles this call
        if not index.get("vix"):
            iv = json.load(open(os.path.join(ROOT, "ranges.json")))["inst"]["SPX"].get("iv")
            if iv and iv.get("val") is not None:
                index["vix"] = {"val": iv["val"], "date": iv.get("date")}
    except Exception:
        pass
    try:
        rg = json.load(open(os.path.join(ROOT, "ranges.json")))["inst"]["SPX"]
        index["spx"] = {"rv": rg.get("rv"), "asof": rg.get("asof")}
    except Exception:
        index["spx"] = None

    # backtest
    bt = backtest(R)
    out = {"updated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"), "mode": ("options, in session" if insess else "options, last close quotes") if ivmode else "close",
           "asof": max((x["asof"] for x in out_rows), default=None),
           "universe": {"listed": len(syms), "used": len(out_rows), "src": U.get("src"), "list_asof": U.get("asof"),
                        "note": "Current S&P 500 members only (no point-in-time membership on Yahoo for removed names)."},
           "coverage": {"iv": sum(1 for x in out_rows if (x.get("iv") or {}).get("30") is not None),
                        "earn": sum(1 for x in out_rows if x.get("earn")), "ivpct": sum(1 for x in out_rows if x.get("ivpct") is not None),
                        "ivhist_max": max((x["ivdays"] for x in out_rows), default=0)},
           "horizons": [lab for _, lab in HZ], "lookbacks": [k for k, _ in LB], "rows": out_rows, "sectors": sectors, "index": index,
           "backtest": bt, "errors": errs,
           "source": "Yahoo Finance daily prices (adjusted), option chains and earnings dates · universe: Wikipedia S&P 500 list + Yahoo shares"}
    if dry:
        print(json.dumps(out)[:1500]); print(json.dumps(bt)); return
    json.dump(out, open(OUT, "w"), separators=(",", ":"))
    json.dump({"asof": out["asof"], "horizons": out["horizons"], "c": cones}, open(OUTC, "w"), separators=(",", ":"))
    if ivmode:
        json.dump(ivh, open(IVH, "w"), separators=(",", ":"))
    print(f"done {time.time() - t0:.0f}s, errors {len(errs)}")


def backtest(R):
    """every 21 sessions over the last 5 years: bucket by the 2Y percentile of 21D RV (from data before the date),
    compare with RV over the next 21 sessions; forecast errors (log ratio) and EWMA ±1σ hit rate."""
    Q = {q: [] for q in range(5)}
    err = {"RV21": [], "RV63": [], "EWMA": [], "Cone median (2Y)": []}
    hit = n = 0
    first = last = None
    for s, (dts, r, C) in R.items():
        if len(r) < 504 + 1260:
            continue
        rv21 = rstd(r, 21) * SQ * 100
        rv63 = rstd(r, 63) * SQ * 100
        # EWMA variance path
        v = np.empty(len(r)); vv = float(np.var(r[:60]))
        for i, x in enumerate(r):
            vv = 0.94 * vv + 0.06 * x * x; v[i] = vv
        start = len(r) - 1260
        for t in range(start, len(r) - 21, 21):
            cur, fut = rv21[t], rstd(r[t + 1:t + 22], 21)[-1] * SQ * 100
            hist = rv21[t - 504:t]; hist = hist[~np.isnan(hist)]
            if not (cur > 0 and fut > 0) or len(hist) < 400:
                continue
            p = (hist <= cur).mean()
            Q[min(4, int(p * 5))].append(fut / cur)
            ew = math.sqrt(v[t]) * SQ * 100
            for k_, f_ in (("RV21", cur), ("RV63", rv63[t]), ("EWMA", ew), ("Cone median (2Y)", float(np.median(hist)))):
                if f_ > 0:
                    err[k_].append(math.log(fut / f_))
            mv = float(np.sum(r[t + 1:t + 22])); sd = math.sqrt(v[t] * 21)
            hit += abs(mv) <= sd; n += 1
            first = dts[start] if first is None or dts[start] < first else first
            last = dts[t] if last is None or dts[t] > last else last
    if not n:
        return None
    lab = ["0–20", "20–40", "40–60", "60–80", "80–100"]
    return {"from": first, "to": last, "obs": n,
            "quint": [{"bucket": lab[q], "n": len(Q[q]), "med_ratio": r2(np.median(Q[q]), 2) if Q[q] else None,
                       "up_share": r2(100 * np.mean(np.array(Q[q]) > 1), 1) if Q[q] else None} for q in range(5)],
            "fc": [{"name": k, "n": len(v), "rmse_log": r2(math.sqrt(np.mean(np.square(v))), 3), "bias": r2(100 * math.expm1(np.mean(v)), 1)}
                   for k, v in err.items() if v],
            "ewma_hit68": r2(100 * hit / n, 1)}


if __name__ == "__main__":
    try:
        main()
    except SystemExit:
        raise
    except Exception:
        traceback.print_exc(); sys.exit(1)

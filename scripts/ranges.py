#!/usr/bin/env python3
"""Historical range & volatility-cone engine (owner, Dec 4 2026 — "recommended historical range model" spec) -> ranges.json.

Five asset-specific engines on one method, each with its own windows (spec §1, §10):
  US indices (S&P 500, Nasdaq-100, Dow, Russell 2000) · Indian indices (NIFTY 50, BANK NIFTY, SENSEX) ·
  precious metals (gold, silver, platinum, palladium) · grains (corn, Chicago SRW wheat, KC HRW wheat) ·
  oilseeds (soybeans, soybean oil, soybean meal).
Data: Yahoo Finance daily OHLC (indices = cash index; commodities = continuous front-month futures; CBOT grain/oilseed series
are back-adjusted at each roll so the contract switch never counts as a move — roll_adjust()). Implied vol only where a published index exists: VIX / VXN / VXD / RVX, India VIX
(NIFTY only, spec §3), Cboe Gold ETF Volatility Index GVZ for gold (not CME CVOL, which is not freely licensed). No IV is
substituted where none exists.

Per instrument:
  realised vol 10/20/60/120/252 sessions (close-to-close log returns, annualised), EWMA (λ 0.94), Parkinson 20 and
  Yang-Zhang 20/60 (OHLC, include the opening gap) — each kept separate;
  volatility cone: rolling realised vol at 1W/2W/1M/2M/1Q/6M/1Y horizons over 2Y / 5Y / 10Y calibration windows —
  min, 5th, 25th, median, 75th, 95th, max, sample count — with the current reading and its percentile;
  range forecast for the next session, week (5) and month (21): σ from the asset's primary windows (spec §10), bands at
  68.27 % / 95 % / 99.92 % (z 1.000 / 1.960 / 3.353) around the last close (log-normal), the empirical average high-low
  range and the Brownian expected range;
  calibration: walk-forward over the last 5 years (σ from data before each forecast, non-overlapping weekly/monthly
  windows) — the share of closes that landed inside each band and the breaches above / below. The 99.92 % band cannot be
  validated from a few years of data (spec §9): its sample count and expected breaches are stated, not claimed;
  grains/oilseeds: seasonal reading — 20-day vol now against the same calendar window (±10 days) in up to 15 prior years.
Run: python scripts/ranges.py [--dry-run]"""
import json, math, os, sys, traceback
from datetime import datetime, timezone

import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "ranges.json")
Z = {"68": 1.0, "95": 1.959964, "9992": 3.352795}
HZ = [(5, "1W"), (10, "2W"), (21, "1M"), (42, "2M"), (63, "1Q"), (126, "6M"), (252, "1Y")]
LB = [("2y", 504), ("5y", 1260), ("10y", 2520)]
WIN = [10, 20, 60, 120, 252]
# key: (group, name, Yahoo symbol, primary windows, implied-vol symbol, implied-vol label, unit)
INST = {
    "SPX": ("us", "S&P 500", "^GSPC", (20, 60), "^VIX", "VIX", "pts"),
    "NDX": ("us", "Nasdaq-100", "^NDX", (20, 60), "^VXN", "VXN", "pts"),
    "DJI": ("us", "Dow Jones", "^DJI", (20, 60), "^VXD", "VXD", "pts"),
    "RUT": ("us", "Russell 2000", "^RUT", (20, 60), "^RVX", "RVX", "pts"),
    "NIFTY": ("india", "NIFTY 50", "^NSEI", (20, 60), "^INDIAVIX", "India VIX", "pts"),
    "BANKNIFTY": ("india", "BANK NIFTY", "^NSEBANK", (10, 20), None, None, "pts"),
    "SENSEX": ("india", "SENSEX", "^BSESN", (20, 60), None, None, "pts"),
    "GOLD": ("metals", "Gold (COMEX)", "GC=F", (20, 60), "^GVZ", "GVZ (Cboe gold ETF vol)", "$/oz"),
    "SILVER": ("metals", "Silver (COMEX)", "SI=F", (10, 20), None, None, "$/oz"),
    "PLATINUM": ("metals", "Platinum (NYMEX)", "PL=F", (20, 60), None, None, "$/oz"),
    "PALLADIUM": ("metals", "Palladium (NYMEX)", "PA=F", (10, 20), None, None, "$/oz"),
    "CORN": ("grains", "Corn (CBOT)", "ZC=F", (20, 60), None, None, "¢/bu"),
    "WHEAT": ("grains", "Chicago SRW wheat (CBOT)", "ZW=F", (20, 60), None, None, "¢/bu"),
    "KCWHEAT": ("grains", "KC HRW wheat (KCBT)", "KE=F", (20, 60), None, None, "¢/bu"),
    "SOYBEANS": ("oilseeds", "Soybeans (CBOT)", "ZS=F", (10, 20, 60), None, None, "¢/bu"),
    "SOYOIL": ("oilseeds", "Soybean oil (CBOT)", "ZL=F", (10, 20, 60), None, None, "¢/lb"),
    "SOYMEAL": ("oilseeds", "Soybean meal (CBOT)", "ZM=F", (10, 20, 60), None, None, "$/st"),
}
GROUPS = {"us": "US indices", "india": "Indian indices", "metals": "Precious metals", "grains": "Grains", "oilseeds": "Oilseeds"}
SQ = math.sqrt(252)


def rstd(x, w):
    """rolling std (ddof=1) of x over w, aligned to the window end; NaN before."""
    out = np.full(len(x), np.nan)
    if len(x) < w:
        return out
    c1, c2 = np.cumsum(np.insert(x, 0, 0.0)), np.cumsum(np.insert(x * x, 0, 0.0))
    s, s2 = c1[w:] - c1[:-w], c2[w:] - c2[:-w]
    var = (s2 - s * s / w) / (w - 1)
    out[w - 1:] = np.sqrt(np.maximum(var, 0))
    return out


def pct_rank(arr, v):
    a = arr[~np.isnan(arr)]
    return None if not len(a) or v is None or v != v else round(100.0 * (a <= v).sum() / len(a), 1)


def r2(v, d=2):
    return None if v is None or v != v or v in (float("inf"), float("-inf")) else round(float(v), d)


def ema_set(C, spans=(9, 50, 100, 200)):
    """exponential moving averages of the daily close (alpha = 2 / (n + 1), seeded with the first n-day simple mean);
    a span is left out when the history is shorter than it (owner, Dec 6 2026: EMA 9 / 50 / 100 / 200 on the cones)."""
    out = {}
    for n in spans:
        if len(C) < n + 5:
            continue
        a, e = 2.0 / (n + 1), float(np.mean(C[:n]))
        for x in C[n:]:
            e = a * x + (1 - a) * e
        out[str(n)] = r2(e, 4)
    return out


def engine(dates, O, H, L, C, prim):
    r = np.diff(np.log(C))                       # r[i] = return into session i+1
    n = len(C)
    out = {}
    rv = {w: rstd(r, w) * SQ * 100 for w in set(WIN + [h for h, _ in HZ])}
    out["rv"] = {str(w): r2(rv[w][-1]) for w in WIN}
    lam, v = 0.94, float(np.var(r[:60])) if len(r) > 60 else float(np.var(r))
    for x in r:
        v = lam * v + (1 - lam) * x * x
    out["ewma"] = r2(math.sqrt(v) * SQ * 100)
    out["ema"] = ema_set(C)
    hl = np.log(H[1:] / L[1:]) ** 2
    out["park20"] = r2(math.sqrt(hl[-20:].mean() / (4 * math.log(2))) * SQ * 100) if len(hl) >= 20 else None

    def yz(w):
        if n < w + 2:
            return None
        o = np.log(O[-w:] / C[-w - 1:-1]); c = np.log(C[-w:] / O[-w:])
        u = np.log(H[-w:] / O[-w:]); d = np.log(L[-w:] / O[-w:])
        rs = (u * (u - c) + d * (d - c)).mean()
        k = 0.34 / (1.34 + (w + 1) / (w - 1))
        return r2(math.sqrt(max(o.var(ddof=1) + k * c.var(ddof=1) + (1 - k) * rs, 0)) * SQ * 100)
    out["yz20"], out["yz60"] = yz(20), yz(60)

    # cone
    cone = {}
    for lbk, lbn in LB:
        if len(r) < lbn * 0.9:
            cone[lbk] = {"insufficient": True, "have": len(r)}
            continue
        e = {"n": {}, "pct": {}, "cur": {}, "rank": {}}
        for h, lab in HZ:
            s = rv[h][-lbn:]
            a = s[~np.isnan(s)]
            e["n"][lab] = int(len(a))
            if len(a) < max(30, h):
                continue
            e["pct"][lab] = [r2(np.min(a)), r2(np.percentile(a, 5)), r2(np.percentile(a, 25)), r2(np.percentile(a, 50)),
                             r2(np.percentile(a, 75)), r2(np.percentile(a, 95)), r2(np.max(a))]
            e["cur"][lab] = r2(rv[h][-1])
            e["rank"][lab] = pct_rank(a, rv[h][-1])
        cone[lbk] = e
    out["cone"] = cone

    # σ for forecasts: mean of the primary windows' realised vol (annualised %)
    def sig_at(idx):   # σ_ann (decimal) from returns up to and including r[idx]
        vals = []
        for w in prim:
            if idx + 1 >= w:
                seg = r[idx - w + 1: idx + 1]
                vals.append(seg.std(ddof=1) * SQ)
        return float(np.mean(vals)) if vals else None
    s_now = sig_at(len(r) - 1)
    out["sigma"] = r2(s_now * 100) if s_now else None
    last = float(C[-1])
    rng = {}
    for hk, h in (("d", 1), ("w", 5), ("m", 21)):
        if not s_now:
            continue
        sh = s_now / SQ * math.sqrt(h)
        bands = {k: [r2(last * math.exp(-z * sh), 4), r2(last * math.exp(z * sh), 4)] for k, z in Z.items()}
        emp = None
        if n > h * 61:   # empirical average high-low range over the last 60 periods of this length
            rr = []
            for j in range(60):
                b, e_ = n - (j + 1) * h, n - j * h
                rr.append((H[b:e_].max() - L[b:e_].min()) / C[b - 1] if b >= 1 else np.nan)
            emp = r2(np.nanmean(rr) * 100, 2)
        rng[hk] = {"h": h, "sigma_pct": r2(sh * 100, 3), "bands": bands, "hl_emp_pct": emp,
                   "hl_theo_pct": r2(math.sqrt(8 / math.pi) * sh * 100, 2)}
    out["ranges"] = rng

    # walk-forward calibration over the last ~5 years
    cal = {}
    start = max(max(prim) + 1, len(r) - 1260)
    for hk, h in (("d", 1), ("w", 5), ("m", 21)):
        hit = {k: 0 for k in Z}; up = {k: 0 for k in Z}; dn = {k: 0 for k in Z}; cnt = 0
        i = start
        while i + h <= len(r):
            s = sig_at(i - 1)
            if s:
                move = float(np.sum(r[i:i + h]))     # log return over the next h sessions
                sh = s / SQ * math.sqrt(h)
                for k, z in Z.items():
                    if move > z * sh: up[k] += 1
                    elif move < -z * sh: dn[k] += 1
                    else: hit[k] += 1
                cnt += 1
            i += h                                    # non-overlapping windows
        if cnt:
            cal[hk] = {"n": cnt, "cov": {k: r2(100.0 * hit[k] / cnt, 1) for k in Z}, "up": up, "dn": dn,
                       "exp_tail_9992": r2(cnt * 0.0008, 2)}
    cal["from"] = dates[start] if start < len(dates) else None
    out["calib"] = cal
    rk = (cone.get("5y") or {}).get("rank", {}).get("1M") if not (cone.get("5y") or {}).get("insufficient") else None
    out["regime"] = None if rk is None else ("historically low" if rk < 25 else "normal" if rk <= 75 else "elevated" if rk <= 95 else "extreme")
    out["regime_rank"] = rk
    return out, rv


def seasonal(dates, rv20):
    """20-day vol now vs the same calendar window (±10 days) in prior years."""
    d0 = datetime.fromisoformat(dates[-1]); doy = d0.timetuple().tm_yday
    by = {}
    for i, d in enumerate(dates[:-1]):
        if rv20[i] != rv20[i]:
            continue
        dd = datetime.fromisoformat(d)
        if dd.year >= d0.year:
            continue
        if abs(dd.timetuple().tm_yday - doy) <= 10:
            by.setdefault(dd.year, []).append(rv20[i])
    yrs = sorted(by)[-15:]
    vals = np.array([np.mean(by[y]) for y in yrs])
    if len(vals) < 5:
        return None
    cur = rv20[-1]
    return {"years": len(vals), "from": yrs[0], "to": yrs[-1], "median": r2(np.median(vals)), "p25": r2(np.percentile(vals, 25)),
            "p75": r2(np.percentile(vals, 75)), "min": r2(vals.min()), "max": r2(vals.max()), "cur": r2(cur), "rank": pct_rank(vals, cur),
            "by_year": {str(y): r2(np.mean(by[y])) for y in yrs}}


def hist(sym, years=15):
    import yfinance as yf
    h = yf.Ticker(sym).history(period=f"{years}y", interval="1d", auto_adjust=False)
    h = h.dropna(subset=["Open", "High", "Low", "Close"])
    h = h[(h["Close"] > 0) & (h["High"] >= h["Low"]) & (h["Open"] > 0) & (h["Low"] > 0)]
    D, O, H, L, C = [d.date().isoformat() for d in h.index], h["Open"].values.astype(float), h["High"].values.astype(float), h["Low"].values.astype(float), h["Close"].values.astype(float)
    if sym in ("^NSEI", "^NSEBANK", "^BSESN"):
        D, O, H, L, C = india_patch(sym, D, O, H, L, C)
    return D, O, H, L, C


# CBOT contract cycles for the continuous front-month symbols. Yahoo's '=F' series switches to the next contract on the
# first session after the expiring contract's last trading day — the business day before the 15th of the contract month
# for CBOT grains and oilseeds. The price jump on that day is the spread between two contracts, not a market move
# (QA audit Dec 18 2026: corn's Jul-2023 roll read as +16.8 %, Dec-2026 as +4.4 %; roll-day |returns| ran 2-4x normal and
# inflated 20-day vol by ~50 % for four weeks after each roll).
ROLL_CYCLE = {"ZC=F": "HKNUZ", "ZW=F": "HKNUZ", "KE=F": "HKNUZ", "ZS=F": "FHKNQUX", "ZL=F": "FHKNQUVZ", "ZM=F": "FHKNQUVZ"}
_MC = {"F": 1, "G": 2, "H": 3, "J": 4, "K": 5, "M": 6, "N": 7, "Q": 8, "U": 9, "V": 10, "X": 11, "Z": 12}


def roll_days(sym, dates):
    """Indices i (i >= 1) of sessions that are the first trading day after a CBOT last trading day in the symbol's cycle."""
    from datetime import date, timedelta
    cyc = ROLL_CYCLE.get(sym)
    if not cyc or len(dates) < 2:
        return []
    y0, y1 = int(dates[0][:4]), int(dates[-1][:4])
    out = []
    for y in range(y0, y1 + 1):
        for m in cyc:
            ltd = date(y, _MC[m], 14)
            while ltd.weekday() > 4:
                ltd -= timedelta(days=1)
            k = ltd.isoformat()
            for i in range(1, len(dates)):
                if dates[i] > k:
                    if dates[i - 1] <= k:
                        out.append(i)
                    break
    return sorted(set(out))


def roll_adjust(sym, dates, O, H, L, C):
    """Back-adjust a continuous futures series at each roll so no roll gap shows as a return: every price before roll day i
    is scaled by O[i] / C[i-1] (the new contract's open over the old contract's close). The roll day's close-to-close
    return becomes the new contract's own open-to-close move; the overnight gap on that one day is not measurable and is
    left out rather than invented. The latest prices are untouched. Returns (O, H, L, C, roll dates)."""
    idx = roll_days(sym, dates)
    if not idx:
        return O, H, L, C, []
    O, H, L, C = O.astype(float).copy(), H.astype(float).copy(), L.astype(float).copy(), C.astype(float).copy()
    for i in sorted(idx, reverse=True):
        f = O[i] / C[i - 1]
        if not (0.5 < f < 2):
            continue
        O[:i] *= f; H[:i] *= f; L[:i] *= f; C[:i] *= f
    return O, H, L, C, [dates[i] for i in idx]


_IN = None


def india_patch(sym, D, O, H, L, C):
    """Yahoo's daily bars for the Indian indices can lag a session (Dec 7 2026: NIFTY still ended Dec 4). The desk's own
    India feed (india.json, `india` branch) carries the official session open / high / low / close once NSE / BSE close:
    append it when it is a newer session, or correct the same session's bar."""
    global _IN
    try:
        if _IN is None:
            import urllib.request
            with urllib.request.urlopen("https://raw.githubusercontent.com/anirudhpdoshi/AGRITrade/india/india.json", timeout=20) as r:
                _IN = {x.get("sym"): x for x in json.load(r).get("indices", [])}
        x = _IN.get(sym)
        if not x or x.get("quality") not in ("EOD", "close", "closed") or not x.get("session_date"):
            return D, O, H, L, C
        row = [float(x[k]) for k in ("open", "high", "low", "last")]
        if not all(v > 0 for v in row) or not row[1] >= row[2]:
            return D, O, H, L, C
        sd = x["session_date"]
        if sd > D[-1]:
            D = D + [sd]; O, H, L, C = (np.append(a_, v) for a_, v in zip((O, H, L, C), row))
            print(f"  {sym}: appended official {sd} close {row[3]} from the India feed")
        elif sd == D[-1]:
            O[-1], H[-1], L[-1], C[-1] = row
    except Exception as e:
        print(f"  {sym}: India feed patch skipped ({type(e).__name__})")
    return D, O, H, L, C


def _wd_back(d, n):
    from datetime import timedelta
    while n > 0:
        d -= timedelta(days=1)
        if d.weekday() < 5:
            n -= 1
    return d


def session_check(inst):
    """Owner, Dec 7 2026: "make sure this does not happen again". Every instrument's last close is checked against the
    session that should be in by now: Indian indices against the official session date in the India feed (exact); others
    against the last weekday whose close is due (US cash 4:30 PM ET, futures 2:30 PM ET), with one weekday of grace for
    holidays. Lagging ones are listed in ranges.json (the cards show a warning, health.py raises the alarm)."""
    from zoneinfo import ZoneInfo
    now = datetime.now(ZoneInfo("America/New_York"))
    lag = []
    for k, e in inst.items():
        have = e.get("asof")
        if not have:
            continue
        if e.get("sym") in ("^NSEI", "^NSEBANK", "^BSESN"):
            x = (_IN or {}).get(e["sym"]) or {}
            exp = x.get("session_date") if x.get("quality") in ("EOD", "close", "closed") else None
            if exp and have < exp:
                lag.append({"key": k, "have": have, "expected": exp, "why": "behind the official NSE / BSE close"})
            continue
        cut = (16, 30) if e.get("sym", "").startswith("^") else (14, 30)
        d = now.date() if (now.weekday() < 5 and (now.hour, now.minute) >= cut) else _wd_back(now.date(), 1)
        grace = _wd_back(d, 1).isoformat()
        if have < grace:
            lag.append({"key": k, "have": have, "expected": d.isoformat(), "why": "more than one session behind"})
        e["stale_close"] = None
    for x in lag:
        inst[x["key"]]["stale_close"] = {"have": x["have"], "expected": x["expected"]}
        print(f"! {x['key']}: last close {x['have']}, expected {x['expected']} ({x['why']})")
    return lag


def iv_last(sym):
    import yfinance as yf
    h = yf.Ticker(sym).history(period="1mo", interval="1d")["Close"].dropna()
    return (r2(float(h.iloc[-1])), h.index[-1].date().isoformat()) if len(h) else (None, None)


def main():
    try:
        prev = json.load(open(OUT))
    except Exception:
        prev = {}
    out = {"inst": {}, "errors": {}, "groups": {g: {"name": GROUPS[g], "keys": [k for k, v in INST.items() if v[0] == g]} for g in GROUPS},
           "z": Z, "horizons": [lab for _, lab in HZ], "lookbacks": [k for k, _ in LB]}
    for k, (g, name, sym, prim, ivs, ivl, unit) in INST.items():
        try:
            dates, O, H, L, C = hist(sym)
            O, H, L, C, rolls = roll_adjust(sym, dates, O, H, L, C)
            if len(C) < 300:
                raise RuntimeError(f"only {len(C)} sessions")
            e, rv = engine(dates, O, H, L, C, prim)
            e.update({"group": g, "name": name, "sym": sym, "unit": unit, "primary": list(prim), "last": r2(C[-1], 4), "asof": dates[-1],
                      "tail": [[dates[i], r2(C[i], 6)] for i in range(max(0, len(C) - 25), len(C))],   # last 25 dated closes (1σ/2σ range panel)
                      "first": dates[0], "sessions": len(C),
                      "roll_adjusted": len(rolls), "last_roll": rolls[-1] if rolls else None})
            if g in ("grains", "oilseeds"):
                rv20 = np.concatenate([[np.nan], rv[20]])   # align to dates (rv[i] ends at return i -> session i+1)
                e["seasonal"] = seasonal(dates, rv20)
            e["iv"] = None
            if ivs:
                try:
                    v, d = iv_last(ivs)
                    if v:
                        e["iv"] = {"sym": ivs, "label": ivl, "val": v, "date": d, "minus_rv21": r2(v - (e["cone"].get("5y", {}).get("cur", {}).get("1M") or e["rv"]["20"]))}
                except Exception as x:
                    print(f"  {k} IV failed: {type(x).__name__}")
            out["inst"][k] = e
            print(f"{k}: {len(C)} sessions to {dates[-1]} · σ {e['sigma']}% · 1M rank(5y) {e['regime_rank']} · d68 cov {e['calib'].get('d', {}).get('cov', {}).get('68')}")
        except Exception as x:
            out["errors"][k] = f"{type(x).__name__}: {x}"[:200]
            print(f"! {k}: {out['errors'][k]}")
            if k in (prev.get("inst") or {}):
                out["inst"][k] = dict(prev["inst"][k], stale=True)
    if not out["inst"]:
        raise SystemExit("no instrument computed")
    out["lagging"] = session_check(out["inst"])
    out["updated_at"] = datetime.now(timezone.utc).isoformat(timespec="seconds")
    out["source"] = "Yahoo Finance daily OHLC (cash indices; continuous front-month futures for commodities); implied-vol indices from Cboe / NSE via Yahoo"
    if "--dry-run" in sys.argv:
        print(json.dumps(out)[:800]); return
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(out, f, separators=(",", ":"))


if __name__ == "__main__":
    try:
        main()
    except SystemExit:
        raise
    except Exception:
        traceback.print_exc(); sys.exit(1)

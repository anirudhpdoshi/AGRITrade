#!/usr/bin/env python3
"""India › Derivatives insights engine (owner, Dec 15 2026: "Quantitative derivatives & probability-based price range report")
-> india_deriv.json on the `indiaeod` branch, once a day after the India end-of-day files land.

Underlyings: NIFTY 50, BANK NIFTY (NSE) and SENSEX (BSE).
Observed inputs, each time-stamped and checked:
  * option chains, futures and spot close: india_eod.json (NSE / BSE F&O bhavcopy, end of day). The bhavcopy has
    no bid / ask, so those stay missing; IVs and Greeks are model outputs (Black-76 on the put-call-parity forward);
  * daily OHLC: Yahoo Finance via scripts/ranges.hist (which patches the latest session from the desk's India feed);
  * India VIX daily (NIFTY's 30-day implied vol index), the only implied-vol history available, so the implied-vol
    model can be back-tested for NIFTY only;
  * events: MOSPI advance release calendar 2026-27 and RBI's MPC schedule for FY27, plus option expiries from the chain.
Models, compared and never averaged blindly:
  implied (maturity-matched ATM IV, total-variance interpolation, √time), EWMA (λ 0.94), GARCH(1,1) (Gaussian QMLE),
  naive 20-session realised vol, ATR / high-low range model, and the risk-neutral distribution from the fitted smile.
Calibration: a rolling out-of-sample test over the last five years. The older 60 % chooses blend weights (minimum
QLIKE) and the empirical quantiles of standardised moves (fat tails). The newer 40 % is scored with those frozen
choices, which gives the coverage figures shown. Live bands then use weights and quantiles re-estimated on all five
years. Path statistics (touch probabilities and intraday highs / lows) come from a filtered-historical-simulation Monte
Carlo: GARCH dynamics driven by bootstrapped (close, high, low) standardised residual triples, scaled to the blended
volatility. These are real-world model probabilities, kept apart from risk-neutral ones.
Run: python scripts/india_deriv.py [--dry-run] [--eod path/to/india_eod.json]"""
import json, math, os, subprocess, sys, time, urllib.request
from datetime import date, datetime, timedelta, timezone
from zoneinfo import ZoneInfo

import numpy as np
from scipy.optimize import brentq, minimize
from scipy.signal import lfilter
from scipy.stats import norm

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

IST = ZoneInfo("Asia/Kolkata")
R = 0.065   # the rate india_eod.py uses for its IVs; stated on the page
CONF = [0.50, 0.68, 0.80, 0.95]
UND = {"NIFTY": {"y": "^NSEI", "vix": "^INDIAVIX", "name": "NIFTY 50"},
       "BANKNIFTY": {"y": "^NSEBANK", "name": "BANK NIFTY"},
       "SENSEX": {"y": "^BSESN", "name": "SENSEX"}}
HOLIDAYS = {"2026-12-25": "Christmas"}   # NSE trading holidays 2026 circular; the 2027 list was not issued when this was written
HOL_NOTE = "NSE 2026 holiday list; NSE has not issued its 2027 list, so only weekends are skipped after Dec 31 2026"
EVENTS = [   # MOSPI Advance Release Calendar 2026-27 (updated till Oct 2026); RBI press release on the FY27 MPC schedule
    ("2026-12-28", "India IIP (MOSPI)"), ("2026-12-29", "India Index of Services Production (MOSPI)"),
    ("2027-01-07", "India GDP first advance estimates FY27 (MOSPI)"), ("2027-01-12", "India CPI (MOSPI)"),
    ("2027-01-28", "India IIP (MOSPI)"), ("2027-02-05", "RBI MPC policy decision"), ("2027-02-12", "India CPI (MOSPI)"),
    ("2027-02-26", "India GDP Q3 FY27 and second advance estimates (MOSPI)"), ("2027-02-28", "India IIP (MOSPI)")]
EVENT_SRC = "MOSPI Advance Release Calendar 2026-27 (dates only; a holiday moves a release to the next working day) · RBI FY27 MPC schedule"
WT = "/tmp/indiaeod-deriv-wt"
EOD_URL = "https://raw.githubusercontent.com/anirudhpdoshi/AGRITrade/indiaeod/india_eod.json"


def r2(x, d=2):
    return None if x is None or not np.isfinite(x) else round(float(x), d)


# ---------------------------------------------------------------- calendar
def is_session(d):
    return d.weekday() < 5 and d.isoformat() not in HOLIDAYS


def next_sessions(d, n):
    out = []
    while len(out) < n:
        d += timedelta(days=1)
        if is_session(d): out.append(d)
    return out


def sessions_between(a, b):
    """trading sessions after a up to and including b"""
    n, d = 0, a
    while d < b:
        d += timedelta(days=1)
        if is_session(d): n += 1
    return n


# ---------------------------------------------------------------- Black-76 (index options on the parity forward)
def b76(F, K, T, s, call):
    if T <= 0 or s <= 0: return max(0.0, (F - K) if call else (K - F)) * math.exp(-R * max(T, 0))
    v = s * math.sqrt(T); d1 = (math.log(F / K) + 0.5 * v * v) / v; d2 = d1 - v; df = math.exp(-R * T)
    return df * (F * norm.cdf(d1) - K * norm.cdf(d2)) if call else df * (K * norm.cdf(-d2) - F * norm.cdf(-d1))


def iv76(px, F, K, T, call):
    if not (px and px > 0 and F > 0 and K > 0 and T > 0): return None
    intr = max(0.0, (F - K) if call else (K - F)) * math.exp(-R * T)
    if px <= intr + 1e-6: return None
    try:
        if b76(F, K, T, 4.0, call) < px: return None
        return brentq(lambda s: b76(F, K, T, s, call) - px, 1e-4, 4.0, xtol=1e-7)
    except Exception:
        return None


def greeks(S, F, K, T, s, call):
    """spot Greeks for a European index option priced on its forward: delta, gamma (per 1 index point),
    theta (₹-points per calendar day), vega (per 1 vol point)"""
    v = s * math.sqrt(T); d1 = (math.log(F / K) + 0.5 * v * v) / v; q_df = math.exp(-R * T) * F / S   # e^{-qT}
    delta = q_df * (norm.cdf(d1) if call else norm.cdf(d1) - 1)
    gamma = q_df * norm.pdf(d1) / (S * v)
    vega = q_df * S * norm.pdf(d1) * math.sqrt(T) / 100
    dt = 1 / 365
    th = b76(F * math.exp(-math.log(F / S) / T * dt), K, max(T - dt, 1e-6), s, call) - b76(F, K, T, s, call) if T > dt else None
    return delta, gamma, th, vega


# ---------------------------------------------------------------- price history
def history(sym, years=12):
    from ranges import hist
    D, O, H, L, C = hist(sym, years)
    return [date.fromisoformat(x) for x in D], np.asarray(O), np.asarray(H), np.asarray(L), np.asarray(C)


def ema(x, n):
    a = 2 / (n + 1); out = np.empty(len(x)); out[0] = x[0]
    for i in range(1, len(x)): out[i] = a * x[i] + (1 - a) * out[i - 1]
    return out


def resample_last(D, C, key):
    out, ks = [], []
    for d, c in zip(D, C):
        k = key(d)
        if ks and ks[-1] == k: out[-1] = c
        else: ks.append(k); out.append(c)
    return np.asarray(out)


def atr(H, L, C, n):
    tr = np.maximum(H[1:] - L[1:], np.maximum(abs(H[1:] - C[:-1]), abs(L[1:] - C[:-1])))
    a = np.empty(len(tr)); a[:n] = np.nan; a[n - 1] = tr[:n].mean()
    for i in range(n, len(tr)): a[i] = (a[i - 1] * (n - 1) + tr[i]) / n   # Wilder
    return a


# ---------------------------------------------------------------- volatility models (daily log returns)
def ewma_var(r, lam=0.94):
    """s2[t] = variance forecast for r[t] made with returns up to t-1"""
    s2 = np.empty(len(r)); s2[0] = r[:60].var()
    s2[1:] = lfilter([1 - lam], [1, -lam], r[:-1] ** 2, zi=[lam * s2[0]])[0]
    return s2


def garch_filter(r, w, a, b):
    s2 = np.empty(len(r)); s2[0] = r[:250].var()
    x = w + a * r[:-1] ** 2
    s2[1:] = lfilter([1], [1, -b], x, zi=[b * s2[0]])[0]
    return s2


def garch_fit(r):
    """GARCH(1,1) Gaussian QMLE on returns in % (scale-free); returns (w, a, b) in the input units"""
    x = r * 100; v = x.var()
    def nll(p):
        w, a, b = math.exp(p[0]), 1 / (1 + math.exp(-p[1])), 1 / (1 + math.exp(-p[2]))
        b = b * (0.9995 - a)
        s2 = garch_filter(x, w, a, b)
        return 0.5 * np.sum(np.log(s2) + x * x / s2)
    best = None
    for a0, b0 in ((0.08, 0.9), (0.05, 0.93), (0.12, 0.85)):
        p0 = [math.log(v * (1 - a0 - b0)), math.log(a0 / (1 - a0)), math.log((b0 / (0.9995 - a0)) / (1 - b0 / (0.9995 - a0)))]
        try:
            m = minimize(nll, p0, method="Nelder-Mead", options={"maxiter": 600, "xatol": 1e-5, "fatol": 1e-4})
            if best is None or m.fun < best.fun: best = m
        except Exception:
            pass
    p = best.x; a = 1 / (1 + math.exp(-p[1])); b = (1 / (1 + math.exp(-p[2]))) * (0.9995 - a); w = math.exp(p[0]) / 1e4
    return w, a, b


def garch_h(s2next, w, a, b, h):
    p = a + b; vl = w / (1 - p) if p < 1 else s2next
    k = np.arange(h)
    return float(np.sum(vl + p ** k * (s2next - vl)))


# ---------------------------------------------------------------- option chain analytics
def expiry_T(day, e):
    t0 = datetime.combine(day, datetime.min.time()).replace(hour=15, minute=30, tzinfo=IST)
    t1 = datetime.combine(e, datetime.min.time()).replace(hour=15, minute=30, tzinfo=IST)
    return (t1 - t0).total_seconds() / (365 * 86400)


def chain_analytics(ch, day, S, lot):
    out = []
    for ex in ch.get("expiries") or []:
        e = date.fromisoformat(ex["e"]); T = expiry_T(day, e)
        if T < 0.9 / 365: continue   # expired at this close
        rows = [r for r in ex["rows"] if r[0]]
        # put-call-parity forward from strikes near spot where both legs traded
        fs = []
        for K, c, p, *_ in rows:
            if c and p and c[0] and p[0] and (c[4] or 0) > 0 and (p[4] or 0) > 0 and abs(K / S - 1) < 0.02:
                fs.append(K + math.exp(R * T) * (c[0] - p[0]))
        F = float(np.median(fs)) if len(fs) >= 2 else S * math.exp(R * T)
        f_src = "put-call parity (median of %d strikes)" % len(fs) if len(fs) >= 2 else "spot × e^(rT) (parity unavailable)"
        pts = []   # out-of-the-money legs that traded
        for K, c, p, *_ in rows:
            leg, call = (c, True) if K >= F else (p, False)
            if not leg or not leg[0] or leg[0] < 0.5 or not (leg[4] or 0) > 0: continue
            s = iv76(leg[0], F, K, T, call)
            if s and 0.02 < s < 2.5: pts.append((math.log(K / F), s, K, leg[4] or 0))
        smile = None
        if len(pts) >= 5:
            x = np.array([q[0] for q in pts]); y = np.array([q[1] for q in pts])
            atm0 = float(np.interp(0, x, y)) if x.min() < 0 < x.max() else float(y[np.argmin(abs(x))])
            sd = atm0 * math.sqrt(T); keep = abs(x) <= 3.5 * sd
            if keep.sum() >= 5:
                x, y = x[keep], y[keep]; wt = np.exp(-0.5 * (x / sd) ** 2) + 0.05
                cf = np.polyfit(x, y, 2, w=np.sqrt(wt))
                smile = {"c": [float(v) for v in cf], "xmin": float(x.min()), "xmax": float(x.max())}
        def sig(K, smile=smile, F=F, pts=pts):
            if smile:
                x = min(max(math.log(K / F), smile["xmin"]), smile["xmax"])   # flat beyond the quoted strikes
                return float(np.polyval(smile["c"], x))
            if not pts: return None
            xs = np.array([q[0] for q in pts]); ys = np.array([q[1] for q in pts]); o = np.argsort(xs)
            return float(np.interp(math.log(K / F), xs[o], ys[o]))
        atm = sig(F)
        r25 = None
        if smile and atm:
            def kd(target, call):
                f = lambda lk: norm.cdf((-lk + 0.5 * sig(F * math.exp(lk)) ** 2 * T) / (sig(F * math.exp(lk)) * math.sqrt(T))) - target
                lo, hi = (0.0, 6 * atm * math.sqrt(T)) if call else (-6 * atm * math.sqrt(T), 0.0)
                try: return F * math.exp(brentq(f, lo, hi))
                except Exception: return None
            kc, kp = kd(0.25, True), kd(0.75, False)
            if kc and kp:
                ic, ip = sig(kc), sig(kp)
                r25 = {"k_call": r2(kc, 0), "k_put": r2(kp, 0), "iv_call": r2(ic * 100), "iv_put": r2(ip * 100),
                       "rr": r2((ic - ip) * 100), "bf": r2(((ic + ip) / 2 - atm) * 100),
                       "inside": bool(smile["xmin"] <= math.log(kp / F) and math.log(kc / F) <= smile["xmax"])}
        # positioning and model Greeks by strike
        strikes = []
        for K, c, p, dc, dp in rows:
            s = sig(K) or atm
            g = greeks(S, F, K, T, s, True) if s else None; gp = greeks(S, F, K, T, s, False) if s else None
            coi, poi = (c[5] if c else 0) or 0, (p[5] if p else 0) or 0
            gross = ((coi + poi) * lot * g[1] * S * S * 0.01 / 1e7) if g else None   # ₹ crore of delta per 1 % move, unsigned
            strikes.append({"k": K, "coi": coi, "poi": poi, "dcoi": dc, "dpoi": dp, "cvol": (c[4] if c else 0) or 0, "pvol": (p[4] if p else 0) or 0,
                            "cpx": c[0] if c else None, "ppx": p[0] if p else None, "iv": r2(s * 100) if s else None,
                            "cdelta": r2(g[0], 3) if g else None, "pdelta": r2(gp[0], 3) if gp else None, "gamma": r2(g[1], 6) if g else None,
                            "ctheta": r2(g[2], 2) if g and g[2] is not None else None, "ptheta": r2(gp[2], 2) if gp and gp[2] is not None else None,
                            "vega": r2(g[3], 2) if g else None, "ggam": r2(gross, 2)})
        out.append({"e": ex["e"], "kind": ex.get("kind"), "dte": (e - day).days, "sess": sessions_between(day, e), "T": T, "F": F, "f_src": f_src,
                    "atm": atm, "n_iv": len(pts), "smile": smile, "r25": r25, "strikes": strikes, "sig": sig})
    return out


def term_var(exps, Tq):
    """ATM implied variance to calendar time Tq: linear in total variance between expiries, flat vol outside"""
    pts = [(x["T"], x["atm"]) for x in exps if x["atm"]]
    if not pts: return None
    pts.sort()
    if Tq <= pts[0][0]: return pts[0][1] ** 2 * Tq
    if Tq >= pts[-1][0]: return pts[-1][1] ** 2 * Tq
    for (t0, s0), (t1, s1) in zip(pts, pts[1:]):
        if t0 <= Tq <= t1:
            w0, w1 = s0 * s0 * t0, s1 * s1 * t1
            return w0 + (w1 - w0) * (Tq - t0) / (t1 - t0)


def rn_dist(x, S):
    """risk-neutral density / P(S_T > K) from the fitted smile (Breeden–Litzenberger on Black-76 prices)"""
    if not x["smile"] or not x["atm"]: return None
    F, T, sd = x["F"], x["T"], x["atm"] * math.sqrt(x["T"])
    K = F * np.exp(np.linspace(-4 * sd, 4 * sd, 161)); dK = np.gradient(K)
    C = np.array([b76(F, k, T, x["sig"](k), True) for k in K])
    dC = np.gradient(C, K); d2 = np.gradient(dC, K)
    pa = np.clip(-math.exp(R * T) * dC, 0, 1); dens = np.clip(math.exp(R * T) * d2, 0, None)
    neg = float(np.sum(np.clip(math.exp(R * T) * d2, None, 0) * dK))
    return {"K": K, "p_above": pa, "dens": dens, "neg_mass": neg}


# ---------------------------------------------------------------- back-test and calibration
def qlike(r2_, s2):
    return np.mean(r2_ / s2 + np.log(s2))


def simplex(n, step=0.1):
    k = int(round(1 / step))
    def rec(m, left):
        if m == 1: yield (left,); return
        for i in range(left + 1):
            for t in rec(m - 1, left - i): yield (i,) + t
    for t in rec(n, k): yield np.array(t) / k


def backtest(r, C, s2e, s2g_fn, vix, h, rvd, idx):
    """rolling out-of-sample forecasts for horizon h (sessions) at every origin t in idx: each model's h-session
    variance from data up to t; realised log move C[t+h]/C[t]."""
    models = {"EWMA": [], "GARCH": [], "RV20": []}
    if vix is not None: models["IV"] = []
    real, org = [], []
    for t in idx:
        if t + h >= len(C): break
        models["EWMA"].append(s2e[t + 1] * h)
        models["GARCH"].append(s2g_fn(t, h))
        models["RV20"].append(rvd[t] ** 2 * h)
        if vix is not None: models["IV"].append((vix[t] / 100) ** 2 * h / 252)
        real.append(math.log(C[t + h] / C[t])); org.append(t)
    return {k: np.array(v) for k, v in models.items()}, np.array(real), np.array(org)


def calib(models, real, names):
    """minimum-QLIKE simplex weights on variance; standardised moves z = r / σ_blend"""
    M = np.vstack([models[n] for n in names]); best, bw = None, None
    for w in simplex(len(names)):
        v = w @ M; L = qlike(real ** 2, v)
        if best is None or L < best: best, bw = L, w
    z = real / np.sqrt(bw @ M)
    return bw, z


def qband(z, c):
    lo, hi = np.quantile(z, [(1 - c) / 2, 1 - (1 - c) / 2]); return float(lo), float(hi)


# ---------------------------------------------------------------- one underlying
def analyse(key, E, now):
    u = UND[key]; ch = (E.get("chains") or {}).get(key)
    day = date.fromisoformat(E["day"]); val = []
    if not ch: return {"key": key, "name": u["name"], "error": "No option chain for this underlying in the end-of-day file."}
    S = float(ch["spot"]); lot = ch.get("lot") or 1
    D, O, H, L, C = history(u["y"])
    if D[-1] < day:
        val.append(["warn", "Daily history", f"Yahoo ends {D[-1]}; the {day} bar is missing, so the official {day} close {S:,.2f} from the bhavcopy is appended (no high / low that day)."])
        D = D + [day]; O = np.append(O, S); H = np.append(H, S); L = np.append(L, S); C = np.append(C, S)
    elif D[-1] > day:
        val.append(["warn", "Option chain", f"Price history runs to {D[-1]} but the latest F&O bhavcopy is {day}: the chain is one session older than the prices."])
        cut = D.index(day) + 1 if day in D else len(D); D, O, H, L, C = D[:cut], O[:cut], H[:cut], L[:cut], C[:cut]
    diff = (C[-1] / S - 1) * 100
    val.append(["ok" if abs(diff) < 0.15 else "warn", "Spot close", f"{S:,.2f} official close {day} ({ch.get('exchange')} bhavcopy UndrlygPric); Yahoo / India feed close {C[-1]:,.2f} ({diff:+.2f}%)."])
    if ch.get("fut_px"): val.append(["ok", "Futures", f"{ch['fut_px']:,.2f} front-month index future close, expiry {ch.get('fut_exp') or '—'} (basis {(ch['fut_px'] / S - 1) * 100:+.2f}%)."])
    else: val.append(["miss", "Futures", "Index futures close not in this file yet; forwards come from put-call parity instead."])
    lr = np.diff(np.log(C)); n = len(lr)
    val.append(["ok", "OHLC history", f"{len(C):,} sessions {D[0]} → {D[-1]} (Yahoo Finance daily; the latest session from the desk's India feed when Yahoo lags)."])
    # --- trend and ranges
    emd = {n_: ema(C, n_) for n_ in (9, 20, 50)}
    Cw = resample_last(D, C, lambda d: d.isocalendar()[:2]); Cm = resample_last(D, C, lambda d: (d.year, d.month))
    emw = {n_: ema(Cw, n_) for n_ in (9, 20, 50)}; emm = {n_: ema(Cm, n_) for n_ in (9, 20, 50)}
    A14, A20 = atr(H, L, C, 14), atr(H, L, C, 20)
    hl_ok = (H > L)[1:]
    rv = {w: float(np.std(lr[-w:], ddof=1) * math.sqrt(252)) for w in (5, 10, 20, 30, 60, 90)}
    # rolling RV distribution over 5 years (cone)
    yrs5 = min(n, 1260); cone = {}
    for w in (5, 10, 20, 30, 60, 90):
        roll = np.array([np.std(lr[i - w:i], ddof=1) for i in range(n - yrs5 + w, n + 1)]) * math.sqrt(252)
        q = np.quantile(roll, [0, 0.05, 0.25, 0.5, 0.75, 0.95, 1])
        cone[w] = {"q": [r2(v * 100) for v in q], "now": r2(rv[w] * 100), "pct": r2(float(np.mean(roll <= rv[w]) * 100), 0)}
    # --- volatility models on the full sample
    s2e = ewma_var(lr)
    gw, ga, gb = garch_fit(lr[-2500:])
    s2g = garch_filter(lr, gw, ga, gb)
    s2e_next = 0.94 * s2e[-1] + 0.06 * lr[-1] ** 2
    s2g_next = gw + ga * lr[-1] ** 2 + gb * s2g[-1]
    # --- India VIX (NIFTY)
    vix = None; vix_now = None
    if u.get("vix"):
        try:
            Dv, _, _, _, Cv = history(u["vix"])
            mp = dict(zip(Dv, Cv)); vix = np.array([mp.get(d, np.nan) for d in D])
            for i in range(1, len(vix)):
                if not np.isfinite(vix[i]): vix[i] = vix[i - 1]
            vix_now = {"v": r2(vix[-1]), "date": Dv[-1].isoformat(), "pct5y": r2(float(np.mean(vix[-yrs5:] <= vix[-1]) * 100), 0)}
            val.append(["ok" if Dv[-1] >= day else "warn", "India VIX", f"{vix[-1]:.2f} on {Dv[-1]} (NSE's 30-day implied vol for NIFTY; history used to test the implied-vol model)."])
        except Exception as e:
            val.append(["miss", "India VIX", f"History unavailable ({type(e).__name__}); the implied-vol model is not back-tested."]); vix = None
    else:
        val.append(["miss", "Volatility index", f"No published implied-vol index for {u['name']}; its implied-vol model is shown but cannot be back-tested, so it gets no blend weight."])
    # --- option chain
    exps = chain_analytics(ch, day, S, lot)
    if not exps: return {"key": key, "name": u["name"], "error": "Every expiry in the file has expired at this close."}
    n_traded = sum(x["n_iv"] for x in exps)
    val.append(["ok", "Option chain", f"{len(exps)} live expiries, {sum(len(x['strikes']) for x in exps)} strike rows within ±10% of spot; {n_traded} out-of-the-money legs traded and priced for IV."])
    val.append(["miss", "Bid / ask", "Not in the end-of-day bhavcopy: IVs use closing prices, which can be stale for thinly traded strikes."])
    val.append(["model", "IV and Greeks", f"Model values: Black-76 on each expiry's put-call-parity forward, r {R * 100:.1f}% assumed, quadratic smile in log-moneyness weighted toward the money."])
    # --- horizons
    mon = [x for x in exps if x["kind"] == "monthly"]
    exp_major = mon[0] if mon else exps[0]
    H_list = [("1d", "Next session", 1), ("5d", "Next 5 sessions", 5), ("20d", "Next 20 sessions", 20),
              ("exp", "To " + date.fromisoformat(exp_major["e"]).strftime("%b %d") + " " + (exp_major["kind"] or "") + " expiry", max(1, exp_major["sess"]))]
    # --- back-test (last 5 years of origins)
    t_end = n - 1; t0 = max(300, t_end - 1260)
    rvd = np.array([np.std(lr[max(0, i - 19):i + 1], ddof=1) if i >= 19 else np.nan for i in range(n)])
    refit_every = 63; gp_cache = {}
    def gparams(t):
        k = (t // refit_every) * refit_every
        if k not in gp_cache: gp_cache[k] = garch_fit(lr[max(0, k - 2500):k + 1])
        return gp_cache[k]
    gpath = {}
    def s2g_fn(t, h):
        k = (t // refit_every) * refit_every
        if k not in gpath: w_, a_, b_ = gparams(t); gpath[k] = (garch_filter(lr, w_, a_, b_), w_, a_, b_)
        s2, w_, a_, b_ = gpath[k]; nxt = w_ + a_ * lr[t] ** 2 + b_ * s2[t]
        return garch_h(nxt, w_, a_, b_, h)
    vix_lr = None
    if vix is not None: vix_lr = vix[1:]   # aligned to returns: vix_lr[t] is the close on the day of return t
    names = ["EWMA", "GARCH", "RV20"] + (["IV"] if vix is not None else [])
    rv20_hist = np.array([rvd[t] for t in range(n)])
    horizons = []
    sim_needed = max(h for _, _, h in H_list)
    for hk, hl, h in H_list:
        idx = list(range(t0, t_end - h + 1))
        models, real, org = backtest(lr, C[1:], s2e, s2g_fn, vix_lr, h, rvd, idx)
        if len(real) < 200:
            horizons.append({"k": hk, "label": hl, "h": h, "error": "Too few out-of-sample observations."}); continue
        cut = int(len(real) * 0.6)
        tr = {k: v[:cut] for k, v in models.items()}; te = {k: v[cut:] for k, v in models.items()}
        w_tr, z_tr = calib(tr, real[:cut], names)
        sig_te = np.sqrt(w_tr @ np.vstack([te[n_] for n_ in names])); z_te = real[cut:] / sig_te
        cov = []
        for c in CONF:
            lo, hi = qband(z_tr, c); zn = norm.ppf(0.5 + c / 2)
            inside = (z_te >= lo) & (z_te <= hi); inside_n = abs(z_te) <= zn
            width = np.mean(np.exp(sig_te * hi) - np.exp(sig_te * lo)) * 100
            cov.append({"c": c, "hit": r2(float(inside.mean()) * 100, 1), "hit_normal": r2(float(inside_n.mean()) * 100, 1),
                        "above": r2(float((z_te > hi).mean()) * 100, 1), "below": r2(float((z_te < lo).mean()) * 100, 1), "width_pct": r2(width, 2)})
        # regimes on the test set
        rg = []
        for j, t in enumerate(org[cut:]):
            past = rv20_hist[max(20, t - 756):t + 1]; past = past[np.isfinite(past)]
            hv = len(past) > 50 and rv20_hist[t] >= np.quantile(past, 0.8)
            m20 = math.log(C[t + 1] / C[max(0, t - 19)]) / (rvd[t] * math.sqrt(20)) if rvd[t] else 0
            rg.append("high-vol" if hv else "trending" if abs(m20) > 1.0 else "sideways")
        rg = np.array(rg); per_reg = {}
        lo68, hi68 = qband(z_tr, 0.68); lo95, hi95 = qband(z_tr, 0.95)
        for g in ("trending", "sideways", "high-vol"):
            m_ = rg == g
            if m_.sum() >= 20:
                per_reg[g] = {"n": int(m_.sum()), "hit68": r2(float(((z_te[m_] >= lo68) & (z_te[m_] <= hi68)).mean()) * 100, 1),
                              "hit95": r2(float(((z_te[m_] >= lo95) & (z_te[m_] <= hi95)).mean()) * 100, 1),
                              "ratio": r2(float(np.sqrt(np.mean(z_te[m_] ** 2))), 2)}
        # each model alone on the test set
        mod_te = {k: {"qlike": r2(float(qlike(real[cut:] ** 2, v)), 4), "ratio": r2(float(np.sqrt(np.mean(real[cut:] ** 2 / v))), 2)} for k, v in te.items()}
        recent = [{"origin": D[t + 1].isoformat(), "end": D[t + 1 + h].isoformat(), "sigma_pct": r2(float(s) * 100), "move_pct": r2((math.exp(rr) - 1) * 100), "z": r2(float(z), 2)}
                  for t, s, rr, z in list(zip(org[cut:], sig_te, real[cut:], z_te))[-(10 * max(1, min(h, 5))):][::max(1, min(h, 5))]][-8:]
        # live: weights and quantiles from the whole back-test
        w_all, z_all = calib(models, real, names)
        live = {"EWMA": s2e_next * h, "GARCH": garch_h(s2g_next, gw, ga, gb, h), "RV20": rv[20] ** 2 / 252 * h}
        tgt = next_sessions(day, h)[-1]; Tcal = expiry_T(day, tgt)
        ivv = term_var(exps, Tcal); live_iv = ivv
        if vix is not None and ivv is not None: live["IV"] = ivv
        sig_b = math.sqrt(sum(w_all[i] * live[n_] for i, n_ in enumerate(names)))
        bands = []
        for c in CONF:
            lo, hi = qband(z_all, c)
            bands.append({"c": c, "lo": r2(S * math.exp(sig_b * lo)), "hi": r2(S * math.exp(sig_b * hi)), "zlo": r2(lo, 3), "zhi": r2(hi, 3)})
        comp = {k: {"sigma_pct": r2(math.sqrt(v) * 100), "move68": r2(S * (math.exp(math.sqrt(v)) - 1), 0), "ann": r2(math.sqrt(v * 252 / h) * 100)} for k, v in live.items()}
        if live_iv is not None:
            comp["IV"] = {"sigma_pct": r2(math.sqrt(live_iv) * 100), "move68": r2(S * (math.exp(math.sqrt(live_iv)) - 1), 0), "ann": r2(math.sqrt(live_iv / Tcal) * 100),
                          "blended": "IV" in names, "tcal_days": r2(Tcal * 365, 1)}
        bias = r2(float(np.sqrt(np.mean(z_te ** 2))), 2)
        horizons.append({"k": hk, "label": hl, "h": h, "target": tgt.isoformat(), "sigma_pct": r2(sig_b * 100, 3), "weights": {n_: r2(float(w_all[i]), 2) for i, n_ in enumerate(names)},
                         "weights_test": {n_: r2(float(w_tr[i]), 2) for i, n_ in enumerate(names)}, "bands": bands, "models": comp, "coverage": cov, "regimes": per_reg,
                         "models_test": mod_te, "recent": recent, "bias": bias, "n_test": int(len(z_te)), "n_eff": int(len(z_te) / h), "test_from": D[org[cut] + 1].isoformat(),
                         "test_to": D[org[-1] + 1].isoformat(), "_sig": sig_b})
    # --- Monte Carlo (filtered historical simulation) for paths, touches, intraday ranges
    sd_g = np.sqrt(s2g)
    m_ok = np.isfinite(sd_g) & hl_ok
    zt = (lr / sd_g)[m_ok][-2500:]; ut = (np.log(H[1:] / C[:-1]) / sd_g)[m_ok][-2500:]; dt_ = (np.log(L[1:] / C[:-1]) / sd_g)[m_ok][-2500:]
    mu = zt.mean(); zt, ut, dt_ = zt - mu, ut - mu, dt_ - mu   # no drift: the model takes no directional view
    rng = np.random.default_rng(int(day.strftime("%Y%m%d")))
    N = 20000; Hs = sim_needed
    pick = rng.integers(0, len(zt), size=(N, Hs))
    s2 = np.full(N, s2g_next); logc = np.zeros((N, Hs)); hi_ = np.zeros((N, Hs)); lo_ = np.zeros((N, Hs)); prev = np.zeros(N)
    for k in range(Hs):
        s = np.sqrt(s2); z = zt[pick[:, k]]
        hi_[:, k] = prev + s * np.maximum(ut[pick[:, k]], z); lo_[:, k] = prev + s * np.minimum(dt_[pick[:, k]], z)
        prev = prev + s * z; logc[:, k] = prev
        s2 = gw + ga * (s * z) ** 2 + gb * s2
    # key levels
    e0 = exps[0]
    def wall(x, side):
        st = [s_ for s_ in x["strikes"] if (s_["coi"] if side == "c" else s_["poi"])]
        return max(st, key=lambda s_: s_["coi"] if side == "c" else s_["poi"])["k"] if st else None
    hi20, lo20 = float(H[-20:].max()), float(L[-20:].min())
    lv = [("Call OI wall " + date.fromisoformat(e0["e"]).strftime("%b %d"), wall(e0, "c")), ("Put OI wall " + date.fromisoformat(e0["e"]).strftime("%b %d"), wall(e0, "p")),
          ("20-session high", hi20), ("20-session low", lo20), ("Daily EMA 20", float(emd[20][-1])), ("Daily EMA 50", float(emd[50][-1])),
          ("+1 ATR14", S + float(A14[-1])), ("−1 ATR14", S - float(A14[-1]))]
    if exp_major is not e0:
        lv += [("Call OI wall " + date.fromisoformat(exp_major["e"]).strftime("%b %d"), wall(exp_major, "c")), ("Put OI wall " + date.fromisoformat(exp_major["e"]).strftime("%b %d"), wall(exp_major, "p"))]
    seen = set(); levels = []
    for nm, v in lv:
        if v is None or abs(v / S - 1) < 1e-4: continue
        key_ = round(v, 0)
        if key_ in seen: continue
        seen.add(key_); levels.append([nm, float(v)])
    rnd = {x["e"]: rn_dist(x, S) for x in exps[:6]}
    sims = {}
    for hz in horizons:
        if hz.get("error"): continue
        h = hz["h"]; sg_ = math.sqrt(garch_h(s2g_next, gw, ga, gb, h)); c_ = hz["_sig"] / sg_ if sg_ else 1
        lc = logc[:, h - 1] * c_; mx = hi_[:, :h].max(axis=1) * c_; mn = lo_[:, :h].min(axis=1) * c_
        P = S * np.exp(lc)
        hz["central"] = r2(float(np.median(P))); hz["p_above"] = r2(float((P > S).mean()) * 100, 1); hz["p_below"] = r2(float((P < S).mean()) * 100, 1)
        hz["exp_high"] = r2(float(np.mean(S * np.exp(mx)))); hz["exp_low"] = r2(float(np.mean(S * np.exp(mn))))
        hz["med_high"] = r2(float(np.median(S * np.exp(mx)))); hz["med_low"] = r2(float(np.median(S * np.exp(mn))))
        hz["mc_q"] = {str(c): [r2(float(np.quantile(P, (1 - c) / 2))), r2(float(np.quantile(P, 1 - (1 - c) / 2)))] for c in CONF}
        hz["atr_range"] = r2(float(np.nanmean(A14[-1:])) * math.sqrt(h), 0)   # ATR-scaled guide
        rng_hist = []   # realised high-low over h sessions in the last two years, % of the start close
        for t in range(max(1, len(C) - 504), len(C) - h):
            rng_hist.append((H[t + 1:t + 1 + h].max() - L[t + 1:t + 1 + h].min()) / C[t] * 100)
        hz["hl_hist"] = {"median": r2(float(np.median(rng_hist)), 2), "p80": r2(float(np.quantile(rng_hist, 0.8)), 2)} if rng_hist else None
        tch = []
        rn_x = rnd.get(exp_major["e"]) if hz["k"] == "exp" else None
        for nm, v in levels:
            up = v > S; lnv = math.log(v / S)
            t_ = float((mx >= lnv).mean() if up else (mn <= lnv).mean()) * 100
            cl = float((lc >= lnv).mean() if up else (lc <= lnv).mean()) * 100
            rnp = None
            if rn_x is not None:
                pa = float(np.interp(v, rn_x["K"], rn_x["p_above"])); rnp = (pa if up else 1 - pa) * 100
            tch.append({"name": nm, "level": r2(v), "dir": "up" if up else "down", "dist_pct": r2((v / S - 1) * 100, 2), "touch": r2(t_, 1), "close_beyond": r2(cl, 1), "rn_beyond": r2(rnp, 1)})
        hz["touch"] = tch
        lo_b, hi_b = np.quantile(P, [0.0025, 0.9975]); edges = np.linspace(lo_b, hi_b, 41); cnt, _ = np.histogram(P, edges)
        sims[hz["k"]] = {"edges": [r2(float(x)) for x in edges], "pct": [r2(float(x) / N * 100, 2) for x in cnt]}
        del hz["_sig"]
    # --- positioning
    pos = []
    for x in exps[:6]:
        st = x["strikes"]; tc = sum(s_["coi"] for s_ in st); tp = sum(s_["poi"] for s_ in st)
        vol = sorted(st, key=lambda s_: -(s_["cvol"] + s_["pvol"])); tv = sum(s_["cvol"] + s_["pvol"] for s_ in st) or 1
        top = lambda f, rev=True: [[s_["k"], s_[f]] for s_ in sorted([s_ for s_ in st if s_[f] and (s_[f] > 0) == rev], key=lambda s_: -s_[f] if rev else s_[f])[:3]]
        near = sorted(st, key=lambda s_: abs(s_["k"] - S))[:1]
        gz = sorted([s_ for s_ in st if s_["ggam"]], key=lambda s_: -s_["ggam"])[:3]
        pos.append({"e": x["e"], "kind": x["kind"], "dte": x["dte"], "sess": x["sess"], "F": r2(x["F"]), "f_src": x["f_src"], "atm_iv": r2(x["atm"] * 100) if x["atm"] else None,
                    "call_oi": tc, "put_oi": tp, "pcr": r2(tp / tc, 2) if tc else None, "call_wall": wall(x, "c"), "put_wall": wall(x, "p"),
                    "c_add": top("dcoi"), "p_add": top("dpoi"), "c_cut": top("dcoi", False), "p_cut": top("dpoi", False),
                    "vol_top": [[s_["k"], s_["cvol"] + s_["pvol"]] for s_ in vol[:5]], "vol_top_share": r2(sum(s_["cvol"] + s_["pvol"] for s_ in vol[:5]) / tv * 100, 1),
                    "atm_k": near[0]["k"] if near else None, "gamma_top": [[s_["k"], s_["ggam"]] for s_ in gz], "r25": x["r25"], "n_iv": x["n_iv"],
                    "strikes": [s_ for s_ in st if abs(s_["k"] / S - 1) <= 0.06]})
    wk = [p for p in pos if p["kind"] == "weekly"]; mo = [p for p in pos if p["kind"] == "monthly"]
    oi_split = {"weekly": sum(p["call_oi"] + p["put_oi"] for p in wk), "monthly": sum(p["call_oi"] + p["put_oi"] for p in mo)}
    # pin / acceleration read for the nearest expiry
    p0 = pos[0]; h1 = horizons[0] if horizons and not horizons[0].get("error") else None
    pin = None
    if p0["gamma_top"] and h1:
        k_, g_ = p0["gamma_top"][0]; b68 = [b for b in h1["bands"] if b["c"] == 0.68][0]
        pin = {"k": k_, "ggam": g_, "within68": bool(b68["lo"] <= k_ <= b68["hi"]), "sess": p0["sess"]}
    def accel(p, side):
        w_ = p["call_wall"] if side == "c" else p["put_wall"]; st = exps[0]["strikes"]
        if not w_: return None
        f = "coi" if side == "c" else "poi"; wv = next((s_[f] for s_ in st if s_["k"] == w_), 0)
        beyond = [s_ for s_ in st if (s_["k"] > w_ if side == "c" else s_["k"] < w_)]
        beyond = sorted(beyond, key=lambda s_: abs(s_["k"] - w_))[:3]
        if not beyond or not wv: return None
        avg = sum(s_[f] for s_ in beyond) / len(beyond)
        return {"wall": w_, "wall_oi": wv, "beyond_avg": r2(avg, 0), "ratio": r2(avg / wv, 2), "next": [s_["k"] for s_ in beyond]}
    # --- regime
    def stack(e9, e20, e50, px):
        if px > e9 > e20 > e50: return "bull"
        if px < e9 < e20 < e50: return "bear"
        return "mixed"
    st_d = stack(emd[9][-1], emd[20][-1], emd[50][-1], C[-1]); st_w = stack(emw[9][-1], emw[20][-1], emw[50][-1], Cw[-1]); st_m = stack(emm[9][-1], emm[20][-1], emm[50][-1], Cm[-1])
    rng20 = (H[-20:].max() - L[-20:].min()) / A20[-1]
    rr20 = [(H[i - 19:i + 1].max() - L[i - 19:i + 1].min()) / A20[i - 1] for i in range(max(40, len(C) - 756), len(C)) if np.isfinite(A20[i - 1])]
    rng_pct = float(np.mean(np.array(rr20) <= rng20) * 100) if rr20 else None
    brk = "up" if C[-1] >= H[-21:-1].max() else "down" if C[-1] <= L[-21:-1].min() else None
    m20 = math.log(C[-1] / C[-21]) / (rv[20] / math.sqrt(252) * math.sqrt(20))
    if brk: trend = "Breaking out " + ("up" if brk == "up" else "down")
    elif abs(m20) > 1 and st_d != "mixed": trend = "Trending " + ("up" if m20 > 0 else "down")
    elif rng_pct is not None and rng_pct <= 35: trend = "Consolidating"
    else: trend = "Range-bound / mixed"
    vtrend = "Expanding" if rv[5] > rv[20] * 1.15 and rv[20] > rv[60] else "Contracting" if rv[5] < rv[20] * 0.85 and rv[20] < rv[60] else "Stable"
    atm_now = exps[0]["atm"] if exps[0]["atm"] else None
    regime = {"trend": trend, "vol": vtrend, "stack": {"daily": st_d, "weekly": st_w, "monthly": st_m}, "mom20_z": r2(m20, 2), "range20_atr": r2(rng20, 2), "range20_pct": r2(rng_pct, 0),
              "rv20_pct": cone[20]["pct"], "atm_iv": r2(atm_now * 100) if atm_now else None, "iv_rv": r2((atm_now - rv[20]) * 100) if atm_now else None,
              "rr25": exps[0]["r25"]["rr"] if exps[0]["r25"] else None}
    # --- scenarios at 5 sessions and to the major expiry
    scen = []
    for hz in [h_ for h_ in horizons if h_["k"] in ("5d", "exp") and not h_.get("error")]:
        b = {x_["c"]: x_ for x_ in hz["bands"]}
        res = [v for nm, v in levels if v > S * 1.0005 and ("Call OI" in nm or "high" in nm)]; sup = [v for nm, v in levels if v < S * 0.9995 and ("Put OI" in nm or "low" in nm)]
        up_t = min(res) if res and min(res) <= b[0.95]["hi"] else b[0.68]["hi"]; dn_t = max(sup) if sup and max(sup) >= b[0.95]["lo"] else b[0.68]["lo"]
        h = hz["h"]; sg_ = math.sqrt(garch_h(s2g_next, gw, ga, gb, h)); c_ = hz["sigma_pct"] / 100 / sg_ if sg_ else 1
        lc = logc[:, h - 1] * c_; P = S * np.exp(lc)
        pu, pd = float((P > up_t).mean()), float((P < dn_t).mean())
        a14 = float(A14[-1])
        scen.append({"k": hz["k"], "label": hz["label"], "target_date": hz["target"],
                     "bull": {"trigger": r2(up_t), "range": [r2(max(up_t, b[0.80]["hi"])), r2(max(up_t, b[0.95]["hi"]))], "p": r2(pu * 100, 1), "invalid": r2(up_t - 0.5 * a14)},
                     "base": {"range": [r2(dn_t), r2(up_t)], "zone": [b[0.50]["lo"], b[0.50]["hi"]], "p": r2((1 - pu - pd) * 100, 1)},
                     "bear": {"trigger": r2(dn_t), "range": [r2(min(dn_t, b[0.95]["lo"])), r2(min(dn_t, b[0.80]["lo"]))], "p": r2(pd * 100, 1), "invalid": r2(dn_t + 0.5 * a14)}})
    # --- risks
    gaps = np.log(O[1:] / C[:-1])[-252:]; gaps = gaps[np.isfinite(gaps)]
    horizon_end = max(date.fromisoformat(h_["target"]) for h_ in horizons if not h_.get("error"))
    ev = [{"date": d_, "what": w_} for d_, w_ in EVENTS if day < date.fromisoformat(d_) <= horizon_end]
    ev += [{"date": x["e"], "what": f"{u['name']} {x['kind']} option expiry"} for x in exps if date.fromisoformat(x["e"]) <= horizon_end]
    ev.sort(key=lambda x: x["date"])
    risks = {"gap_p95": r2(float(np.quantile(abs(gaps), 0.95)) * 100, 2) if len(gaps) else None, "gap_p95_pts": r2(float(np.quantile(abs(gaps), 0.95)) * S, 0) if len(gaps) else None,
             "gap_big": int((abs(gaps) > 0.01).sum()) if len(gaps) else None, "events": ev, "event_src": EVENT_SRC,
             "liquidity": {"atm_vol": next((s_["cvol"] + s_["pvol"] for s_ in exps[0]["strikes"] if s_["k"] == p0["atm_k"]), None), "n_iv": exps[0]["n_iv"]}}
    # term structure
    term = [{"e": x["e"], "kind": x["kind"], "dte": x["dte"], "sess": x["sess"], "atm": r2(x["atm"] * 100) if x["atm"] else None, "F": r2(x["F"]), "basis_pct": r2((x["F"] / S - 1) * 100, 3),
             "r25": x["r25"]} for x in exps]
    greeks_atm = [{"k": s_["k"], "iv": s_["iv"], "cdelta": s_["cdelta"], "pdelta": s_["pdelta"], "gamma": s_["gamma"], "ctheta": s_["ctheta"], "ptheta": s_["ptheta"], "vega": s_["vega"],
                   "cpx": s_["cpx"], "ppx": s_["ppx"]} for s_ in sorted(exps[0]["strikes"], key=lambda s_: abs(s_["k"] - S))[:7]]
    greeks_atm.sort(key=lambda g_: g_["k"])
    rn_out = {}
    for e_, x in rnd.items():
        if not x: continue
        sel = np.linspace(0, len(x["K"]) - 1, 41).astype(int)
        rn_out[e_] = {"K": [r2(float(x["K"][i]), 0) for i in sel], "p_above": [r2(float(x["p_above"][i]) * 100, 1) for i in sel], "neg_mass": r2(abs(x["neg_mass"]) * 100, 2)}
    # confidence grade
    h5 = next((h_ for h_ in horizons if h_["k"] == "5d" and not h_.get("error")), None)
    dev = max(abs(c_["hit"] - c_["c"] * 100) for c_ in h5["coverage"]) if h5 else 99
    stale = (now.astimezone(IST).date() - day).days > 4
    grade = "High" if dev <= 4 and not stale and vix is not None else "Medium" if dev <= 8 and not stale else "Low"
    why = [f"5-session bands landed within {dev:.1f} pts of their target coverage out of sample" if h5 else "5-session back-test unavailable"]
    if vix is None: why.append("no implied-vol history, so the implied model is unvalidated and unweighted")
    if stale: why.append("the option chain is more than a few days old")
    return {"key": key, "name": u["name"], "exchange": ch.get("exchange"), "day": day.isoformat(), "spot": r2(S), "lot": lot,
            "fut_px": ch.get("fut_px"), "fut_exp": ch.get("fut_exp"), "last_bar": D[-1].isoformat(), "close_hist": r2(float(C[-1])),
            "ema": {"daily": {str(k): r2(float(v[-1])) for k, v in emd.items()}, "weekly": {str(k): r2(float(v[-1])) for k, v in emw.items()}, "monthly": {str(k): r2(float(v[-1])) for k, v in emm.items()},
                    "note": "weekly and monthly EMAs include the current, unfinished week / month"},
            "atr": {"14": r2(float(A14[-1])), "20": r2(float(A20[-1])), "14_pct": r2(float(A14[-1] / S * 100), 2)},
            "rv": {str(k): r2(v * 100) for k, v in rv.items()}, "cone": {str(k): v for k, v in cone.items()},
            "ewma": r2(math.sqrt(s2e_next * 252) * 100), "garch": {"now": r2(math.sqrt(s2g_next * 252) * 100), "lr": r2(math.sqrt(gw / (1 - ga - gb) * 252) * 100) if ga + gb < 1 else None,
                                                                   "alpha": r2(ga, 4), "beta": r2(gb, 4), "persist": r2(ga + gb, 4)},
            "vix": vix_now, "term": term, "greeks_atm": greeks_atm, "greeks_exp": exps[0]["e"], "horizons": horizons, "sims": sims, "rn": rn_out,
            "positioning": pos, "oi_split": oi_split, "pin": pin, "accel": {"call": accel(p0, "c"), "put": accel(p0, "p")},
            "gex_note": "Signed dealer gamma is not shown: public NSE / BSE data gives open interest by strike but not who is long or short it (participant-wise OI is not split by strike or index), so any dealer-gamma sign would be an assumption. Gross gamma by strike (open interest × model gamma, unsigned) is shown instead.",
            "regime": regime, "scenarios": scen, "risks": risks, "levels": [[nm, r2(v)] for nm, v in levels], "validation": val,
            "confidence": {"grade": grade, "why": why}}


def main():
    now = datetime.now(timezone.utc)
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    if "--eod" in sys.argv: E = json.load(open(sys.argv[sys.argv.index("--eod") + 1]))
    else: E = json.loads(urllib.request.urlopen(EOD_URL + "?t=" + str(int(time.time())), timeout=30).read())
    out = {"updated_at": now.isoformat(timespec="seconds"), "eod_day": E.get("day"), "eod_updated": E.get("updated_at"), "r": R, "conf": CONF, "holidays": HOL_NOTE, "und": {}, "errors": []}
    for k in UND:
        t0 = time.time()
        try:
            out["und"][k] = analyse(k, E, now)
        except Exception as e:
            import traceback; traceback.print_exc()
            out["errors"].append(f"{k}: {type(e).__name__}: {str(e)[:160]}")
        print(f"{k}: {time.time() - t0:.1f}s", flush=True)
    out["source"] = "NSE / BSE F&O bhavcopies (end of day) · Yahoo Finance daily OHLC and India VIX · MOSPI and RBI calendars. Model outputs are labelled; nothing is a price quote."
    if "--dry-run" in sys.argv:
        json.dump(out, open(os.path.join(root, "india_deriv.dry.json"), "w"), indent=1); print("dry run written"); return
    sh = lambda *a, cwd=None, check=True: subprocess.run(a, cwd=cwd, check=check, capture_output=True, text=True)
    for k, v in (("user.name", "desk-india-eod-bot"), ("user.email", "41898282+github-actions[bot]@users.noreply.github.com")):
        sh("git", "config", k, v, cwd=root)
    for attempt in range(3):
        sh("rm", "-rf", WT, check=False); sh("git", "worktree", "prune", cwd=root, check=False)
        sh("git", "fetch", "-q", "--depth", "1", "origin", "indiaeod:refs/remotes/origin/indiaeod", cwd=root)
        sh("git", "worktree", "add", "-f", "-B", "indiaeod", WT, "origin/indiaeod", cwd=root)
        with open(os.path.join(WT, "india_deriv.json"), "w", encoding="utf-8") as f:
            json.dump(out, f, separators=(",", ":"), ensure_ascii=False, allow_nan=False)
        sh("git", "add", "india_deriv.json", cwd=WT)
        sh("git", "commit", "-q", "--amend", "-m", "india eod + derivatives insights: " + out["updated_at"], cwd=WT)
        if sh("git", "push", "-q", "-f", "--force-with-lease=indiaeod:origin/indiaeod", "origin", "indiaeod", cwd=WT, check=False).returncode == 0: break
        time.sleep(20)
    print("published india_deriv.json", out["errors"])


if __name__ == "__main__":
    main()

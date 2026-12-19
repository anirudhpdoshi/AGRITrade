#!/usr/bin/env python3
"""Index options chains for the US Markets page (owner, Dec 2 2026) -> ixchain.json on the `ixchain` branch.

Source: Yahoo Finance option chains (delayed ~15 min; the contracts are Cboe-listed) —
  S&P 500 index options (^SPX), Nasdaq-100 index options (^NDX) and, for the Dow, the DIA ETF (tracks the Dow ÷ 100; Yahoo
  carries no Dow index chain, so strikes are shown in Dow points = DIA strike × 100).
Per contract: last price, bid, ask, change, volume, open interest, implied volatility (Yahoo's).
Open interest is the exchange's previous-day figure (it changes once a day), so OI change = today's OI − the previous
session's OI, from the snapshots this job keeps; the first day shows no change rather than a guess.
Also: index level, its E-mini futures (ES, NQ, YM) and every expiry's type (monthly = third Friday, else weekly/daily).
Expiries: the next 8 plus monthlies to ~4 months. Strikes: within ±8 % of the index.
Indian index options (NIFTY 50, BANK NIFTY, SENSEX) are NOT collected: NSE's and BSE's website terms prohibit systematic
automated collection without consent, and no free licensed feed is available here — the page labels them unavailable.
Run: python scripts/ixchain.py [--dry-run]
"""
import json, os, subprocess, sys, time, urllib.request
from datetime import datetime, timezone, date, timedelta

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import ud_common as UDC

ROOT = UDC.ROOT
WT = os.path.join(ROOT, ".ixchain-wt")
PREV = "https://raw.githubusercontent.com/anirudhpdoshi/AGRITrade/ixchain/ixchain.json"
IDX = {  # key: yahoo chain symbol, name, futures, strike scale (DIA → Dow points), index symbol for the level
    "SPX": ("^SPX", "S&P 500", "ES=F", 1, "^GSPC"),
    "NDX": ("^NDX", "Nasdaq 100", "NQ=F", 1, "^NDX"),
    "DJX": ("DIA", "Dow Jones", "YM=F", 100, "^DJI"),
}
BAND = 0.08
N_NEAR = 8
MONTHLY_DAYS = 125


def third_friday(d):
    f = date(d.year, d.month, 1)
    f += timedelta(days=(4 - f.weekday()) % 7)
    return f + timedelta(days=14)


FRI_HOL = {date(2026, 12, 25), date(2027, 3, 26), date(2027, 6, 18), date(2027, 12, 24)}   # NYSE Friday closures: that week's options expire Thursday


def kind(ex, listed=()):
    tf = third_friday(ex)
    nxt = ex + timedelta(days=1)
    if ex == tf or (ex == tf - timedelta(days=1) and tf not in listed):   # the Thursday only when that Friday is an exchange holiday
        return "monthly"
    q_end = ex.month in (3, 6, 9, 12) and (ex + timedelta(days=1 if ex.weekday() < 4 else 3)).month != ex.month
    if q_end and ex.weekday() != 4:
        return "quarterly"
    if ex.weekday() == 4 or (ex.weekday() == 3 and nxt in FRI_HOL):
        return "weekly"
    return "daily"


def num(x):
    try:
        x = float(x)
        return None if x != x else x
    except (TypeError, ValueError):
        return None


def last_px(sym):
    T = UDC.yf().Ticker(sym)
    try:
        v = float(T.fast_info["last_price"])
        if v > 0:
            return v
    except Exception:
        pass
    h = T.history(period="5d")["Close"].dropna()
    return float(h.iloc[-1]) if len(h) else None


def build(key, prev_oi, today):
    ysym, name, fut, sc, isym = IDX[key]
    T_ = UDC.yf().Ticker(ysym)
    S = last_px(ysym)
    if not S:
        raise ValueError("no underlying price")
    level = last_px(isym) if isym != ysym else S
    fpx = None
    try:
        fpx = last_px(fut)
    except Exception:
        pass
    exps = []
    for e in (T_.options or []):
        ex = date.fromisoformat(e)
        if (ex - today).days < 0:
            continue
        exps.append(ex)
    exps.sort()
    pick = exps[:N_NEAR] + [x for x in exps[N_NEAR:] if kind(x, exps) == "monthly" and (x - today).days <= MONTHLY_DAYS]
    out_exp, snap = [], {}
    for ex in pick:
        e = ex.isoformat()
        try:
            ch = T_.option_chain(e)
        except Exception as x:
            print(f"  ! {ysym} {e}: {type(x).__name__}")
            continue
        rows = {}
        for side, df in (("c", ch.calls), ("p", ch.puts)):
            for o in df.to_dict("records"):
                K = num(o.get("strike"))
                if not K or abs(K / S - 1) > BAND:
                    continue
                oi = num(o.get("openInterest")) or 0
                iv = num(o.get("impliedVolatility"))
                rec = [num(o.get("lastPrice")), num(o.get("bid")), num(o.get("ask")), num(o.get("change")), num(o.get("volume")) or 0,
                       int(oi), round(iv * 100, 2) if iv and 0.005 < iv < 3 else None]
                lt = o.get("lastTradeDate")
                rec.append(int(lt.timestamp()) if hasattr(lt, "timestamp") else None)
                rows.setdefault(K, {})[side] = rec
                snap.setdefault(e, {}).setdefault(side, {})[str(K)] = int(oi)
        if not rows:
            continue
        # ΔOI against the previous session's open interest (kept by this job; Yahoo's OI is the prior day's exchange figure)
        P = prev_oi.get(e) or {}
        base = P.get("base") if P.get("cur", {}).get("d") == today.isoformat() else P.get("cur")
        out_rows = []
        for K in sorted(rows):
            r = rows[K]
            d = {}
            for side in ("c", "p"):
                if side in r and base and str(K) in (base.get(side) or {}):
                    d[side] = r[side][5] - base[side][str(K)]
            out_rows.append([K * sc, r.get("c"), r.get("p"), d.get("c"), d.get("p")])
        out_exp.append({"e": e, "kind": kind(ex, exps), "dte": (ex - today).days, "rows": out_rows,
                        "oi_base": base.get("d") if base else None})
    if not out_exp:
        raise ValueError("no chains")
    return {"name": name, "sym": ysym, "scale": sc, "spot": S * sc, "level": level, "fut": fut, "fut_px": fpx,
            "mult": 100, "expiries": out_exp}, snap


def sh(*a, cwd=None, check=True):
    from gitretry import run as _run   # retries transient network errors on git push / fetch only
    return _run(a, cwd=cwd, check=check)


def publish(body):
    for k, v in (("user.name", "desk-ixchain-bot"), ("user.email", "41898282+github-actions[bot]@users.noreply.github.com")):
        sh("git", "config", k, v, cwd=ROOT)
    sh("rm", "-rf", WT, check=False); sh("git", "worktree", "prune", cwd=ROOT, check=False)
    exists = sh("git", "ls-remote", "--exit-code", "--heads", "origin", "ixchain", cwd=ROOT, check=False).returncode == 0
    if exists:
        sh("git", "fetch", "-q", "--depth", "1", "origin", "ixchain:refs/remotes/origin/ixchain", cwd=ROOT, check=False)
        sh("git", "worktree", "add", "-f", "-B", "ixchain", WT, "origin/ixchain", cwd=ROOT)
    else:
        sh("git", "worktree", "add", "--detach", WT, cwd=ROOT)
        sh("git", "checkout", "-q", "--orphan", "ixchain", cwd=WT); sh("git", "rm", "-rfq", ".", cwd=WT, check=False)
    with open(os.path.join(WT, "ixchain.json"), "w", encoding="utf-8") as f:
        json.dump(body, f, separators=(",", ":"))
    sh("git", "add", "ixchain.json", cwd=WT)
    sh("git", "commit", "-q", *([] if not exists else ["--amend"]), "-m", "ixchain: " + body["updated_at"], cwd=WT)
    sh("git", "push", "-q", "-f", "origin", "ixchain", cwd=WT)


def main():
    now = datetime.now(timezone.utc)
    today = now.astimezone(UDC.TOR).date()
    try:
        prev = json.loads(urllib.request.urlopen(PREV + "?t=" + str(int(time.time())), timeout=30).read())
    except Exception:
        prev = {}
    oi_store = prev.get("oi_store", {}) or {}
    out, errs = {}, {}
    for k in IDX:
        try:
            out[k], snap = build(k, oi_store.get(k, {}), today)
            st = oi_store.setdefault(k, {})
            for e, s in snap.items():   # cur = today's latest OI; base = the last snapshot of an earlier day
                P = st.get(e) or {}
                if P.get("cur") and P["cur"].get("d") != today.isoformat():
                    P["base"] = P["cur"]
                P["cur"] = {"d": today.isoformat(), **s}
                st[e] = P
            for e in list(st):
                if e < today.isoformat():
                    del st[e]
            ne = len(out[k]["expiries"]); nr = sum(len(x["rows"]) for x in out[k]["expiries"])
            print(f"{k}: spot {out[k]['spot']:.2f} · fut {out[k]['fut_px']} · {ne} expiries · {nr} strike rows")
        except Exception as e:
            errs[k] = f"{type(e).__name__}: {e}"[:200]
            print(f"! {k}: {errs[k]}")
    if not out:
        raise SystemExit("no index chain built")
    body = {"updated_at": now.isoformat(timespec="seconds"),
            "source": "Yahoo Finance option chains (Cboe-listed contracts), delayed ~15 min; Dow via DIA ETF options (strike × 100)",
            "fields": ["last", "bid", "ask", "chg", "vol", "oi", "iv_pct", "last_trade_epoch"], "band_pct": BAND * 100,
            "indices": out, "errors": errs, "oi_store": oi_store}
    if "--dry-run" in sys.argv:
        print(json.dumps(body)[:400]); return
    publish(body)
    print("published ixchain.json to the ixchain branch")


if __name__ == "__main__":
    main()

"""India Markets — NSE / BSE end-of-day files, once a day for personal use (owner approved, Dec 2 2026).

Files (each trading day, published by the exchanges after the close):
  NSE  content/fo/BhavCopy_NSE_FO_0_0_0_<YYYYMMDD>_F_0000.csv.zip   F&O bhavcopy  -> NIFTY 50 and BANK NIFTY option chains
  BSE  download/BhavCopy/Derivative/BhavCopy_BSE_FO_0_0_0_<YYYYMMDD>_F_0000.CSV -> SENSEX option chain
  NSE  content/nsccl/fao_participant_oi_<DDMMYYYY>.csv / _vol_            participant-wise OI and volume (Client, DII, FII, Pro)
  NSE  api/fiidiiTradeReact                                              FII/FPI and DII cash-market buy / sell / net (provisional)
  NSE  content/equities/bulk.csv, block.csv                              bulk and block deals of the day
  NSE  content/CM_52_wk_High_low_<DDMMYYYY>.csv + CM bhavcopy            52-week highs / lows and closes for every stock
Option chains are end of day: close and settlement prices, OI and its change (in contracts = exchange quantity ÷ lot size),
volume (contracts). No bid/ask in an end-of-day file. IV is computed from each option's closing price (Black-Scholes on the
underlying close, r = 6.5%, no dividends) and labelled so. Published to the `indiaeod` branch; history of the daily flows and
participant positions accumulates there. One run a day plus a morning retry; never more than a handful of requests.
"""
import csv, io, json, math, os, subprocess, sys, time, urllib.request, zipfile
from datetime import datetime, timedelta, timezone, date
from zoneinfo import ZoneInfo

import requests

IST = ZoneInfo("Asia/Kolkata")
H = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36",
     "Accept": "*/*", "Accept-Language": "en-US,en;q=0.9", "Referer": "https://www.nseindia.com/"}
NSA = "https://nsearchives.nseindia.com/content/"
PREV = "https://raw.githubusercontent.com/anirudhpdoshi/AGRITrade/indiaeod/india_eod.json"
WT = "/tmp/indiaeod-wt"
R_INR = 0.065
BAND = 0.10
CHAINS = {"NIFTY": ("NSE", "NIFTY", "NIFTY 50"), "BANKNIFTY": ("NSE", "BANKNIFTY", "BANK NIFTY"), "SENSEX": ("BSE", "SENSEX", "SENSEX")}
PART = ["Client", "DII", "FII", "Pro", "TOTAL"]


def ncdf(x):
    return 0.5 * math.erfc(-x / math.sqrt(2))


def bs(S, K, T, s, call, r=R_INR):
    if s <= 0 or T <= 0:
        return max(0.0, (S - K) if call else (K - S))
    d1 = (math.log(S / K) + (r + s * s / 2) * T) / (s * math.sqrt(T)); d2 = d1 - s * math.sqrt(T)
    return S * ncdf(d1) - K * math.exp(-r * T) * ncdf(d2) if call else K * math.exp(-r * T) * ncdf(-d2) - S * ncdf(-d1)


def implied(px, S, K, T, call):
    """IV from a closing price by bisection; None when the price is at/below intrinsic or the search does not converge"""
    if not (px > 0 and S > 0 and K > 0 and T > 0):
        return None
    intr = max(0.0, (S - K * math.exp(-R_INR * T)) if call else (K * math.exp(-R_INR * T) - S))
    if px <= intr + 1e-6:
        return None
    lo, hi = 0.005, 3.0
    if bs(S, K, T, hi, call) < px:
        return None
    for _ in range(60):
        mid = (lo + hi) / 2
        if bs(S, K, T, mid, call) > px: hi = mid
        else: lo = mid
    return round((lo + hi) / 2 * 100, 2)


def num(x):
    try:
        x = str(x).strip().replace(",", "")
        return float(x) if x not in ("", "-") else None
    except ValueError:
        return None


def get(s, url, **kw):
    r = s.get(url, headers=H, timeout=60, **kw); r.raise_for_status(); return r


def bhav_rows(raw):
    return list(csv.DictReader(io.StringIO(raw)))


def chain(rows, sym, day, prev_close_map=None):
    """index option chain in the US-chain format: expiries -> rows [K, call, put, dOI call, dOI put]; call/put =
    [close, bid, ask, change, volume, OI, IV %, None]; OI in contracts"""
    R = [r for r in rows if r.get("TckrSymb") == sym and r.get("FinInstrmTp") in ("IDO",) and r.get("OptnTp") in ("CE", "PE")]
    if not R:
        return None
    S = num(R[0].get("UndrlygPric"))
    by = {}
    for r in R:
        e = r.get("XpryDt") or r.get("FininstrmActlXpryDt"); K = num(r.get("StrkPric"))
        if not e or not K or not S or abs(K / S - 1) > BAND:
            continue
        by.setdefault(e, {}).setdefault(K, {})[r["OptnTp"]] = r
    exps = sorted(by)
    month_last = {}
    for e in exps:
        month_last[e[:7]] = max(month_last.get(e[:7], e), e)
    pick = exps[:5] + [e for e in exps[5:] if month_last[e[:7]] == e][:3]
    out = []
    t_close = datetime.combine(day, datetime.min.time()).replace(hour=15, minute=30, tzinfo=IST)
    for e in pick:
        ed = date.fromisoformat(e)
        T = max((datetime.combine(ed, datetime.min.time()).replace(hour=15, minute=30, tzinfo=IST) - t_close).total_seconds() / (365 * 86400), 0.5 / 365)
        rows_out = []
        for K in sorted(by[e]):
            leg, d = {}, {}
            for side, ot in (("c", "CE"), ("p", "PE")):
                r = by[e][K].get(ot)
                if not r:
                    continue
                lot = LOT.get(sym) or 1
                cl, pc = num(r.get("ClsPric")), num(r.get("PrvsClsgPric"))
                oi = (num(r.get("OpnIntrst")) or 0) / lot; doi = (num(r.get("ChngInOpnIntrst")) or 0) / lot
                vol = num(r.get("TtlTradgVol")) or 0
                traded = vol > 0
                iv = implied(cl, S, K, T, side == "c") if traded else None
                leg[side] = [cl, None, None, (cl - pc) if (cl is not None and pc) else None, vol, int(round(oi)), iv, None]
                d[side] = int(round(doi))
            rows_out.append([K, leg.get("c"), leg.get("p"), d.get("c"), d.get("p")])
        out.append({"e": e, "kind": "monthly" if month_last[e[:7]] == e else "weekly", "dte": (ed - day).days, "rows": rows_out, "oi_base": "previous session (exchange ChngInOpnIntrst)"})
    return S, out


LOT = {}


def lots(rows, sym):
    """lot size = exchange quantity per contract (the bhavcopy's NewBrdLotQty column)"""
    for r in rows:
        if r.get("TckrSymb") == sym:
            v = num(r.get("NewBrdLotQty"))
            if v and v > 0:
                return int(v)
            ex = r.get(None)
            if isinstance(ex, list) and len(ex) >= 2 and num(ex[1]):
                return int(num(ex[1]))
    return None


def pdate(x):
    x = (x or "").strip()
    for f in ("%d-%b-%Y", "%d-%m-%Y", "%d %b %Y", "%Y-%m-%d", "%d/%m/%Y", "%d-%b-%y"):
        try: return datetime.strptime(x.title() if "%b" in f else x, f).date()
        except ValueError: continue
    return None


def participant(raw):
    lines = [l for l in raw.splitlines() if l.strip()]
    hdr = [h.strip() for h in lines[1].split(",")]
    out = {}
    for l in lines[2:]:
        c = [x.strip() for x in l.split(",")]
        if c[0] in PART:
            out[c[0]] = {hdr[i]: num(c[i]) for i in range(1, min(len(hdr), len(c)))}
    return out


def deals(raw):
    rd = list(csv.DictReader(io.StringIO(raw)))
    out = []
    for r in rd:
        r = {k.strip(): (v or "").strip() for k, v in r.items() if k}
        q, p = num(r.get("Quantity Traded")), num(r.get("Trade Price / Wght. Avg. Price"))
        out.append({"d": r.get("Date"), "sym": r.get("Symbol"), "name": r.get("Security Name"), "client": r.get("Client Name"), "side": r.get("Buy/Sell"),
                    "qty": q, "px": p, "val_cr": round(q * p / 1e7, 2) if q and p else None})
    return out


def highs_lows(wk_raw, cm_rows, day):
    lines = wk_raw.splitlines()
    i = next(k for k, l in enumerate(lines) if l.startswith('"SYMBOL"'))
    W = {}
    for r in csv.DictReader(io.StringIO("\n".join(lines[i:]))):
        if r.get("SERIES") not in ("EQ", "BE"):
            continue
        W[r["SYMBOL"]] = r
    close = {}
    for r in cm_rows:
        if r.get("SctySrs") in ("EQ", "BE") and r.get("TckrSymb"):
            close[r["TckrSymb"]] = (num(r.get("ClsPric")), num(r.get("PrvsClsgPric")), r.get("FinInstrmNm"), num(r.get("TtlTrfVal")), num(r.get("HghPric")), num(r.get("LwPric")))
    samp = next(iter(W.values()), {}).get("52_Week_High_Date")
    hi, lo, near_hi, near_lo = [], [], [], []
    for s, r in W.items():
        c = close.get(s)
        if not c or not c[0]:
            continue
        h, l = num(r.get("Adjusted_52_Week_High")), num(r.get("Adjusted_52_Week_Low"))
        rec = {"sym": s, "name": c[2], "close": c[0], "chg_pct": round((c[0] / c[1] - 1) * 100, 2) if c[1] else None, "hi": h, "lo": l,
               "hi_d": r.get("52_Week_High_Date"), "lo_d": r.get("52_Week_Low_DT"), "val_cr": round((c[3] or 0) / 1e7, 2)}
        if (rec["val_cr"] or 0) < 1:      # at least ₹1 crore traded: drops illiquid counters
            continue
        # a new 52-week high/low today: the file's date is today, or today's own high/low reached the 52-week level the file
        # carries (published for the session, it can still hold the levels up to the previous day)
        if pdate(r.get("52_Week_High_Date")) == day or (h and c[4] and c[4] >= h): hi.append(dict(rec, day_hi=c[4]))
        elif pdate(r.get("52_Week_Low_DT")) == day or (l and c[5] and c[5] <= l): lo.append(dict(rec, day_lo=c[5]))
        elif h and c[0] >= h * 0.98: near_hi.append(dict(rec, gap_pct=round((c[0] / h - 1) * 100, 2)))
        elif l and c[0] <= l * 1.02: near_lo.append(dict(rec, gap_pct=round((c[0] / l - 1) * 100, 2)))
    key = lambda x: -(x["val_cr"] or 0)
    print(f"  52-week: {len(W)} symbols, date sample {[r.get('52_Week_High_Date') for r in list(W.values())[:3]]}, new highs {len(hi)}, new lows {len(lo)}")
    return {"new_high": sorted(hi, key=key)[:60], "new_low": sorted(lo, key=key)[:60], "near_high": sorted(near_hi, key=key)[:40], "near_low": sorted(near_lo, key=key)[:40],
            "counts": {"new_high": len(hi), "new_low": len(lo), "near_high": len(near_hi), "near_low": len(near_lo)}}


def last_days(today, n=6):
    d, out = today, []
    while len(out) < n:
        if d.weekday() < 5: out.append(d)
        d -= timedelta(days=1)
    return out


def sh(*a, cwd=None, check=True):
    return subprocess.run(a, cwd=cwd, check=check, capture_output=True, text=True)


def main():
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    now = datetime.now(timezone.utc); today = now.astimezone(IST).date()
    try: prev = json.loads(urllib.request.urlopen(PREV + "?t=" + str(int(time.time())), timeout=30).read())
    except Exception: prev = {}
    s = requests.Session(); errs = []
    body = {k: prev.get(k) for k in ("cash_hist", "part_hist") if prev.get(k)}
    body.setdefault("cash_hist", {}); body.setdefault("part_hist", {})
    # the latest trading day with an F&O bhavcopy (today after the close, else the previous one)
    fo = day = None
    for d in last_days(today):
        try:
            z = zipfile.ZipFile(io.BytesIO(get(s, NSA + f"fo/BhavCopy_NSE_FO_0_0_0_{d:%Y%m%d}_F_0000.csv.zip").content))
            fo = bhav_rows(z.read(z.namelist()[0]).decode("utf-8", "replace")); day = d; break
        except Exception:
            continue
    if not fo:
        sys.exit("no NSE F&O bhavcopy in the last week")
    body["day"] = day.isoformat()
    chains = {}
    for k, (ex, sym, nm) in CHAINS.items():
        try:
            if ex == "NSE":
                rows = fo
            else:
                rb = s.get(f"https://www.bseindia.com/download/BhavCopy/Derivative/BhavCopy_BSE_FO_0_0_0_{day:%Y%m%d}_F_0000.CSV",
                           headers={**H, "Referer": "https://www.bseindia.com/"}, timeout=60)
                rb.raise_for_status(); rows = bhav_rows(rb.text)
            LOT[sym] = lots(rows, sym) or 1
            res = chain(rows, sym, day)
            if not res:
                errs.append(f"{k}: no option rows"); continue
            S, exps = res
            chains[k] = {"name": nm, "sym": sym, "exchange": ex, "scale": 1, "spot": S, "level": S, "fut": None, "fut_px": None, "mult": 1, "lot": LOT[sym], "expiries": exps}
        except Exception as e:
            errs.append(f"{k}: {type(e).__name__}: {str(e)[:100]}")
    body["chains"] = chains
    # participant-wise OI / volume (today and the session before, for the change)
    try:
        body["part_oi"] = participant(get(s, NSA + f"nsccl/fao_participant_oi_{day:%d%m%Y}.csv").text)
        body["part_vol"] = participant(get(s, NSA + f"nsccl/fao_participant_vol_{day:%d%m%Y}.csv").text)
        body["part_hist"][day.isoformat()] = body["part_oi"]
        if len(body["part_hist"]) < 2:
            for d in last_days(day - timedelta(days=1), 5):
                try:
                    body["part_hist"][d.isoformat()] = participant(get(s, NSA + f"nsccl/fao_participant_oi_{d:%d%m%Y}.csv").text); break
                except Exception:
                    continue
    except Exception as e:
        errs.append(f"participant: {type(e).__name__}: {str(e)[:100]}")
    # FII / DII cash (NSE provisional, the day's figures)
    try:
        j = get(s, "https://www.nseindia.com/api/fiidiiTradeReact").json()
        for r in j:
            d = datetime.strptime(r["date"], "%d-%b-%Y").date().isoformat()
            body["cash_hist"].setdefault(d, {})["DII" if r["category"].startswith("DII") else "FII"] = {"buy": num(r["buyValue"]), "sell": num(r["sellValue"]), "net": num(r["netValue"])}
    except Exception as e:
        errs.append(f"fii/dii cash: {type(e).__name__}: {str(e)[:100]}")
    # bulk and block deals
    for k in ("bulk", "block"):
        try: body[k] = deals(get(s, NSA + f"equities/{k}.csv").text)
        except Exception as e: errs.append(f"{k}: {type(e).__name__}: {str(e)[:100]}")
    # 52-week highs / lows
    try:
        z = zipfile.ZipFile(io.BytesIO(get(s, NSA + f"cm/BhavCopy_NSE_CM_0_0_0_{day:%Y%m%d}_F_0000.csv.zip").content))
        cm = bhav_rows(z.read(z.namelist()[0]).decode("utf-8", "replace"))
        body["highs_lows"] = highs_lows(get(s, NSA + f"CM_52_wk_High_low_{day:%d%m%Y}.csv").text, cm, day)
    except Exception as e:
        errs.append(f"52-week: {type(e).__name__}: {str(e)[:100]}")
    body["cash_hist"] = dict(sorted(body["cash_hist"].items())[-400:]); body["part_hist"] = dict(sorted(body["part_hist"].items())[-400:])
    body.update(updated_at=now.isoformat(timespec="seconds"), errors=errs,
                source="NSE and BSE end-of-day files (bhavcopy, participant-wise OI/volume, bulk/block deals, 52-week high/low) and NSE's FII/DII provisional cash figures — downloaded once a day for personal use")
    print(f"india eod {day}: chains {list(chains)} · cash days {len(body['cash_hist'])} · part days {len(body['part_hist'])} · errors {errs}")
    if "--dry-run" in sys.argv:
        json.dump(body, open(os.path.join(root, "india_eod.dry.json"), "w"), indent=1); return
    for k, v in (("user.name", "desk-india-eod-bot"), ("user.email", "41898282+github-actions[bot]@users.noreply.github.com")):
        sh("git", "config", k, v, cwd=root)
    sh("rm", "-rf", WT, check=False); sh("git", "worktree", "prune", cwd=root, check=False)
    exists = sh("git", "ls-remote", "--exit-code", "--heads", "origin", "indiaeod", cwd=root, check=False).returncode == 0
    if exists:
        sh("git", "fetch", "-q", "--depth", "1", "origin", "indiaeod:refs/remotes/origin/indiaeod", cwd=root, check=False)
        sh("git", "worktree", "add", "-f", "-B", "indiaeod", WT, "origin/indiaeod", cwd=root)
    else:
        sh("git", "worktree", "add", "--detach", WT, cwd=root)
        sh("git", "checkout", "-q", "--orphan", "indiaeod", cwd=WT); sh("git", "rm", "-rfq", ".", cwd=WT, check=False)
    with open(os.path.join(WT, "india_eod.json"), "w", encoding="utf-8") as f:
        json.dump(body, f, separators=(",", ":"), ensure_ascii=False)
    sh("git", "add", "india_eod.json", cwd=WT)
    sh("git", "commit", "-q", *([] if not exists else ["--amend"]), "-m", "india eod: " + body["updated_at"], cwd=WT)
    sh("git", "push", "-q", "-f", "origin", "indiaeod", cwd=WT)


if __name__ == "__main__":
    main()

"""Market radar engine — India Markets and US Markets tabs (owner briefs, Dec 1 2026).

`python scripts/markets.py india` or `python scripts/markets.py us`. Fetches the index universe from Yahoo Finance (the
provider the desk already uses for World Markets; quotes are delayed and labelled so) and publishes <market>.json to its own
branch (`india`, `usx`). Runs every 15 min in the exchange session plus an end-of-day pass.

For each index: last, previous close, session open/high/low, change, intraday sparkline (5-min), 52-week high/low and
distance, week / month / YTD / 52-week / 5-year high-low, returns 1W 1M 3M 6M YTD 1Y 5Y, fresh-high/low flags tested
against the correct prior period (previous completed week / month / 20 sessions / 52 weeks, excluding today), the time
of each breakout (first 5-min bar beyond the level), failed breakouts, consecutive higher-high streaks and distance to the
next level. Nothing is estimated: an index whose daily history Yahoo does not return shows only what its intraday bars
support, and says so.

India, not in this phase (need NSE reports; NSE's website terms prohibit systematic automated collection without written
consent): FII/DII cash flows, F&O participant positions, bulk/block deals, stock-level breakouts and breadth.
"""
import argparse, json, os, subprocess, time
from datetime import datetime, timezone, timedelta, date
from zoneinfo import ZoneInfo

IST = ZoneInfo("Asia/Kolkata")
TZ = IST   # set by use()

def I(id_, name, group, sym, short=None):
    return {"id": id_, "name": name, "short": short or name, "group": group, "sym": sym}

INDIA = [
    # pulse
    I("nifty50", "NIFTY 50", "pulse", "^NSEI"), I("banknifty", "NIFTY BANK", "pulse", "^NSEBANK", "BANKNIFTY"),
    I("sensex", "BSE SENSEX", "pulse", "^BSESN", "SENSEX"), I("indiavix", "INDIA VIX", "pulse", "^INDIAVIX"),
    # broad market
    I("next50", "NIFTY NEXT 50", "broad", "^NSMIDCP"), I("nifty100", "NIFTY 100", "broad", "^CNX100"),
    I("nifty200", "NIFTY 200", "broad", "^CNX200"), I("nifty500", "NIFTY 500", "broad", "^CRSLDX"),
    I("mid50", "NIFTY MIDCAP 50", "broad", "^NSEMDCP50"), I("mid100", "NIFTY MIDCAP 100", "broad", "NIFTY_MIDCAP_100.NS"),
    I("mid150", "NIFTY MIDCAP 150", "broad", "NIFTYMIDCAP150.NS"), I("small50", "NIFTY SMALLCAP 50", "broad", "NIFTYSMLCAP50.NS"),
    I("small100", "NIFTY SMALLCAP 100", "broad", "^CNXSC"), I("small250", "NIFTY SMALLCAP 250", "broad", "NIFTYSMLCAP250.NS"),
    I("micro250", "NIFTY MICROCAP 250", "broad", "NIFTY_MICROCAP250.NS"),
    # banking & financial
    I("finnifty", "NIFTY FINANCIAL SERVICES", "bank", "NIFTY_FIN_SERVICE.NS", "FIN SERVICES"),
    I("pvtbank", "NIFTY PRIVATE BANK", "bank", "NIFTY_PVT_BANK.NS", "PRIVATE BANK"), I("psubank", "NIFTY PSU BANK", "bank", "^CNXPSUBANK", "PSU BANK"),
    # sectoral
    I("it", "NIFTY IT", "sector", "^CNXIT"), I("auto", "NIFTY AUTO", "sector", "^CNXAUTO"), I("fmcg", "NIFTY FMCG", "sector", "^CNXFMCG"),
    I("pharma", "NIFTY PHARMA", "sector", "^CNXPHARMA"), I("metal", "NIFTY METAL", "sector", "^CNXMETAL"), I("realty", "NIFTY REALTY", "sector", "^CNXREALTY"),
    I("energy", "NIFTY ENERGY", "sector", "^CNXENERGY"), I("media", "NIFTY MEDIA", "sector", "^CNXMEDIA"), I("health", "NIFTY HEALTHCARE", "sector", "NIFTY_HEALTHCARE.NS"),
    I("durables", "NIFTY CONSUMER DURABLES", "sector", "NIFTY_CONSR_DURBL.NS", "CONSUMER DURABLES"), I("oilgas", "NIFTY OIL & GAS", "sector", "NIFTY_OIL_AND_GAS.NS"),
    I("infra", "NIFTY INFRASTRUCTURE", "sector", "^CNXINFRA"), I("cmdt", "NIFTY COMMODITIES", "sector", "^CNXCMDT"),
    # thematic & strategy
    I("consum", "NIFTY INDIA CONSUMPTION", "theme", "^CNXCONSUM", "CONSUMPTION"), I("pse", "NIFTY PSE", "theme", "^CNXPSE"),
    I("cpse", "NIFTY CPSE", "theme", "NIFTY_CPSE.NS"), I("mnc", "NIFTY MNC", "theme", "^CNXMNC"), I("service", "NIFTY SERVICES SECTOR", "theme", "^CNXSERVICE", "SERVICES"),
]
US = [
    # pulse
    I("spx", "S&P 500", "pulse", "^GSPC"), I("ndx", "NASDAQ 100", "pulse", "^NDX"), I("dji", "DOW JONES INDUSTRIAL AVERAGE", "pulse", "^DJI", "DOW JONES"),
    I("vix", "CBOE VIX", "pulse", "^VIX", "VIX"),
    # broad market
    I("ixic", "NASDAQ COMPOSITE", "broad", "^IXIC"), I("rut", "RUSSELL 2000", "broad", "^RUT"), I("sp400", "S&P MIDCAP 400", "broad", "^SP400"),
    I("sp600", "S&P SMALLCAP 600", "broad", "^SP600"), I("oex", "S&P 100", "broad", "^OEX"), I("spxew", "S&P 500 EQUAL WEIGHT", "broad", "^SPXEW", "S&P 500 EQUAL WT"),
    I("nya", "NYSE COMPOSITE", "broad", "^NYA"), I("rua", "RUSSELL 3000", "broad", "^RUA"), I("rui", "RUSSELL 1000", "broad", "^RUI"),
    # S&P 500 sectors — Select Sector SPDR ETFs (the S&P sector indices on Yahoo carry no daily history and Energy is missing)
    I("xlk", "TECHNOLOGY · XLK", "sector", "XLK", "TECHNOLOGY"), I("xlf", "FINANCIALS · XLF", "sector", "XLF", "FINANCIALS"),
    I("xlv", "HEALTH CARE · XLV", "sector", "XLV", "HEALTH CARE"), I("xly", "CONSUMER DISCRETIONARY · XLY", "sector", "XLY", "CONS. DISCRETIONARY"),
    I("xlp", "CONSUMER STAPLES · XLP", "sector", "XLP", "CONS. STAPLES"), I("xli", "INDUSTRIALS · XLI", "sector", "XLI", "INDUSTRIALS"),
    I("xle", "ENERGY · XLE", "sector", "XLE", "ENERGY"), I("xlb", "MATERIALS · XLB", "sector", "XLB", "MATERIALS"),
    I("xlu", "UTILITIES · XLU", "sector", "XLU", "UTILITIES"), I("xlre", "REAL ESTATE · XLRE", "sector", "XLRE", "REAL ESTATE"),
    I("xlc", "COMMUNICATION SERVICES · XLC", "sector", "XLC", "COMM. SERVICES"),
    # thematic & strategy
    I("sox", "PHLX SEMICONDUCTOR", "theme", "^SOX", "SEMICONDUCTORS"), I("nbi", "NASDAQ BIOTECHNOLOGY", "theme", "^NBI", "BIOTECH"),
    I("bkx", "KBW BANK", "theme", "^BKX", "KBW BANKS"), I("djt", "DOW JONES TRANSPORTATION", "theme", "^DJT", "DOW TRANSPORTS"),
    I("dju", "DOW JONES UTILITIES", "theme", "^DJU", "DOW UTILITIES"), I("xau", "PHLX GOLD/SILVER", "theme", "^XAU", "GOLD & SILVER MINERS"),
    I("nyfang", "NYSE FANG+", "theme", "^NYFANG", "FANG+"),
]
MARKETS = {
    "india": {"universe": INDIA, "tz": IST, "session": (9 * 60 + 15, 15 * 60 + 30), "pre": 9 * 60, "venue": "NSE", "branch": "india", "file": "india.json",
              "groups": [["pulse", "India market pulse"], ["broad", "Broad market"], ["bank", "Banking & financial"], ["sector", "Sectoral"], ["theme", "Thematic & strategy"]],
              "hours": "09:15–15:30 IST, Mon–Fri", "provider": "Yahoo Finance via yfinance — NSE / BSE index values, delayed; not an NSE licensed feed",
              # NSE trading holidays (weekdays) from NSE's circular "Trading holidays for the calendar year 2026"; 2027 list not yet issued
              "holidays": {"2026-12-25": "Christmas"}, "early": {},
              "holiday_source": "NSE circular: Trading holidays for the calendar year 2026 (2027 list not yet issued)"},
    "us": {"universe": US, "tz": ZoneInfo("America/New_York"), "session": (9 * 60 + 30, 16 * 60), "pre": 4 * 60, "venue": "NYSE", "branch": "usx", "file": "usx.json",
           "groups": [["pulse", "US market pulse"], ["broad", "Broad market"], ["sector", "S&P 500 sectors (Select Sector SPDR ETFs)"], ["theme", "Thematic & strategy"]],
           "hours": "09:30–16:00 ET, Mon–Fri", "provider": "Yahoo Finance via yfinance — US index values (S&P, Dow Jones, Nasdaq, Russell, Cboe, PHLX, KBW, NYSE) and Select Sector SPDR ETFs for the sectors, delayed",
           "holidays": {"2026-11-26": "Thanksgiving", "2026-12-25": "Christmas Day", "2027-01-01": "New Year's Day", "2027-01-18": "Martin Luther King Jr. Day",
                        "2027-02-15": "Presidents' Day", "2027-03-26": "Good Friday", "2027-05-31": "Memorial Day", "2027-06-18": "Juneteenth (observed)",
                        "2027-07-05": "Independence Day (observed)", "2027-09-06": "Labor Day", "2027-11-25": "Thanksgiving", "2027-12-24": "Christmas Day (observed)"},
           "early": {"2026-11-27": 13 * 60, "2026-12-24": 13 * 60, "2027-11-26": 13 * 60},
           "holiday_source": "NYSE Group 2026–2028 holiday and early-closings calendar"},
}
CFG = MARKETS["india"]; UNIVERSE = INDIA; GROUPS = CFG["groups"]; HOLIDAYS = CFG["holidays"]; SESSION = CFG["session"]


def use(name):
    global CFG, UNIVERSE, GROUPS, HOLIDAYS, SESSION, TZ
    CFG = MARKETS[name]; UNIVERSE = CFG["universe"]; GROUPS = CFG["groups"]; HOLIDAYS = CFG["holidays"]; SESSION = CFG["session"]; TZ = CFG["tz"]
    return CFG


def pct(a, b):
    return None if a is None or b in (None, 0) else (a / b - 1) * 100


def session_state(now):
    loc = now.astimezone(TZ); d = loc.date().isoformat(); m = loc.hour * 60 + loc.minute
    if loc.weekday() >= 5: return "closed", "Weekend"
    if d in HOLIDAYS: return "holiday", CFG["venue"] + " holiday · " + HOLIDAYS[d]
    end = CFG["early"].get(d, SESSION[1])
    if m < CFG["pre"]: return "closed", "Before pre-open" if CFG["venue"] == "NSE" else "Before pre-market"
    if m < SESSION[0]: return "pre", "Pre-open session" if CFG["venue"] == "NSE" else "Pre-market"
    if m < end: return "open", "Open" + (" · early close" if d in CFG["early"] else "")
    return "closed", "Closed"


def hilo(rows, start=None, end=None):
    """rows: list of (date, high, low); inclusive start, exclusive end."""
    s = [(h, l) for d, h, l in rows if (start is None or d >= start) and (end is None or d < end) and h is not None and l is not None]
    return (max(h for h, _ in s), min(l for _, l in s)) if s else (None, None)


def build(u, d, it, now, meta=None, closed=False):
    """d: daily DataFrame (may be None/empty); it: 5-min intraday DataFrame (may be None/empty).
    meta: Yahoo quote {last, prev} (official close / previous close) — used where the daily series cannot give them.
    closed: the session is over, so the official close replaces the last 5-min bar (index closes are computed by the
    exchange at the end of the session and can differ from the 15:25 bar)."""
    rec = {k: u[k] for k in ("id", "name", "short", "group", "sym")}
    daily = []
    if d is not None and len(d):
        for ts, r in d.iterrows():
            c = r.get("Close")
            if c is None or c != c: continue
            daily.append((ts.date(), float(r["Open"]) if r["Open"] == r["Open"] else None, float(r["High"]) if r["High"] == r["High"] else None,
                          float(r["Low"]) if r["Low"] == r["Low"] else None, float(c)))
    bars = []
    if it is not None and len(it):
        for ts, r in it.iterrows():
            c = r.get("Close")
            if c is None or c != c: continue
            bars.append((ts.to_pydatetime().astimezone(TZ), float(r["Open"]), float(r["High"]), float(r["Low"]), float(c)))
    if not bars and not daily:
        raise RuntimeError("no bars")
    if bars:
        last_ts, last = bars[-1][0], bars[-1][4]; sess = last_ts.date()
    else:
        sess = daily[-1][0]; last = daily[-1][4]; last_ts = datetime.combine(sess, datetime.min.time(), TZ).replace(hour=SESSION[1] // 60, minute=SESSION[1] % 60)
    seg = [b for b in bars if b[0].date() == sess]
    prior = [x for x in daily if x[0] < sess]
    prev_close = prior[-1][4] if prior else None
    src = {"last": "5-min bar", "prev": "daily close"}
    if prev_close is None and meta and meta.get("prev") and meta.get("sess") == sess.isoformat():   # daily history missing: Yahoo's quoted previous (official) close
        prev_close = meta["prev"]; src["prev"] = "quote previous close"
    if prev_close is None:   # last resort: last 5-min bar of the previous session
        pb = [b for b in bars if b[0].date() < sess]
        prev_close = pb[-1][4] if pb else None; src["prev"] = "previous session's last 5-min bar"
    today = [x for x in daily if x[0] == sess]
    if closed and sess <= now.astimezone(TZ).date():
        if today and today[0][4] is not None:
            last = today[0][4]; src["last"] = "official daily close"
        elif meta and meta.get("last") and meta.get("sess") == sess.isoformat():
            last = meta["last"]; src["last"] = "quote close"
    if seg:
        o, h, l = seg[0][1], max(b[2] for b in seg), min(b[3] for b in seg)
    elif today:
        o, h, l = today[0][1], today[0][2], today[0][3]
    else:
        o = h = l = None
    if h is not None: h = max(h, last)
    if l is not None: l = min(l, last)
    rec["basis"] = src
    rec.update(last=last, prev_close=prev_close, open=o, high=h, low=l, chg=(last - prev_close) if prev_close is not None else None,
               pct=pct(last, prev_close), ts=last_ts.isoformat(), session_date=sess.isoformat())
    # intraday sparkline (today's session, at most ~76 points)
    if seg:
        step = max(1, len(seg) // 76)
        sp = [round(b[4], 2) for b in seg[::step]]
        if sp[-1] != round(seg[-1][4], 2): sp.append(round(seg[-1][4], 2))
        rec["spark"] = sp; rec["spark_t"] = [seg[0][0].strftime("%H:%M"), seg[-1][0].strftime("%H:%M")]
        # real bars of the last 3 hours for the replay mode (owner, Dec 2 2026): [[epoch seconds, close], ...]
        cut = seg[-1][0] - timedelta(hours=3)
        rec["bars"] = [[int(b[0].timestamp()), round(b[4], 2)] for b in seg if b[0] >= cut]
    rec["history"] = bool(len(prior) >= 30)
    if rec["history"]:
        rows = [(x[0], x[2], x[3]) for x in prior]
        wk0 = sess - timedelta(days=sess.weekday()); pwk0 = wk0 - timedelta(days=7)
        mo0 = sess.replace(day=1); pmo0 = (mo0 - timedelta(days=1)).replace(day=1); y0 = sess.replace(month=1, day=1)
        y1 = sess - timedelta(days=365); y5 = sess - timedelta(days=365 * 5 + 1)
        tH, tL = h, l
        def with_today(hl):
            a, b = hl
            if tH is not None: a = tH if a is None else max(a, tH)
            if tL is not None: b = tL if b is None else min(b, tL)
            return a, b
        lv = {}
        lv["day"] = [h, l]
        lv["week"] = list(with_today(hilo(rows, wk0)))
        lv["prev_week"] = list(hilo(rows, pwk0, wk0))
        lv["month"] = list(with_today(hilo(rows, mo0)))
        lv["prev_month"] = list(hilo(rows, pmo0, mo0))
        lv["ytd"] = list(with_today(hilo(rows, y0)))
        lv["w52"] = list(with_today(hilo(rows, y1)))
        span = (sess - prior[0][0]).days
        lv["max"] = list(with_today(hilo(rows, y5)))
        rec["levels"] = lv; rec["history_from"] = prior[0][0].isoformat(); rec["history_years"] = round(span / 365.25, 1)
        p52H, p52L = hilo(rows, y1)
        rec["w52"] = {"high": lv["w52"][0], "low": lv["w52"][1],
                      "pct_from_high": pct(last, lv["w52"][0]), "pct_from_low": pct(last, lv["w52"][1])}
        # fresh highs / lows — today's range against the correct completed prior period (today excluded from the reference)
        f = {}
        if tH is not None:
            pw = hilo(rows, pwk0, wk0)[0]; pm = hilo(rows, pmo0, mo0)[0]; ph20 = max([x[1] for x in rows[-20:] if x[1] is not None], default=None)
            f["above_prev_week_high"] = pw is not None and tH > pw
            f["above_prev_month_high"] = pm is not None and tH > pm
            f["new_20d_high"] = ph20 is not None and tH > ph20
            f["new_52w_high"] = p52H is not None and tH > p52H
        if tL is not None:
            pwl = hilo(rows, pwk0, wk0)[1]; pml = hilo(rows, pmo0, mo0)[1]; pl20 = min([x[2] for x in rows[-20:] if x[2] is not None], default=None)
            f["below_prev_week_low"] = pwl is not None and tL < pwl
            f["below_prev_month_low"] = pml is not None and tL < pml
            f["new_20d_low"] = pl20 is not None and tL < pl20
            f["new_52w_low"] = p52L is not None and tL < p52L
        rec["flags"] = f
        # breakout detail (India / US breakout tabs): levels, first 5-min bar beyond each level, failed breaks, streak, distance
        d20 = [max([x[1] for x in rows[-20:] if x[1] is not None], default=None), min([x[2] for x in rows[-20:] if x[2] is not None], default=None)]
        lv["d20"] = d20; lv["w52_prior"] = [p52H, p52L]
        REF = {"prev_week_high": (lv["prev_week"][0], 1), "prev_month_high": (lv["prev_month"][0], 1), "d20_high": (d20[0], 1), "w52_high": (p52H, 1),
               "prev_week_low": (lv["prev_week"][1], -1), "prev_month_low": (lv["prev_month"][1], -1), "d20_low": (d20[1], -1), "w52_low": (p52L, -1)}
        bk = {}
        cur0 = {"prev_week": wk0, "prev_month": mo0}   # the period being compared: earlier sessions of this week / month
        for k, (lvl, sgn) in REF.items():
            if lvl is None: continue
            since = None
            p0 = cur0.get(k.rsplit("_", 1)[0])
            if p0 is not None:   # already broken on an earlier session of the current week / month
                for x in prior:
                    if x[0] >= p0 and ((sgn > 0 and x[2] is not None and x[2] > lvl) or (sgn < 0 and x[3] is not None and x[3] < lvl)): since = x[0]; break
            hit = None
            for b in seg:
                if (sgn > 0 and b[2] > lvl) or (sgn < 0 and b[3] < lvl): hit = b[0]; break
            if hit is None and not seg and ((sgn > 0 and tH is not None and tH > lvl) or (sgn < 0 and tL is not None and tL < lvl)): hit = "day"
            beyond = (last > lvl) if sgn > 0 else (last < lvl)
            if since is not None and not hit and ((sgn > 0 and tH is not None and tH > lvl) or (sgn < 0 and tL is not None and tL < lvl)): hit = "earlier"
            if since is not None and hit: hit = "earlier"
            bk[k] = {"level": lvl, "dist_pct": pct(last, lvl), "hit": bool(hit) or since is not None, "at": (hit.isoformat() if hasattr(hit, "isoformat") else None),
                     "since": since.isoformat() if since else None,
                     "holding": (bool(hit) or since is not None) and beyond, "failed": (bool(hit) or since is not None) and not beyond}
        rec["breaks"] = bk
        # consecutive sessions with a higher high (lower low) than the session before, counting today
        H_ = [x[1] for x in prior if x[1] is not None] + ([tH] if tH is not None else [])
        L_ = [x[2] for x in prior if x[2] is not None] + ([tL] if tL is not None else [])
        def streak(v, up):
            n = 0
            for i in range(len(v) - 1, 0, -1):
                if (v[i] > v[i - 1]) if up else (v[i] < v[i - 1]): n += 1
                else: break
            return n
        rec["streak"] = {"higher_highs": streak(H_, True), "lower_lows": streak(L_, False)}
        # moving averages and timestamped signals (owner, Dec 2 2026: same signals as the US Breakouts scanner)
        cl = [x[4] for x in prior]
        def sma_at(n, upto=None):
            v = cl if upto is None else cl[:upto]
            return sum(v[-n:]) / n if len(v) >= n else None
        def ema_at(n, upto=None):
            v = cl if upto is None else cl[:upto]
            if len(v) < n * 2: return None
            e = sum(v[:n]) / n; k = 2 / (n + 1)
            for c_ in v[n:]: e = c_ * k + e * (1 - k)
            return e
        MA = {}
        for n in (20, 50, 100, 200): MA["sma" + str(n)] = sma_at(n)
        for n in (9, 21, 50, 200): MA["ema" + str(n)] = ema_at(n)
        rec["ma"] = {k: {"v": round(v, 2), "dist": pct(last, v)} for k, v in MA.items() if v is not None}
        sig = []; pc = prior[-1][4]
        done_ = closed and sess <= now.astimezone(TZ).date()
        def nm(k): return ("%s-day %s" % (k[3:], "MA" if k.startswith("sma") else "EMA"))
        for k, v in MA.items():
            if v is None or k == "ema9": continue
            up = pc < v <= last; dn = pc > v >= last
            if not (up or dn): continue
            t = None
            for b in seg:
                if (up and b[4] > v) or (dn and b[4] < v): t = b[0]; break
            kind = "close" if done_ else "ma"
            txt = ("Closed " if done_ else "Crossed ") + ("above" if up else "below") + " its " + nm(k) + " (" + format(v, ",.2f") + ")"
            sig.append({"t": (t or last_ts).isoformat(), "kind": kind, "dir": 1 if up else -1, "txt": txt, "px": last})
        # moving-average crossovers on the latest completed session
        for a_, b_ in ((20, 50), (50, 200), (100, 200)):
            fa1, fb1, fa0, fb0 = sma_at(a_), sma_at(b_), sma_at(a_, -1), sma_at(b_, -1)
            if None in (fa1, fb1, fa0, fb0): continue
            if (fa0 - fb0) * (fa1 - fb1) < 0:
                gold = fa1 > fb1; lab = (" — golden cross" if gold else " — death cross") if (a_, b_) == (50, 200) else ""
                sig.append({"t": datetime.combine(prior[-1][0], datetime.min.time(), TZ).replace(hour=SESSION[1] // 60, minute=SESSION[1] % 60).isoformat(),
                            "kind": "cross", "dir": 1 if gold else -1, "txt": "%d-day MA crossed %s the %d-day MA%s" % (a_, "above" if gold else "below", b_, lab), "px": prior[-1][4]})
        # new intraday highs / lows after the first 15 minutes (the opening bars only set the range)
        if len(seg) > 3:
            rh, rl = max(b[2] for b in seg[:3]), min(b[3] for b in seg[:3]); hs, ls_ = [], []
            for b in seg[3:]:
                if b[2] > rh: rh = b[2]; hs.append({"t": b[0].isoformat(), "kind": "day", "dir": 1, "txt": "New day high " + format(b[2], ",.2f"), "px": b[4]})
                if b[3] < rl: rl = b[3]; ls_.append({"t": b[0].isoformat(), "kind": "day", "dir": -1, "txt": "New day low " + format(b[3], ",.2f"), "px": b[4]})
            sig += hs[-3:] + ls_[-3:]
        for k_, lab in (("w52_high", "Touched a 52-week high"), ("w52_low", "Touched a 52-week low")):
            b = bk.get(k_)
            if b and b.get("at"): sig.append({"t": b["at"], "kind": "w52", "dir": 1 if k_.endswith("high") else -1, "txt": lab + " (" + format(b["level"], ",.2f") + ")", "px": last})
        rec["signals"] = sorted(sig, key=lambda x: x["t"], reverse=True)
        # returns against the close on or before each anchor date
        closes = [(x[0], x[4]) for x in prior]
        def close_on(dt):
            c = None
            for a, b in closes:
                if a <= dt: c = b
                else: break
            return c
        anchors = {"1W": sess - timedelta(days=7), "1M": sess - timedelta(days=30), "3M": sess - timedelta(days=91), "6M": sess - timedelta(days=182),
                   "YTD": y0 - timedelta(days=1), "1Y": sess - timedelta(days=365), "5Y": sess - timedelta(days=365 * 5)}
        rec["returns"] = {k: (pct(last, close_on(v)) if prior[0][0] <= v else None) for k, v in anchors.items()}
        # chart history: daily closes for the last year, weekly (Friday) closes before that
        cut = sess - timedelta(days=366); ser = []
        lastwk = None
        for a, _, _, _, c in daily:
            if a >= sess: continue
            if a >= cut: ser.append([a.isoformat(), round(c, 2)])
            else:
                wk = a.isocalendar()[:2]
                if wk != lastwk: ser.append([a.isoformat(), round(c, 2)]); lastwk = wk
                else: ser[-1] = [a.isoformat(), round(c, 2)]
        ser.append([sess.isoformat(), round(last, 2)])
        # compact: first date, day gaps, closes (the page rebuilds the dates)
        ds = [date.fromisoformat(x[0]) for x in ser]
        rec["series"] = {"t0": ser[0][0], "dd": [(ds[i] - ds[i - 1]).days for i in range(1, len(ds))], "c": [x[1] for x in ser]}
    return rec


def fetch(now, closed=False):
    import yfinance as yf
    syms = [u["sym"] for u in UNIVERSE]
    daily = yf.download(syms, period="6y", interval="1d", group_by="ticker", auto_adjust=False, progress=False, threads=True)
    intra = yf.download(syms, period="5d", interval="5m", group_by="ticker", auto_adjust=False, progress=False, threads=True, prepost=False)
    lv0 = lambda df: set(df.columns.get_level_values(0)) if df is not None and len(df.columns) else set()
    dk, ik = lv0(daily), lv0(intra)
    recs, failed = [], []
    for u in UNIVERSE:
        try:
            d = daily[u["sym"]].dropna(subset=["Close"]) if u["sym"] in dk else None
            if d is None or len(d) < 30:   # batch download can drop a symbol (e.g. a cache lock): one serial retry
                try:
                    x = yf.Ticker(u["sym"]).history(period="6y", interval="1d", auto_adjust=False)
                    if x is not None and len(x) >= 30: d = x.dropna(subset=["Close"]); d.index = d.index.tz_localize(None) if d.index.tz is not None else d.index
                except Exception:
                    pass
            it = intra[u["sym"]].dropna(subset=["Close"]) if u["sym"] in ik else None
            meta = None
            if d is None or len(d) < 30 or closed:   # official close / previous close from Yahoo's chart quote (range 1d)
                try:
                    t = yf.Ticker(u["sym"]); t.history(period="1d", interval="5m"); md = t.history_metadata or {}
                    lp, pc, mt = md.get("regularMarketPrice"), md.get("chartPreviousClose") or md.get("previousClose"), md.get("regularMarketTime")
                    if mt is None: sd = None
                    elif isinstance(mt, (int, float)): sd = datetime.fromtimestamp(int(mt), timezone.utc).astimezone(TZ).date().isoformat()
                    else:   # yfinance may already convert it to a timestamp
                        import pandas as pd
                        tt = pd.Timestamp(mt); tt = tt.tz_localize("UTC") if tt.tzinfo is None else tt
                        sd = tt.tz_convert(TZ).date().isoformat()
                    meta = {"last": float(lp) if lp else None, "prev": float(pc) if pc else None, "sess": sd}
                    print(f"  quote {u['sym']}: last {meta['last']} prev {meta['prev']} session {sd}")
                except Exception as e:
                    print(f"  quote {u['sym']} failed: {type(e).__name__}: {str(e)[:80]}")
                    meta = None
            recs.append(build(u, d, it, now, meta, closed))
        except Exception as e:
            failed.append({"id": u["id"], "sym": u["sym"], "error": f"{type(e).__name__}: {str(e)[:120]}"})
    return recs, failed


def quality(rec, state, now):
    age = (now - datetime.fromisoformat(rec["ts"])).total_seconds() / 60
    rec["delay_min"] = round(age, 1)
    today = now.astimezone(TZ).date().isoformat()
    if state == "open":
        if rec["session_date"] < today: rec["quality"] = "STALE"
        else: rec["quality"] = "DELAYED" if age <= 30 else "STALE"
    else:
        rec["quality"] = "EOD"   # outside the session the value is the last session's close
    return rec


def sh(*a, cwd=None, check=True):
    from gitretry import run as _run   # retries transient network errors on git push / fetch only
    return _run(a, cwd=cwd, check=check)


def publish(root, body):
    br, fn, WT = CFG["branch"], CFG["file"], "/tmp/" + CFG["branch"] + "-worktree"
    for k, v in (("user.name", "desk-markets-bot"), ("user.email", "41898282+github-actions[bot]@users.noreply.github.com")):
        sh("git", "config", k, v, cwd=root)
    sh("rm", "-rf", WT, check=False); sh("git", "worktree", "prune", cwd=root, check=False)
    exists = sh("git", "ls-remote", "--exit-code", "--heads", "origin", br, cwd=root, check=False).returncode == 0
    if exists:
        sh("git", "fetch", "-q", "--depth", "1", "origin", br + ":refs/remotes/origin/" + br, cwd=root, check=False)
        sh("git", "worktree", "add", "-f", "-B", br, WT, "origin/" + br, cwd=root)
    else:
        sh("git", "worktree", "add", "--detach", WT, cwd=root)
        sh("git", "checkout", "-q", "--orphan", br, cwd=WT); sh("git", "rm", "-rfq", ".", cwd=WT, check=False)
    with open(os.path.join(WT, fn), "w", encoding="utf-8") as f:
        json.dump(body, f, separators=(",", ":"))
    sh("git", "add", fn, cwd=WT)
    sh("git", "commit", "-q", *([] if not exists else ["--amend"]), "-m", br + ": " + body["updated_at"], cwd=WT)
    sh("git", "push", "-q", "-f", "origin", br, cwd=WT)


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("market", choices=sorted(MARKETS)); ap.add_argument("--dry-run", action="store_true"); a = ap.parse_args()
    use(a.market)
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    t0 = time.time(); now = datetime.now(timezone.utc)
    state, label = session_state(now)
    recs, failed = fetch(now, closed=state != "open")
    for r in recs: quality(r, state, now)
    body = {"market": a.market, "updated_at": now.isoformat(), "run_seconds": round(time.time() - t0, 1), "provider": CFG["provider"],
            "session": {"state": state, "label": label, "tz": str(TZ), "hours": CFG["hours"], "holidays": HOLIDAYS, "early": CFG["early"], "holiday_source": CFG["holiday_source"]},
            "groups": GROUPS, "indices": recs,
            "health": {"ok": len(recs), "expected": len(UNIVERSE), "failed": failed}}
    print(f"{a.market}: {len(recs)}/{len(UNIVERSE)} indices, {len(failed)} failed, {body['run_seconds']}s")
    print(f"::notice title={a.market}::{len(recs)}/{len(UNIVERSE)} indices ok" + ("; failed: " + ", ".join(f["sym"] for f in failed) if failed else ""))
    if a.dry_run:
        json.dump(body, open(os.path.join(root, a.market + ".dry.json"), "w"), indent=1, default=str); return
    for attempt in range(3):
        try:
            publish(root, body); break
        except Exception as e:
            print(f"publish attempt {attempt + 1} failed: {type(e).__name__}"); time.sleep(5 * (attempt + 1))
    else:
        print(f"::warning title={a.market}::publish failed 3 times; the next run publishes again")


if __name__ == "__main__":
    main()

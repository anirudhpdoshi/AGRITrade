#!/usr/bin/env python3
"""US Earnings (prototype) -> earnings.json on the orphan branch `earnings`, read by earnings-ui.js.

Provider: Financial Modeling Prep, stable API. The key lives only in the GitHub secret `FMP`; the browser never sees it and
never calls FMP — the page reads the published JSON.

FMP calls are metered, so every call has to earn its place:
  search-name  once per company *name* in the watchlist, ever (the ticker is cached in earnings.json)
  profile      once per symbol, then again only when the cached copy is older than PROFILE_MAX_DAYS (reference data)
  quote        once per symbol per run, and only when there can be a new price:
                 market open   -> previous quote older than QUOTE_MIN_MIN minutes
                 market closed -> previous quote taken before the last regular-session close (so it lacks the close)
               a run on a weekend or overnight after the closing quote is stored makes no quote calls at all
Hard stops: a daily budget (FMP_DAILY_BUDGET, default 200 of the free tier's 250) tracked in a ledger inside earnings.json,
a per-run cap (FMP_RUN_CAP, default 40), and the run ends at the first 401/403/429 so a bad key or a hit limit never
burns more calls. A failed symbol keeps its last good data, flagged.

The workflow is manual-only (workflow_dispatch) while this section is a prototype — nothing calls FMP unless you press Run.
Usage: python scripts/us_earnings.py [--force] [--force-profile] [--add "Archer Daniels, Bunge"] [--dry-run]
       --dry-run plans the calls and prints them without calling FMP or publishing.
"""
import argparse, json, os, subprocess, sys, time, urllib.error, urllib.parse, urllib.request
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WATCHLIST = os.path.join(ROOT, "scripts", "data", "earnings_watchlist.json")
BRANCH, FILE, WT = "earnings", "earnings.json", "/tmp/earnings-wt"
BASE = "https://financialmodelingprep.com/stable/"
NY = ZoneInfo("America/New_York")
PROFILE_MAX_DAYS = 7
QUOTE_MIN_MIN = 10
CLOSE_GRACE_MIN = 5            # a quote taken within 5 min after 16:00 ET may still miss the closing print
DAILY_BUDGET = int(os.environ.get("FMP_DAILY_BUDGET", "200"))
RUN_CAP = int(os.environ.get("FMP_RUN_CAP", "40"))
FATAL = {401, 403, 429}        # bad key, plan blocked, limit reached -> stop the run
CAL_BACK, CAL_AHEAD = 21, 60    # earnings-calendar window: last 3 weeks (results) + next 60 days (dates); FMP caps a window at 90 days
CAL_MAX_HOURS = 24             # one calendar call a day covers every ticker...
CAL_PENDING_MIN = 15           # ...plus a re-check (at most every 15 min) while a watchlist / top-100 report is out but its actuals are not
# Largest US-listed companies by market value (desk coverage for "released" alerts). Static list, reviewed by hand.
TOP100 = set("""AAPL MSFT NVDA GOOGL GOOG AMZN META AVGO TSLA BRK.B LLY JPM WMT V ORCL MA XOM UNH COST NFLX JNJ HD PG ABBV BAC
CRM CVX KO AMD TMUS PLTR CSCO WFC ABT MRK IBM PM GE ACN LIN MCD DIS PEP INTU NOW TMO GS UBER ISRG MS CAT AXP VZ ADBE QCOM T BKNG
TXN RTX PGR SPGI AMGN BSX C SCHW NEE BLK LOW HON DHR AMAT PFE UNP SYK ETN GILD TJX COP DE ADP KKR MU PANW BX LRCX ANET CMCSA KLAC
VRTX ADI MDT CRWD APH NKE SBUX LMT MMC ICE CB SHOP MO SO PLD BA COF INTC""".split())
RESTRICT_DAYS = 30             # a 402 on quote means "not in your plan": price comes from profile, quote re-tried after 30 days

PROFILE_KEEP = ["symbol", "price", "change", "changePercentage", "volume", "companyName", "exchange", "exchangeFullName", "currency", "sector", "industry", "ceo", "country",
                "marketCap", "beta", "lastDividend", "range", "averageVolume", "fullTimeEmployees", "ipoDate", "website",
                "description", "image", "isEtf", "isAdr", "isActivelyTrading", "cik"]
QUOTE_KEEP = ["symbol", "name", "price", "change", "changePercentage", "volume", "open", "previousClose", "dayLow", "dayHigh",
              "yearLow", "yearHigh", "marketCap", "priceAvg50", "priceAvg200", "exchange", "timestamp"]


# what each endpoint is for, and what the desk falls back to when the FMP plan does not include it
ENDPOINTS = {
    "search-name": ("Search by company name", "Add the ticker to scripts/data/earnings_watchlist.json by hand — tickers need no search."),
    "quote": ("Real-time quote", "The profile call supplies price, change, % change and volume; day range and 50/200-day averages show “—”."),
    "profile": ("Company profile", "Quote still gives price and volume; sector, CEO, description and logo go blank."),
    "earnings-calendar": ("Earnings calendar", "Per-symbol earnings endpoint is not in this plan either, so the earnings panel would stay empty."),
    "earnings": ("Earnings by symbol", "Not needed: the earnings calendar, filtered to the watchlist, gives the same dates, estimates and actuals."),
}
# --check-plan: one cheap call per endpoint. AAPL is FMP's demo symbol, so a quote that works for AAPL but 402s for ADM
# means the plan limits *symbols*, not the endpoint.
def probes(now):
    d0 = now.astimezone(NY).date()
    return [("search-name", {"query": "Archer-Daniels"}), ("quote", {"symbol": "AAPL"}),
            ("earnings-calendar", {"from": d0.isoformat(), "to": (d0 + timedelta(days=14)).isoformat()}),
            ("earnings", {"symbol": "ADM", "limit": 4})]


# ---------------------------------------------------------------- pure functions (unit-tested, no network)
def outcome(err):
    """Classify one call: None -> ok; HTTP 402 -> not_in_plan; anything else -> error."""
    if err is None:
        return "ok"
    return "not_in_plan" if "402" in str(err) else "error"


def note_endpoint(eps, ep, res, sym, now, detail=""):
    """Fold one call's outcome into the endpoint register. A plan that serves some symbols and refuses others is 'partial'."""
    e = dict(eps.get(ep) or {})
    ok_s, bl_s = set(e.get("ok_syms") or []), set(e.get("blocked_syms") or [])
    if res == "ok":
        ok_s.add(sym or "*"); bl_s.discard(sym or "*")
    elif res == "not_in_plan":
        bl_s.add(sym or "*"); ok_s.discard(sym or "*")
    if res == "error":
        e.update(last_error={"at": iso(now), "msg": str(detail)[:160]})
    st = ("partial" if ok_s and bl_s else "ok" if ok_s else "not_in_plan" if bl_s else e.get("status") or "error")
    e.update(status=st, ok_syms=sorted(ok_s)[:25], blocked_syms=sorted(bl_s)[:25], checked_at=iso(now),
             label=ENDPOINTS.get(ep, (ep, ""))[0], fallback=ENDPOINTS.get(ep, ("", ""))[1])
    eps[ep] = e
    return e



def iso(t):
    return t.astimezone(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")


def parse(s):
    return datetime.fromisoformat(s.replace("Z", "+00:00")) if s else None


def market_open(now):
    """NYSE regular session, Mon–Fri 09:30–16:00 New York (exchange holidays are not modelled: a holiday run just
    re-reads an unchanged quote once)."""
    n = now.astimezone(NY)
    return n.weekday() < 5 and (9, 30) <= (n.hour, n.minute) < (16, 0)


def last_close(now):
    """Most recent regular-session close (16:00 New York, weekdays) at or before `now`."""
    n = now.astimezone(NY)
    d = n.replace(hour=16, minute=0, second=0, microsecond=0)
    if n < d:
        d -= timedelta(days=1)
    while d.weekday() >= 5:
        d -= timedelta(days=1)
    return d


def quote_due(prev_fetched, now, force=False):
    """(due, reason) for one symbol's quote."""
    if force:
        return True, "forced"
    if not prev_fetched:
        return True, "no quote yet"
    if market_open(now):
        age = (now - prev_fetched).total_seconds() / 60
        return (age >= QUOTE_MIN_MIN, "market open, last quote %d min old" % age)
    if prev_fetched < last_close(now) + timedelta(minutes=CLOSE_GRACE_MIN):
        return True, "market closed, stored quote predates the close"
    return False, "market closed, closing quote already stored"


def profile_due(prev_fetched, now, force=False):
    if force:
        return True, "forced"
    if not prev_fetched:
        return True, "no profile yet"
    age = (now - prev_fetched).days
    return (age >= PROFILE_MAX_DAYS, "profile %d day(s) old" % age)


def ledger_today(usage, now):
    """Return the usage ledger rolled to today's UTC date (yesterday's total moves into history)."""
    day = now.astimezone(timezone.utc).date().isoformat()
    u = dict(usage or {})
    hist = list(u.get("history") or [])
    if u.get("day") and u["day"] != day:
        hist = [h for h in hist if h.get("day") != u["day"]] + [{"day": u["day"], "total": u.get("total", 0), "calls": u.get("calls", {})}]
        u = {}
    return {"day": day, "calls": dict(u.get("calls") or {"search": 0, "quote": 0, "profile": 0}), "total": int(u.get("total", 0)),
            "budget": DAILY_BUDGET, "run_cap": RUN_CAP, "history": hist[-14:]}


def plan(state, symbols, names, now, force=False, force_profile=False, calendar=True):
    """Ordered list of calls this run would make before the budget is applied: (endpoint, arg, reason).
    Names first (a resolved name feeds the symbol list), then quotes (what changes), then profiles (reference data)."""
    resolved = state.get("resolved") or {}
    comps = state.get("companies") or {}
    calls = []
    for nm in names:
        if nm.lower() not in resolved:
            calls.append(("search", nm, "name not resolved yet"))
    syms = list(dict.fromkeys([s.upper() for s in symbols] + [r["symbol"] for k, r in resolved.items() if k in {n.lower() for n in names} and r.get("symbol")]))
    later = []
    for s in syms:
        c = comps.get(s) or {}
        q, p = c.get("quote") or {}, c.get("profile") or {}
        if quote_restricted(c, now):
            # quote not in the plan: profile carries price/change/volume, so ONE profile call serves both,
            # on the quote timing rule (and at least every PROFILE_MAX_DAYS)
            due, why = quote_due(parse(p.get("fetched_at")) if p.get("price") is not None else None, now, force or force_profile)
            if not due:
                due, why = profile_due(parse(p.get("fetched_at")), now)
            if due:
                calls.append(("profile", s, "price via profile (quote not in plan): " + why))
            continue
        due, why = quote_due(parse(q.get("fetched_at")), now, force)
        if due:
            calls.append(("quote", s, why))
        due, why = profile_due(parse(p.get("fetched_at")), now, force_profile)
        if due:
            later.append(("profile", s, why))
    if calendar and (state.get("endpoints") or {}).get("earnings-calendar", {}).get("status") != "not_in_plan":
        due, why = calendar_due(state.get("calendar"), now, force)
        if due:
            later.append(("earnings-calendar", "*", why))
    return calls + later


def calendar_window(now):
    d0 = now.astimezone(NY).date()
    return (d0 - timedelta(days=CAL_BACK)).isoformat(), (d0 + timedelta(days=CAL_AHEAD)).isoformat()


def calendar_due(cal, now, force=False):
    """(due, reason) for the single earnings-calendar call."""
    if force:
        return True, "forced"
    if not cal or not cal.get("fetched_at"):
        return True, "no calendar yet"
    at = parse(cal["fetched_at"])
    age_h = (now - at).total_seconds() / 3600
    if at.astimezone(NY).date() < now.astimezone(NY).date() and now.astimezone(NY).hour >= 6:
        return True, "new day"
    if age_h >= CAL_MAX_HOURS:
        return True, "calendar %d h old" % age_h
    today = now.astimezone(NY).date().isoformat()
    pending = [r for r in cal.get("rows") or [] if (r.get("w") or r.get("top")) and r.get("date") and r["date"] <= today
               and r["date"] >= (now.astimezone(NY).date() - timedelta(days=3)).isoformat() and r.get("epsActual") is None
               and (r["date"] < today or now.astimezone(NY).hour >= (7 if r.get("time") == "bmo" else 16))]
    if pending and age_h * 60 >= CAL_PENDING_MIN:
        return True, "%s reported, actuals not in yet" % ",".join(sorted({r["symbol"] for r in pending}))
    return False, "calendar %.0f h old, nothing pending" % age_h


# ---------------------------------------------------------------- S&P 500 reporting schedule (no FMP calls)
# Members: datasets/s-and-p-500-companies (GitHub, refreshed weekly here). Who reports which day and when (before the open /
# after the close) with the EPS forecast: the Nasdaq earnings calendar (public JSON, no key), today + the next 4 weekdays.
SP500_URL = "https://raw.githubusercontent.com/datasets/s-and-p-500-companies/main/data/constituents.csv"
NASDAQ = "https://api.nasdaq.com/api/calendar/earnings?date="
NQ_H = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124 Safari/537.36",
        "Accept": "application/json, text/plain, */*", "Origin": "https://www.nasdaq.com", "Referer": "https://www.nasdaq.com/"}
NQ_TIME = {"time-pre-market": "bmo", "time-after-hours": "amc"}


def _get(url, headers, timeout=25):
    with urllib.request.urlopen(urllib.request.Request(url, headers=headers), timeout=timeout) as r:
        return r.read().decode("utf-8", "ignore")


def sp500(prev, now, get=_get):
    if prev and prev.get("rows") and (now - parse(prev["fetched_at"])).days < 7:
        return prev
    import csv, io
    rows = {r["Symbol"].strip(): r["Security"].strip() for r in csv.DictReader(io.StringIO(get(SP500_URL, {"User-Agent": "AGRITrade-desk/1.0"})))}
    if len(rows) < 450:
        raise RuntimeError("S&P 500 list looks incomplete")
    return {"fetched_at": iso(now), "rows": rows, "src": SP500_URL}


def _num_s(x):
    try:
        return float(str(x).replace("$", "").replace(",", "").replace("(", "-").replace(")", ""))
    except ValueError:
        return None


def sp_schedule(prev, sp, now, get=_get, force=False):
    """{fetched_at, days: {date: [rows]}} for S&P 500 members, re-read when older than 30 min."""
    if prev and not force and (now - parse(prev["fetched_at"])).total_seconds() < 1800:
        return prev
    d, days, out = now.astimezone(NY).date(), [], {}
    while len(days) < 5:
        if d.weekday() < 5:
            days.append(d)
        d += timedelta(days=1)
    for day in days:
        j = json.loads(get(NASDAQ + day.isoformat(), NQ_H))
        rows = ((j.get("data") or {}).get("rows")) or []
        out[day.isoformat()] = sorted([{"s": r["symbol"], "n": sp.get(r["symbol"]) or r.get("name"), "time": NQ_TIME.get(r.get("time")),
                                        "eps_f": _num_s(r.get("epsForecast")), "ests": _num_s(r.get("noOfEsts")), "mcap": _num_s(r.get("marketCap")),
                                        "fq": r.get("fiscalQuarterEnding"), "ly_eps": _num_s(r.get("lastYearEPS"))}
                                       for r in rows if r.get("symbol") in sp], key=lambda r: -(r["mcap"] or 0))
    return {"fetched_at": iso(now), "days": out, "src": "Nasdaq earnings calendar"}


def merge_times(calendar, sched):
    """Session (BMO / AMC) and S&P 500 flag from the schedule onto the FMP calendar rows."""
    m = {(r["s"], d): r for d, L in (sched or {}).get("days", {}).items() for r in L}
    for r in (calendar or {}).get("rows") or []:
        x = m.get((r["symbol"], r.get("date")))
        if x:
            r["sp"] = True
            if x.get("time") and not r.get("time"):
                r["time"] = x["time"]


def surprise(act, est):
    """Surprise in % of the estimate's size; None when either side is missing or the estimate is 0."""
    if act is None or est is None or est == 0:
        return None
    return round((act - est) / abs(est) * 100, 1)


def shape_calendar(res, watch, frm, to, now, prev=None):
    """Every row of a calendar response (the market-wide feed), watchlist rows flagged `w`, plus coverage counts."""
    res = res if isinstance(res, list) else []
    rows = []
    for x in res[:1500]:
        if x.get("symbol"):
            r = trim(x, ["symbol", "date", "epsActual", "epsEstimated", "revenueActual", "revenueEstimated", "time", "lastUpdated"])
            r["eps_surprise_pct"] = surprise(x.get("epsActual"), x.get("epsEstimated"))
            r["rev_surprise_pct"] = surprise(x.get("revenueActual"), x.get("revenueEstimated"))
            if x["symbol"] in watch:
                r["w"] = True
            if x["symbol"] in TOP100:
                r["top"] = True
            p_ = (prev or {}).get((x["symbol"], x.get("date")))
            if r.get("epsActual") is not None or r.get("revenueActual") is not None:
                # first time the desk saw the numbers (≈ release time); rows already reported before tracking began get none
                r["seen_at"] = (p_ or {}).get("seen_at") or (iso(now) if p_ is not None and p_.get("epsActual") is None and p_.get("revenueActual") is None else None)
                if r["seen_at"] is None:
                    r.pop("seen_at")
            rows.append(r)
    rows.sort(key=lambda r: (r.get("date") or "", r["symbol"]))
    return {"from": frm, "to": to, "fetched_at": iso(now), "rows_total": len(res),
            "symbols_total": len({x.get("symbol") for x in res}), "rows": rows}


def quote_restricted(c, now):
    """True while a symbol's quote call is known to be outside the FMP plan (HTTP 402 within RESTRICT_DAYS)."""
    r = c.get("quote_restricted") or ((c.get("quote_error") or {}) if "402" in (c.get("quote_error") or {}).get("msg", "") else None)
    return bool(r and r.get("at") and now - parse(r["at"]) < timedelta(days=RESTRICT_DAYS))


def allowance(usage):
    return max(0, min(usage["budget"] - usage["total"], usage["run_cap"]))


def pick_match(results, name):
    """Best search-name hit for a company name: a US listing (NYSE/NASDAQ/AMEX) in USD, exact name first."""
    us = [r for r in (results or []) if (r.get("exchange") or "").upper() in ("NYSE", "NASDAQ", "AMEX") and (r.get("currency") or "USD") == "USD"]
    pool = us or (results or [])
    exact = [r for r in pool if (r.get("name") or "").lower() == name.lower()]
    return (exact or pool or [None])[0]


def trim(d, keep):
    return {k: d.get(k) for k in keep if d.get(k) is not None}


# ---------------------------------------------------------------- network
class Fatal(Exception):
    pass


def fmp(endpoint, params, key):
    """One FMP call. Returns parsed JSON; raises Fatal on 401/403/429; never lets the key reach a log line."""
    q = urllib.parse.urlencode(dict(params, apikey=key))
    req = urllib.request.Request(BASE + endpoint + "?" + q, headers={"User-Agent": "AGRITrade-desk/1.0"})
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            body = json.loads(r.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        msg = ""
        try:
            msg = json.loads(e.read().decode("utf-8")).get("Error Message", "")
        except Exception:
            pass
        msg = (msg or e.reason or "").replace(key, "***")[:160]
        if e.code in FATAL:
            raise Fatal("%s %s: HTTP %d %s" % (endpoint, params, e.code, msg))
        raise RuntimeError("HTTP %d %s" % (e.code, msg))
    except urllib.error.URLError as e:
        raise RuntimeError("network: %s" % str(e.reason).replace(key, "***")[:160])
    if isinstance(body, dict) and body.get("Error Message"):
        m = body["Error Message"].replace(key, "***")[:160]
        if "limit" in m.lower():
            raise Fatal("%s: %s" % (endpoint, m))
        raise RuntimeError(m)
    return body


# ---------------------------------------------------------------- Massive end-of-day prices (repository secret MASSIVE_API_KEY)
# FMP's quote endpoint has refused most symbols on this plan since Oct 31, 2026, so the desk had no prices for its US names.
# Massive's grouped-daily endpoint returns the day's open, high, low, close and volume for EVERY US stock in one call, so a
# run needs two calls (latest session and the one before it) to get each name's close and its close-to-close move.
# The free tier allows 5 calls a minute and serves completed sessions only, so calls are spaced 12.5 s apart, at most 5 a
# run, and only when a newer session can exist. The key goes only in the apiKey query parameter of an HTTPS request made by
# the runner (Massive's documented form); it is never written to earnings.json, a log line or an error message.
MASSIVE_BASE = "https://api.massive.com/v2/aggs/grouped/locale/us/market/stocks/"
MASSIVE_MAX_CALLS = 5
MASSIVE_GAP_S = 12.5
MASSIVE_RECHECK_H = 2          # a session whose data is not out yet is asked for again at most every 2 hours


def massive_day(day, key):
    """{symbol: (open, high, low, close, volume)} for one session; {} when Massive has no data for that day."""
    url = MASSIVE_BASE + day + "?" + urllib.parse.urlencode({"adjusted": "true", "apiKey": key})
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "AGRITrade-desk/1.0"}), timeout=30) as r:
            body = json.loads(r.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        msg = ""
        try:
            msg = str(json.loads(e.read().decode("utf-8")).get("message") or "")
        except Exception:
            pass
        msg = (msg or str(e.reason or "")).replace(key, "***")[:160]
        if e.code in (401, 429):
            raise Fatal("massive %s: HTTP %d %s" % (day, e.code, msg))
        raise RuntimeError("massive %s: HTTP %d %s" % (day, e.code, msg))
    except urllib.error.URLError as e:
        raise RuntimeError("massive %s: network %s" % (day, str(e.reason).replace(key, "***")[:120]))
    out = {}
    for x in body.get("results") or []:
        if x.get("T") and x.get("c") is not None:
            out[x["T"]] = (x.get("o"), x.get("h"), x.get("l"), x["c"], x.get("v"))
    return out


def eod_due(prev, now):
    """True when a session newer than the stored one can have closed (and the last try is not too recent)."""
    if not prev or not prev.get("date"):
        return True
    expected = last_close(now).astimezone(NY).date().isoformat()
    if prev["date"] >= expected:
        return False
    tried = parse(prev.get("tried_at") or prev.get("fetched_at"))
    return tried is None or (now - tried).total_seconds() >= MASSIVE_RECHECK_H * 3600


def massive_eod(prev, now, key, symbols, get=massive_day, sleep=time.sleep):
    """Latest two sessions' closes for `symbols`. Returns (eod, errors). On failure the previous eod is kept, with tried_at."""
    d = last_close(now).astimezone(NY).date()
    found, errs, calls = [], [], 0
    while len(found) < 2 and calls < MASSIVE_MAX_CALLS:
        while d.weekday() >= 5:
            d -= timedelta(days=1)
        if calls:
            sleep(MASSIVE_GAP_S)
        calls += 1
        try:
            rows = get(d.isoformat(), key)
        except Fatal:
            raise
        except Exception as e:
            rows = None
            errs.append(str(e).replace(key, "***")[:200])
        if rows:
            found.append((d.isoformat(), rows))
        d -= timedelta(days=1)
    if len(found) < 2:
        keep = dict(prev or {}, tried_at=iso(now))
        errs.append("massive: found %d of 2 sessions in %d calls; previous prices kept" % (len(found), calls))
        return keep, errs
    for e in errs:   # a day without data (holiday, or a session the free tier does not serve yet) is normal: log it only
        print("  massive:", e)
    (d1, a), (d0, b) = found
    px = {}
    for s in sorted(symbols):
        if s in a:
            o, h, l, c, v = a[s]
            pc = b.get(s, (None,) * 4)[3]
            px[s] = {"close": c, "prev_close": pc, "open": o, "high": h, "low": l, "volume": v,
                     "chg": round(c - pc, 4) if pc else None, "pct": round((c / pc - 1) * 100, 2) if pc else None}
    return {"provider": "Massive (end-of-day, delayed)", "date": d1, "prev_date": d0, "fetched_at": iso(now), "tried_at": iso(now),
            "calls": calls, "px": px}, []


def add_reactions(calendar, eod):
    """Close-to-close move of the session that took in each release: a report before the open on `date`, or one after
    the close on `prev_date`. Rows with no stated time get none. Earlier reactions already on a row are kept."""
    if not calendar or not eod or not eod.get("px"):
        return 0
    n = 0
    for r in calendar.get("rows") or []:
        if r.get("epsActual") is None and r.get("revenueActual") is None:
            continue
        hit = (r.get("date") == eod["date"] and r.get("time") == "bmo") or (r.get("date") == eod.get("prev_date") and r.get("time") == "amc")
        p = eod["px"].get(r.get("symbol")) if hit else None
        if p and p.get("pct") is not None:
            r["rx_pct"], r["rx_date"], r["rx_close"] = p["pct"], eod["date"], p["close"]
            n += 1
    return n


# ---------------------------------------------------------------- git publish (same pattern as policy_intel.py)
def sh(*a, cwd=ROOT, check=True):
    from gitretry import run as _run   # retries transient network errors on git push / fetch only
    return _run(a, cwd=cwd, check=check)


def load_prev():
    sh("git", "fetch", "-q", "origin", BRANCH, check=False)
    r = sh("git", "show", f"origin/{BRANCH}:{FILE}", check=False)
    try:
        return json.loads(r.stdout) if r.returncode == 0 else {}
    except Exception:
        return {}


def publish(body):
    for k, v in (("user.name", "desk-earnings-bot"), ("user.email", "41898282+github-actions[bot]@users.noreply.github.com")):
        sh("git", "config", k, v)
    sh("git", "worktree", "prune", check=False)
    if sh("git", "ls-remote", "--exit-code", "--heads", "origin", BRANCH, check=False).returncode == 0:
        sh("git", "worktree", "add", "-f", "-B", BRANCH, WT, f"origin/{BRANCH}")
    else:
        sh("git", "worktree", "add", "--detach", WT)
        sh("git", "checkout", "-q", "--orphan", BRANCH, cwd=WT)
        sh("git", "rm", "-rqf", ".", cwd=WT, check=False)
    with open(os.path.join(WT, FILE), "w") as f:
        json.dump(body, f, ensure_ascii=False, separators=(",", ":"))
    sh("git", "add", FILE, cwd=WT)
    if sh("git", "diff", "--cached", "--quiet", cwd=WT, check=False).returncode == 0:
        print("no change"); return
    sh("git", "commit", "-qm", "us earnings " + body["updated_at"], cwd=WT)
    sh("git", "push", "-q", "origin", f"HEAD:{BRANCH}", cwd=WT)
    print("published")


# ---------------------------------------------------------------- run
def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--force", action="store_true", help="re-quote every symbol even if nothing can have changed")
    ap.add_argument("--force-profile", action="store_true", help="refresh every profile even if under 7 days old")
    ap.add_argument("--add", default="", help="comma-separated company names to resolve with search-name this run")
    ap.add_argument("--check-plan", action="store_true", help="probe each endpoint once (~4 calls) to see what the FMP plan allows")
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--calendar-only", action="store_true", help="only the earnings-calendar call, and only when due (release watch)")
    a = ap.parse_args()
    now = datetime.now(timezone.utc)

    # On demand (owner, Nov 10 2026): no per-stock refresh. No watchlist quotes/profiles, no S&P 500 list or schedule —
    # only the single market-wide earnings-calendar call (dates and published estimates, looked up for the stocks a user locks).
    wl = json.load(open(WATCHLIST))
    symbols, names = [], [n.strip() for n in a.add.split(",") if n.strip()]

    state = {} if a.dry_run and os.environ.get("EARN_NO_PREV") else load_prev()
    comps = state.get("companies") or {}
    resolved = state.get("resolved") or {}
    usage = ledger_today(state.get("usage"), now)

    spl, sched, sched_new = None, None, False   # S&P 500 list and Nasdaq schedule: no longer loaded (on demand)
    calls = plan(state, symbols, names, now, a.force, a.force_profile)
    if a.calendar_only:
        calls = [c for c in calls if c[0] == "earnings-calendar"]
        if not calls and not sched_new:
            print("calendar-only: nothing due — no FMP calls")
            return
    room = allowance(usage)
    print(f"planned {len(calls)} call(s); allowance this run {room} (today {usage['total']}/{usage['budget']}, run cap {usage['run_cap']})")
    for c in calls:
        print("  ", c[0].ljust(8), c[1].ljust(14), c[2])
    if a.dry_run:
        return

    key = os.environ.get("FMP", "").strip()
    if not key:
        sys.exit("FMP secret is not set — add a repository secret named FMP")

    made, skipped, errors, stopped = [], [], [], None
    eps = state.get("endpoints") or {}
    upcoming = state.get("upcoming") or {}
    calendar = state.get("calendar") or {}
    WL = set(symbols)
    if a.check_plan:
        for ep, params in probes(now):
            if allowance(usage) <= 0 or stopped:
                skipped.append({"endpoint": ep, "arg": "plan check", "reason": "budget" if not stopped else "run stopped"}); continue
            err, res = None, None
            try:
                res = fmp(ep, params, key)
            except Fatal as e:
                stopped = str(e); errors.append(stopped); err = e
            except Exception as e:
                err = e
            r = outcome(err)
            note_endpoint(eps, ep, r, params.get("symbol") or ("*" if ep != "quote" else None), now, err or "")
            if ep == "earnings-calendar" and r == "ok" and isinstance(res, list):
                eps[ep]["sample_rows"] = len(res)
                upcoming = {"from": params["from"], "to": params["to"], "fetched_at": iso(now),
                            "rows": [trim(x, ["symbol", "date", "epsEstimated", "revenueEstimated", "time"]) for x in res if x.get("symbol") in WL][:40]}
            if ep == "earnings" and r == "ok" and isinstance(res, list):
                eps[ep]["sample_rows"] = len(res)
            made.append({"endpoint": ep, "arg": "plan check", "reason": "plan check", **({"failed": True} if err else {})})
            usage["calls"][ep] = usage["calls"].get(ep, 0) + 1; usage["total"] += 1
            if err:
                errors.append(f"plan check {ep}: {err}") if not isinstance(err, Fatal) else None
            time.sleep(0.25)
    queue = list(calls)
    while queue:
        ep, arg, why = queue.pop(0)
        if allowance(usage) <= 0:
            skipped.append({"endpoint": ep, "arg": arg, "reason": "budget"}); continue
        if stopped:
            skipped.append({"endpoint": ep, "arg": arg, "reason": "run stopped"}); continue
        try:
            if ep == "search":
                res = fmp("search-name", {"query": arg}, key)
                hit = pick_match(res, arg)
                resolved[arg.lower()] = ({"query": arg, "symbol": hit["symbol"], "name": hit.get("name"), "exchange": hit.get("exchange"), "fetched_at": iso(now)}
                                         if hit else {"query": arg, "symbol": None, "fetched_at": iso(now)})
                if hit and hit["symbol"] not in symbols and not any(q[1] == hit["symbol"] for q in queue):
                    symbols.append(hit["symbol"])
                    c = comps.get(hit["symbol"]) or {}
                    if quote_due(parse((c.get("quote") or {}).get("fetched_at")), now, a.force)[0]:
                        queue.append(("quote", hit["symbol"], "new from search"))
                    if profile_due(parse((c.get("profile") or {}).get("fetched_at")), now, a.force_profile)[0]:
                        queue.append(("profile", hit["symbol"], "new from search"))
            elif ep == "earnings-calendar":
                frm, to = calendar_window(now)
                prev_rows = {(r["symbol"], r.get("date")): r for r in (calendar.get("rows") or [])}
                calendar = shape_calendar(fmp("earnings-calendar", {"from": frm, "to": to}, key), set(symbols), frm, to, now, prev_rows)
            else:
                res = fmp(ep, {"symbol": arg}, key)
                row = res[0] if isinstance(res, list) and res else None
                c = comps.setdefault(arg, {})
                if row:
                    c[ep] = dict(trim(row, QUOTE_KEEP if ep == "quote" else PROFILE_KEEP), fetched_at=iso(now))
                    c.pop(ep + "_error", None)
                    if ep == "quote":
                        c.pop("quote_restricted", None)
                else:
                    c[ep + "_error"] = {"at": iso(now), "msg": "empty response (symbol not covered?)"}
            made.append({"endpoint": ep, "arg": arg, "reason": why})
            note_endpoint(eps, "search-name" if ep == "search" else ep, "ok", "*" if ep in ("search", "earnings-calendar") else arg, now)
        except Fatal as e:
            stopped = str(e); errors.append(stopped)
            usage["calls"][ep] = usage["calls"].get(ep, 0) + 1; usage["total"] += 1   # the refused call still counts
            continue
        except Exception as e:
            errors.append(f"{ep} {arg}: {e}")
            if ep not in ("search", "earnings-calendar"):
                comps.setdefault(arg, {})[ep + "_error"] = {"at": iso(now), "msg": str(e)[:160]}
            if ep == "quote" and "402" in str(e):
                c = comps.setdefault(arg, {})
                c["quote_restricted"] = {"at": iso(now), "msg": "quote endpoint not in the FMP plan for this symbol (HTTP 402)"}
                c.pop("quote_error", None)
                if not any(x[0] == "profile" and x[1] == arg for x in queue) and (c.get("profile") or {}).get("fetched_at") != iso(now):
                    queue.append(("profile", arg, "price via profile after quote 402"))
            made.append({"endpoint": ep, "arg": arg, "reason": why, "failed": True})
            note_endpoint(eps, "search-name" if ep == "search" else ep, outcome(e), "*" if ep in ("search", "earnings-calendar") else arg, now, e)
        usage["calls"][ep] = usage["calls"].get(ep, 0) + 1
        usage["total"] += 1
        time.sleep(0.25)

    for sym, c in comps.items():   # known 402s from earlier runs count as refusals (no call needed)
        if sym in symbols and quote_restricted(c, now) and sym not in ((eps.get("quote") or {}).get("blocked_syms") or []):
            r = c.get("quote_restricted") or c.get("quote_error") or {}
            note_endpoint(eps, "quote", "not_in_plan", sym, parse(r.get("at")) or now)
    merge_times(calendar, sched)
    eod = state.get("eod")
    mkey = os.environ.get("MASSIVE_API_KEY", "").strip()
    if not mkey:
        print("MASSIVE_API_KEY not set - end-of-day prices skipped")
    elif not a.calendar_only and eod_due(eod, now):
        want = set(wl.get("symbols") or []) | TOP100 | {r["symbol"] for r in (calendar.get("rows") or []) if r.get("symbol")}
        try:
            eod, errs = massive_eod(eod, now, mkey, want)
            errors += errs
            print(f"massive: {len((eod or {}).get('px') or {})} prices for {(eod or {}).get('date')} ({(eod or {}).get('calls')} calls)")
        except Fatal as e:
            errors.append(str(e).replace(mkey, "***"))
            eod = dict(eod or {}, tried_at=iso(now))
    else:
        print(f"massive: prices for {(eod or {}).get('date')} already stored - no calls")
    if add_reactions(calendar, eod):
        print("massive: reactions added to reported calendar rows")
    body = {
        "updated_at": iso(now),
        "provider": "Financial Modeling Prep (stable API)",
        "status": "prototype",
        "watchlist": symbols,
        "companies": {s: comps[s] for s in symbols if s in comps},
        "resolved": resolved,
        "session": {"open": market_open(now), "last_close": iso(last_close(now))},
        "endpoints": eps,
        "upcoming": upcoming,
        "calendar": calendar,
        "sp500": spl,
        "sp_schedule": sched,
        "eod": eod,
        "usage": usage,
        "last_run": {"at": iso(now), "trigger": os.environ.get("GITHUB_EVENT_NAME", "local"), "planned": len(calls),
                     "made": made, "skipped": skipped, "errors": errors, "stopped": stopped},
        "policy": {"quote": f"one per symbol per run; only when the market is open and the last quote is ≥{QUOTE_MIN_MIN} min old, "
                            "or when the stored quote predates the last close",
                   "profile": f"cached {PROFILE_MAX_DAYS} days; stands in for quote (same timing rule) where quote is not in the plan", "search": "once per company name, cached",
                   "calendar": f"one earnings-calendar call covers every ticker ({CAL_BACK} days back, {CAL_AHEAD} ahead); at most daily, "
                               f"or hourly while a watchlist report is out without actuals",
                   "budget": f"{DAILY_BUDGET}/day, {RUN_CAP}/run, stop on 401/403/429"},
    }
    print(f"made {len(made)} call(s), skipped {len(skipped)}, errors {len(errors)}; today {usage['total']}/{usage['budget']}")
    for e in errors:
        print("  !", e)
    if os.environ.get("EARN_OUT"):
        json.dump(body, open(os.environ["EARN_OUT"], "w"), indent=1); return
    publish(body)
    if stopped:
        k = os.environ.get("FMP", "").strip()
        why = (stopped.replace(k, "***") if k else stopped)[:240]
        if "429" in why or "limit" in why.lower():   # daily / per-minute allowance used up: data kept, next run continues
            print("::warning title=us-earnings::FMP allowance reached — " + why)
            return
        print("::error title=us-earnings::FMP refused the key — " + why)
        sys.exit(f"stopped early: {why}")


if __name__ == "__main__":
    try:
        main()
    except SystemExit:
        raise
    except Exception as e:   # say why in the run summary (no URL, no key), then fail as before
        msg = f"{type(e).__name__}: {e}"
        for k in (os.environ.get("FMP", "").strip(), os.environ.get("MASSIVE_API_KEY", "").strip()):
            msg = msg.replace(k, "***") if k else msg
        print("::error title=us-earnings::" + msg[:300])
        raise

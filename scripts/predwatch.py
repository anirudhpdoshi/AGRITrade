#!/usr/bin/env python3
"""Macro Prediction Watch (owner, Dec 12 2026) — prediction-market odds on major economic events in the next 14 days.

Sources (public, no key): Polymarket Gamma API and Kalshi's public trade API. Every market is normalised to one schema,
its history kept (15-min / 1-h / 24-h change, 7-day hourly sparkline), scored and ranked; the fast lane (live_loop.py)
calls cycle() about once a minute and ships public() in live.json. The page matches cards to the desk's own events
calendar and may poll the same public APIs directly in release windows.

Schema per card: id, event, category, country, release (ISO), leader, p (0-100), d15/d1h/d24 (points), vol24, vol,
liq, source, url, res (resolution source), updated, spark ([[epoch_min, p], ...] hourly, 7 d), status, score, bucket.
Odds are market-implied probabilities, not guarantees.
"""
import json, math, re, time
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

ET = ZoneInfo("America/New_York")

import requests

UA = {"User-Agent": "agritrade-desk/1.0 (+https://github.com/anirudhpdoshi/AGRITrade)", "Accept": "application/json"}
GAMMA = "https://gamma-api.polymarket.com"
KALSHI = ("https://api.elections.kalshi.com/trade-api/v2", "https://external-api.kalshi.com/trade-api/v2")
POLY_TAGS = ("fed", "fed-rates", "economy", "inflation", "economic-policy", "finance", "interest-rates", "jobs")
POLY_Q = ("CPI", "inflation", "Fed decision", "FOMC", "interest rates", "ECB", "Bank of Canada", "Bank of England", "Bank of Japan",
          "GDP", "jobs report", "unemployment", "payrolls", "PCE", "recession")
# what counts as a macro event, and how it is filed
CATS = [("Rates", r"\b(fed(eral reserve)?|fomc|rate (cut|hike|decision)|interest rates?|fed funds|ecb|bank of (canada|england|japan)|boc|boe|boj|rba|snb|monetary policy)\b"),
        ("Inflation", r"\b(cpi|inflation|pce|ppi|core prices?)\b"),
        ("Labour", r"\b(payrolls?|nfp|jobs report|unemployment|jobless claims|jobs (added|growth))\b"),
        ("Growth", r"\b(gdp|recession|retail sales|ism|pmi|economic growth)\b")]
NOT_MACRO = re.compile(r"\b(bitcoin|ethereum|crypto|solana|nba|nfl|mlb|nhl|soccer|election|elected|senate|president|trump says|musk|tweet|movie|album|oscars?)\b", re.I)
COUNTRY = [("MX", r"\b(mexico|banxico)\b"), ("AU", r"\b(australia|rba)\b"), ("CN", r"\b(china|pboc)\b"), ("CH", r"\b(swiss|snb)\b"),
           ("NZ", r"\b(new zealand|rbnz)\b"), ("XX", r"\b(korea\w*|german\w*|france|french|ital\w*|spain|spanish|norw\w*|swed\w*|poland|polish|south africa\w*|russia\w*|argentin\w*|colombia\w*|chile\w*|indonesia\w*|hungar\w*|czech|israel\w*|thai\w*|philippin\w*|vietnam\w*|taiwan\w*|singapore\w*|hong kong|saudi|egypt\w*|nigeria\w*|peru\w*)\b"), ("IN", r"\b(india|rbi)\b"), ("BR", r"\b(brazil)\b"), ("TR", r"\b(turkey|t[uü]rkiye)\b"),
           ("UK", r"\b(bank of england|boe|uk|britain|british|united kingdom)\b|\bu\.k\."), ("EU", r"\b(ecb|euro ?area|eurozone)\b"), ("CA", r"\b(bank of canada|boc|canada|canadian)\b"),
           ("JP", r"\b(bank of japan|boj|japan)\b"), ("US", r".")]
WINDOW_D = 14
DESK_COUNTRIES = {"US", "CA", "EU", "UK", "JP"}   # the desk's economies (USD/CAD, grains) and the major central banks
DISC_EVERY = 30 * 60          # re-discover the market list every 30 min; refresh prices every cycle
BUDGET = 25                   # seconds per cycle, so the fast lane's own minute is never eaten


def _now():
    return datetime.now(timezone.utc)


def _iso(d):
    return d.astimezone(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z") if d else None


def _dt(s):
    if not s:
        return None
    try:
        return datetime.fromisoformat(str(s).replace("Z", "+00:00")).astimezone(timezone.utc)
    except Exception:
        return None


def _f(x):
    try:
        v = float(x)
        return v if math.isfinite(v) else None
    except Exception:
        return None


def _js(x, dflt):
    if isinstance(x, (list, dict)):
        return x
    try:
        return json.loads(x)
    except Exception:
        return dflt


def classify(text):
    t = text.lower()
    if NOT_MACRO.search(t) or country(text) not in DESK_COUNTRIES:
        return None
    for c, rx in CATS:
        if re.search(rx, t):
            return c
    return None


def country(text):
    t = text.lower()
    for c, rx in COUNTRY:
        if re.search(rx, t):
            return c
    return "US"


def get(url, params=None, timeout=8):
    r = requests.get(url, params=params, headers=UA, timeout=timeout)
    r.raise_for_status()
    return r.json()


# ---------------------------------------------------------------- Polymarket
def poly_discover(now):
    seen, out = set(), []
    def take(evs):
        for e in evs or []:
            if not isinstance(e, dict) or e.get("closed") or str(e.get("id")) in seen:
                continue
            title = e.get("title") or ""
            end = _dt(e.get("endDate"))
            if not classify(title) or not end or not (now - timedelta(days=1) <= end <= now + timedelta(days=WINDOW_D)):
                continue
            seen.add(str(e.get("id"))); out.append(str(e.get("id")))
    for tg in POLY_TAGS:
        try:
            take(get(GAMMA + "/events", {"closed": "false", "active": "true", "limit": 100, "tag_slug": tg}))
        except Exception as e:
            print("  poly tag", tg, type(e).__name__)
    for q in POLY_Q:
        try:
            j = get(GAMMA + "/public-search", {"q": q, "limit_per_type": 20, "events_status": "active"})
            take(j.get("events") if isinstance(j, dict) else j)
        except Exception as e:
            print("  poly search", q, type(e).__name__)
    return out[:30]


def poly_event(eid):
    e = get(GAMMA + "/events/" + eid)
    title = e.get("title") or ""
    mk = []
    for m in e.get("markets") or []:
        if m.get("closed") and not e.get("closed"):
            continue
        outs, prices = _js(m.get("outcomes"), []), [_f(x) for x in _js(m.get("outcomePrices"), [])]
        if not outs or not prices or prices[0] is None:
            continue
        lab = m.get("groupItemTitle") or (outs[0] if len(e.get("markets") or []) == 1 else m.get("question")) or "Yes"
        mk.append({"lab": str(lab)[:60], "p": prices[0] * 100, "d1h": (_f(m.get("oneHourPriceChange")) or 0) * 100,
                   "d24": (_f(m.get("oneDayPriceChange")) or 0) * 100, "vol24": _f(m.get("volume24hr")) or 0, "vol": _f(m.get("volumeNum")) or _f(m.get("volume")) or 0,
                   "liq": _f(m.get("liquidityNum")) or _f(m.get("liquidity")) or 0, "res": m.get("resolutionSource") or ""})
    if not mk:
        return None
    multi = len(mk) > 1
    if not multi and mk[0]["p"] < 50:   # a binary market: the leading side is "No"
        m0 = mk[0]; mk = [{**m0, "lab": "No", "p": 100 - m0["p"], "d1h": -m0["d1h"], "d24": -m0["d24"]}]
    elif not multi:
        mk[0]["lab"] = "Yes"
    lead = max(mk, key=lambda x: x["p"])
    return {"id": "pm:" + eid, "event": title[:120], "category": classify(title), "country": country(title),
            "release": e.get("endDate"), "closed": bool(e.get("closed")), "leader": lead["lab"], "p": lead["p"], "d1h_src": lead["d1h"], "d24_src": lead["d24"],
            "vol24": sum(x["vol24"] for x in mk), "vol": sum(x["vol"] for x in mk), "liq": sum(x["liq"] for x in mk),
            "source": "Polymarket", "url": "https://polymarket.com/event/" + (e.get("slug") or ""),
            "res": (e.get("resolutionSource") or lead["res"] or "")[:160], "outs": sorted(mk, key=lambda x: -x["p"])[:4]}


# ---------------------------------------------------------------- Kalshi
def kget(path, params):
    last = None
    for base in KALSHI:
        try:
            return get(base + path, params)
        except Exception as e:
            last = e
    raise last


def kalshi_discover(now, S):
    """Economics series filed as macro (list refreshed every 6 h), walked 25 series per call so a cycle stays short;
    an event is kept while its markets close inside the 14-day window."""
    if not S.get("ks_series") or time.time() - (S.get("ks_series_at") or 0) > 6 * 3600:
        ser = kget("/series", {"category": "Economics"}).get("series") or []
        S["ks_series"] = [x.get("ticker") for x in ser if x.get("ticker") and classify(" ".join(str(x.get(k) or "") for k in ("title", "ticker")) + " " + " ".join(x.get("tags") or []))]
        S["ks_series_at"], S["ks_pos"] = time.time(), 0
    found = S.setdefault("ks_found", {})
    L, pos = S["ks_series"], S.get("ks_pos", 0)
    lo, hi = now - timedelta(days=1), now + timedelta(days=WINDOW_D)
    for st in L[pos:pos + 25]:
        try:
            evs = kget("/events", {"series_ticker": st, "status": "open", "with_nested_markets": "true", "limit": 50}).get("events") or []
        except Exception:
            continue
        for e in evs:
            cl = [c for c in ((_dt(m.get("close_time")) or _dt(m.get("expected_expiration_time"))) for m in e.get("markets") or []) if c]
            if cl and e.get("event_ticker"):
                found[e["event_ticker"]] = _iso(min(cl))
    S["ks_pos"] = 0 if pos + 25 >= len(L) else pos + 25
    for k in [k for k, v in found.items() if not (lo <= _dt(v) <= hi)]:
        found.pop(k)
    return sorted(found, key=lambda k: found[k])[:40]


def _kp(m, k):   # Kalshi prices: integer cents, or the newer *_dollars strings
    v = _f(m.get(k + "_dollars"))
    if v is not None:
        return v * 100
    v = _f(m.get(k))
    return v


def kalshi_event(tk, now):
    j = kget("/events/" + tk, {"with_nested_markets": "true"})
    e = j.get("event") or {}
    mk_raw = j.get("markets") or e.get("markets") or []
    title = e.get("title") or ""
    st_ = (e.get("sub_title") or "").strip()
    if st_ and not set(re.findall(r"\w+", st_.lower())) <= set(re.findall(r"\w+", title.lower())) and len(st_) < 40 and not re.search(r"\bweek ending\b", title, re.I):
        title += " — " + st_
    mk, close = [], None
    for m in mk_raw:
        if m.get("status") not in (None, "active", "open", "initialized"):
            continue
        last = _kp(m, "last_price")
        bid, ask = _kp(m, "yes_bid"), _kp(m, "yes_ask")
        p = last if last else ((bid + ask) / 2 if bid is not None and ask else None)
        if p is None:
            continue
        prev = _kp(m, "previous_price")
        c = _dt(m.get("close_time")) or _dt(m.get("expected_expiration_time"))   # trading closes just before the release
        close = c if c and (close is None or c < close) else close
        mk.append({"lab": (m.get("yes_sub_title") or m.get("subtitle") or m.get("title") or "Yes")[:60], "p": p, "d24": (p - prev) if prev else 0,
                   "vol24": _f(m.get("volume_24h")) or 0, "vol": _f(m.get("volume")) or 0, "liq": (_f(m.get("liquidity_dollars")) or ((_f(m.get("liquidity")) or 0) / 100)),
                   "res": (m.get("rules_primary") or "")[:160]})
    if not mk or not close or not (now - timedelta(days=1) <= close <= now + timedelta(days=WINDOW_D)) or not classify(title):
        return None
    multi = len(mk) > 1
    if not multi and mk[0]["p"] < 50:
        m0 = mk[0]; mk = [{**m0, "lab": "No", "p": 100 - m0["p"], "d24": -m0["d24"]}]
    elif not multi:
        mk[0]["lab"] = "Yes"
    ladder = multi and all(re.match(r"(above|at least|over|more than|\d.*or (more|higher|above))", x["lab"], re.I) for x in mk)
    if ladder:   # cumulative strikes ("Above 0.3%"): the market's median — the highest strike still at 50% or more
        ge = [x for x in mk if x["p"] >= 50]
        lead = min(ge, key=lambda x: x["p"]) if ge else max(mk, key=lambda x: x["p"])
    else:
        lead = max(mk, key=lambda x: x["p"])
    return {"id": "ks:" + tk, "event": title[:120], "category": classify(title), "country": country(title), "release": _iso(close), "closed": False,
            "leader": lead["lab"], "p": lead["p"], "d1h_src": None, "d24_src": lead["d24"], "vol24": sum(x["vol24"] for x in mk), "vol": sum(x["vol"] for x in mk),
            "liq": sum(x["liq"] for x in mk), "source": "Kalshi", "url": "https://kalshi.com/markets/" + str(e.get("series_ticker") or tk).lower(),
            "res": lead["res"], "outs": sorted(mk, key=lambda x: -x["p"])[:4]}


# ---------------------------------------------------------------- history, scoring, ranking
def _push(hist, key, t, p):
    """Keep every point for 2 h (15-min / 1-h change), one per hour beyond that, 7 days."""
    h = hist.setdefault(key, [])
    if h and h[-1][0] == t:
        h[-1][1] = p
    else:
        h.append([t, p])
    cut2, cut7, out, last_hr = t - 120, t - 7 * 1440 - 60, [], None
    for tm, v in h:
        if tm < cut7:
            continue
        if tm < cut2:
            hr = tm // 60
            if hr == last_hr:
                continue
            last_hr = hr
        out.append([tm, v])
    hist[key] = out


def _ago(h, t, mins):
    best = None
    for tm, v in h:
        if tm <= t - mins:
            best = v
        else:
            break
    return best


def score(cards, now):
    vols = [math.log1p(c.get("vol24") or 0) for c in cards] or [0]
    mu = sum(vols) / len(vols); sd = (sum((v - mu) ** 2 for v in vols) / len(vols)) ** 0.5 or 1
    liqs = sorted(math.log1p(c.get("liq") or 0) for c in cards)
    for c in cards:
        z = (math.log1p(c.get("vol24") or 0) - mu) / sd
        lq = math.log1p(c.get("liq") or 0)
        lp = (sum(1 for x in liqs if x <= lq) / len(liqs)) if liqs else 0
        rel = _dt(c.get("release"))
        hrs = (rel - now).total_seconds() / 3600 if rel else 336
        urg = max(0.0, min(1.0, 1 - max(hrs, 0) / 336))
        chg = min(abs(c.get("d24") or 0) / 20, 1)
        c["score"] = round(100 * (0.4 * chg + 0.3 * max(0, min(1, (z + 2) / 4)) + 0.2 * lp + 0.1 * urg), 1)


def status(c, now, fails):
    if fails.get(c["source"], 0) >= 3:
        return "Stale"
    if c.get("closed"):
        return "Settled"
    rel = _dt(c.get("release"))
    if rel and -60 * 60 <= (now - rel).total_seconds() <= 0 and (rel - now).total_seconds() <= 3600:
        return "Live"
    if rel and rel < now:
        return "Settled"
    if c.get("score", 0) >= 55 or abs(c.get("d1h") or 0) >= 5:
        return "Trending"
    if abs(c.get("d24") or 0) >= 3 or c.get("score", 0) >= 35:
        return "Watch"
    return "Quiet"


def title_for(cards):
    live = [c for c in cards if c["status"] == "Live"]
    if live:
        return "LIVE: " + live[0]["event"], "live"
    moving = [c for c in cards if c["status"] != "Settled" and abs(c.get("d1h") or 0) >= 3]
    if len(moving) >= 3:
        return f"{len(moving)} Events Moving Now", "moving"
    tr = sorted([c for c in cards if c["status"] == "Trending"], key=lambda c: -c["score"])
    if tr and (len(tr) == 1 or tr[0]["score"] >= 1.5 * tr[1]["score"]):
        return "Trending: " + tr[0]["event"], "trending"
    return "Macro Watch · Next 14 Days", "quiet"


def analysis(c):
    d = c.get("d24") or 0
    mv = ("up %.1f pts" % d) if d > 0.5 else ("down %.1f pts" % -d) if d < -0.5 else "little changed"
    v = c.get("vol24") or 0
    vs = ("$%.1fM" % (v / 1e6)) if v >= 1e6 else ("$%.0fk" % (v / 1e3)) if v >= 1e3 else ("$%.0f" % v)
    rel = _dt(c.get("release"))
    when = rel.strftime("%b %-d") if rel else "the release"
    return f"{c['source']} prices “{c['leader']}” at {c['p']:.0f}%, {mv} in 24 h on {vs} traded; resolves around {when}."



# ---- release times and pre-release expectations (owner, Dec 12 2026: "once the event is out remove it from the tile, and
# Key events should show prediction expectation vs actual"). A card is tied to the desk's own indicator (same keys as the
# Macro page) and its official release time from DATA.release_cal (ET). The last odds seen before that time are frozen as
# the market's expectation; the card leaves the tile once the release time passes; the frozen expectation stays 3 days so
# Key events can set it against the actual. ----
MACRO_MAP = [("US", r"core pce", "us_core_pce"), ("US", r"\bpce\b", "us_pce"), ("US", r"core cpi|core inflation", "us_core_cpi"), ("US", r"\bcpi\b|inflation", "us_cpi"),
             ("US", r"\bppi\b", "us_ppi"), ("US", r"jobless claims|initial claims", "us_claims"), ("US", r"unemployment", "us_ur"), ("US", r"payroll|\bnfp\b|jobs report", "us_nfp"),
             ("US", r"retail sales", "us_retail"), ("US", r"\bgdp\b", "us_gdp"), ("US", r"\bfed\b|fomc|federal reserve", "us_policy"),
             ("CA", r"cpi-?trim|trimmed", "ca_trim"), ("CA", r"cpi-?median|median cpi", "ca_median"), ("CA", r"\bcpi\b|inflation", "ca_cpi"), ("CA", r"unemployment", "ca_ur"),
             ("CA", r"employment change|jobs", "ca_emp"), ("CA", r"\bgdp\b", "ca_gdp"), ("CA", r"bank of canada|\bboc\b", "ca_policy")]
YY = re.compile(r"\b(yoy|y/y|annual|year[- ]over[- ]year|12[- ]month)\b", re.I)
MM = re.compile(r"\b(mom|m/m|monthly|month[- ]over[- ]month)\b", re.I)


def macro_key(c, measures):
    ev = c.get("event") or ""
    for cc, rx, k in MACRO_MAP:
        if cc == c.get("country") and re.search(rx, ev, re.I):
            m = measures.get(k, "")
            if (m == "y/y" and MM.search(ev)) or (m == "m/m" and YY.search(ev)):
                return None   # a different measure from the desk's reading
            return k
    return None


def release_at(c, cal):
    """Official release time (UTC) from the desk calendar: the scheduled date within ±1.5 days of the market's own date."""
    k = c.get("macro")
    if not k or not cal or not cal.get(k):
        return None
    try:
        ref = datetime.fromisoformat(str(c.get("release")).replace("Z", "+00:00"))
    except Exception:
        return None
    best = None
    for d in cal[k].get("dates") or []:
        try:
            t = datetime.fromisoformat(d).replace(tzinfo=ET).astimezone(timezone.utc)
        except Exception:
            continue
        gap = abs((t - ref).total_seconds())
        if gap <= 1.5 * 86400 and (best is None or gap < best[0]):
            best = (gap, t)
    return best[1] if best else None


def _plausible(leader, M):
    """The market's numbers must sit on the same scale as the desk's reading (e.g. a monthly 0.0% threshold is not a yearly 3.8% reading)."""
    try:
        v = float(M.get("value"))
    except Exception:
        return False
    n = [float(x) for x in re.findall(r"-?\d+(?:\.\d+)?", str(leader).replace(",", ""))]
    if not n:
        return False
    x = n[0] / 1000 if M.get("unit") == "K" and abs(n[0]) >= 1000 and abs(v) < 1000 else n[0]
    return abs(x - v) <= max(3.0, abs(v) * 0.6)


def expectations(S, cards, now, D):
    D = D or {}
    cal = D.get("release_cal") or {}
    measures = {m.get("key"): m.get("measure") or "" for m in (D.get("macro") or []) if isinstance(m, dict)}
    MS = {m.get("key"): m for m in (D.get("macro") or []) if isinstance(m, dict)}
    E = S.setdefault("exp", {})
    for c in cards:
        c["macro"] = macro_key(c, measures)
        if c["macro"] and c.get("category") != "Rates" and not _plausible(c.get("leader"), MS.get(c["macro"]) or {}):
            c["macro"] = None
        t = release_at(c, cal)
        if t is None and c["id"].startswith("ks:") and c.get("macro"):
            try:   # Kalshi closes trading at the release
                t = datetime.fromisoformat(str(c.get("release")).replace("Z", "+00:00"))
            except Exception:
                t = None
        c["rel_at"] = _iso(t) if t else None
        if not c.get("macro") and now < (t or now + timedelta(days=1)):
            E.pop(c["id"], None)   # no longer tied to a desk reading: drop any earlier expectation
        if t and now < t and c.get("macro"):
            E[c["id"]] = {"macro": c["macro"], "event": c["event"][:90], "country": c.get("country"), "category": c.get("category"),
                          "leader": c["leader"], "p": round(c["p"], 1), "source": c["source"], "rel_at": c["rel_at"], "at": _iso(now)}
    cut = now - timedelta(days=4)
    S["exp"] = {k: v for k, v in E.items() if datetime.fromisoformat(v["rel_at"].replace("Z", "+00:00")) >= cut}

def cycle(S, now=None, D=None):
    """One refresh: rediscover every 30 min, re-price every tracked event, update history/score/rank/log. Mutates S."""
    now = now or _now(); t_min = int(now.timestamp() // 60); t0 = time.time()
    S.setdefault("hist", {}); S.setdefault("fails", {}); S.setdefault("log", []); S.setdefault("an", {}); S.setdefault("sel", {"pm": [], "ks": []})
    if S.get("ks_pos"):   # still walking the Kalshi series list: one more slice this cycle
        try:
            S["sel"]["ks"] = kalshi_discover(now, S)
        except Exception as e:
            print("  discover ks", type(e).__name__)
    if time.time() - (S.get("disc_at") or 0) > DISC_EVERY or not (S["sel"]["pm"] or S["sel"]["ks"]):
        for src, fn in (("pm", poly_discover), ("ks", lambda n: kalshi_discover(n, S))):
            try:
                S["sel"][src] = fn(now)
            except Exception as e:
                print("  discover", src, type(e).__name__, str(e)[:120])
        S["disc_at"] = time.time()
    cards, ok = [], {"Polymarket": 0, "Kalshi": 0}
    prev = {c["id"]: c for c in S.get("cards") or []}
    for src, ids, fn in (("Polymarket", S["sel"]["pm"], poly_event), ("Kalshi", S["sel"]["ks"], lambda tk: kalshi_event(tk, now))):
        for i in ids:
            if time.time() - t0 > BUDGET:
                if ("pm:" if src == "Polymarket" else "ks:") + i in prev:
                    cards.append(prev[("pm:" if src == "Polymarket" else "ks:") + i])
                continue
            try:
                c = fn(i)
                ok[src] += 1
                if c:
                    cards.append(c)
            except Exception as e:
                old = prev.get(("pm:" if src == "Polymarket" else "ks:") + i)
                if old:
                    cards.append(old)
    for src in ok:
        S["fails"][src] = 0 if ok[src] else S["fails"].get(src, 0) + 1
    for c in cards:
        key = c["id"] + "|" + c["leader"]
        if c.get("updated") and prev.get(c["id"]) is c:
            continue   # carried over unchanged (budget or fetch failure)
        h = S["hist"].get(key, [])
        old_p = h[-1][1] if h else None
        _push(S["hist"], key, t_min, round(c["p"], 2))
        h = S["hist"][key]
        a15, a60, a24 = _ago(h, t_min, 15), _ago(h, t_min, 60), _ago(h, t_min, 1440)
        c["d15"] = round(c["p"] - a15, 1) if a15 is not None else 0.0
        c["d1h"] = round(c["p"] - a60, 1) if a60 is not None else round(c.get("d1h_src") or 0, 1)
        c["d24"] = round(c["p"] - a24, 1) if a24 is not None else round(c.get("d24_src") or 0, 1)
        c["spark"] = [[tm, v] for tm, v in h if tm >= t_min - 7 * 1440][::1]
        c["updated"] = _iso(now)
        reason = "new event" if old_p is None else ("leader changed" if prev.get(c["id"]) and prev[c["id"]].get("leader") != c["leader"] else "poll")
        if old_p is None or abs(c["p"] - old_p) >= 1 or reason == "leader changed":
            S["log"].append({"t": _iso(now), "id": c["id"], "event": c["event"][:80], "old": old_p, "new": round(c["p"], 1), "vol24": round(c.get("vol24") or 0),
                             "source": c["source"], "reason": reason})
    S["log"] = S["log"][-300:]
    live_keys = {c["id"] + "|" + c["leader"] for c in cards} | {c["id"] + "|" + o["lab"] for c in cards for o in c.get("outs", [])}
    S["hist"] = {k: v for k, v in S["hist"].items() if k in live_keys or (v and v[-1][0] >= t_min - 1440)}
    try:
        expectations(S, cards, now, D)
    except Exception as e:   # never lets the calendar tie-in stop the odds
        print("[pred] expectations:", type(e).__name__, e)
    score(cards, now)
    for c in cards:
        c["status"] = status(c, now, S["fails"])
        c["bucket"] = {"Live": "Live", "Trending": "Trending", "Settled": "Settled", "Stale": "Upcoming"}.get(c["status"], "Upcoming")
    order = {"Live": 0, "Trending": 1, "Upcoming": 2, "Settled": 3}
    cards.sort(key=lambda c: (order[c["bucket"]], -c["score"]))
    top3 = [c["id"] for c in cards if c["bucket"] != "Settled"][:3]
    for c in cards:   # written analysis only when the odds move > 3 pts or the card enters the top three
        a = S["an"].get(c["id"])
        if not a or abs(c["p"] - a["p"]) > 3 or (c["id"] in top3 and c["id"] not in (S.get("top3") or [])):
            S["an"][c["id"]] = {"p": round(c["p"], 1), "txt": analysis(c), "t": _iso(now)}
        c["analysis"] = S["an"][c["id"]]["txt"]
    S["an"] = {k: v for k, v in S["an"].items() if any(c["id"] == k for c in cards)}
    S["top3"] = top3
    S["title"], S["title_kind"] = title_for(cards)
    S["cards"] = cards[:30]
    S["at"] = _iso(now)
    return S


def _out(c):   # the print is out: the card leaves the tile (its frozen expectation stays in "exp")
    try:
        return bool(c.get("rel_at")) and datetime.fromisoformat(c["rel_at"].replace("Z", "+00:00")) <= datetime.now(timezone.utc)
    except Exception:
        return False


def public(S):
    keep = ("id", "event", "category", "country", "release", "leader", "p", "d15", "d1h", "d24", "vol24", "vol", "liq", "source", "url", "res",
            "updated", "spark", "status", "score", "bucket", "analysis", "macro", "rel_at")   # outcome ladders stay in the state file (live.json stays light)
    return {"at": S.get("at"), "title": S.get("title"), "title_kind": S.get("title_kind"), "trending": S.get("top3") or [],
            "cards": [{k: c.get(k) for k in keep} for c in S.get("cards") or [] if not _out(c)], "log": (S.get("log") or [])[-60:],
            "exp": sorted((S.get("exp") or {}).values(), key=lambda v: v["rel_at"]),
            "fails": S.get("fails") or {}, "note": "Odds are market-implied probabilities, not guarantees."}


def state(S):
    return {k: S.get(k) for k in ("hist", "fails", "log", "an", "sel", "disc_at", "top3", "cards", "title", "title_kind", "at", "ks_series", "ks_series_at", "ks_pos", "ks_found", "exp")}


if __name__ == "__main__":   # standalone passes (probe workflow): walks the whole Kalshi series list once
    S = cycle({})
    while S.get("ks_pos"):
        S = cycle(S)
    P = public(S)
    print(json.dumps({"title": P["title"], "n": len(P["cards"]), "fails": P["fails"], "kalshi_series": len(S.get("ks_series") or []),
                      "cards": [{k: c[k] for k in ("event", "source", "leader", "p", "d24", "release", "status", "score")} for c in P["cards"]]}, indent=1))

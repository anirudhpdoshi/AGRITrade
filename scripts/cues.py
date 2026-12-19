#!/usr/bin/env python3
"""Price cues for the Intelligence desk (owner, Nov 27 2026): what moved the agri complex, flowed through the universe.

For every market in the universe (soybeans, meal, oil, corn, wheat, WTI, Brent, natural gas, gold, silver, copper, S&P 500, USD/CAD, dollar index):
  * moves      1-day / 1-week (5 sessions) / 1-month (21 sessions) from Yahoo daily bars (the current session's bar
               is included while it trades)
  * levels     20/50/100/200-day moving averages, 20-day high/low, where price sits against each
  * inflection the swing highs/lows (zig-zag pivots) where a substantial rise or drop began, with the move since
  * cues       headlines from top agri and market sources (Google News RSS restricted to those outlets), tagged
               to a driver (China demand, export sales, USDA/WASDE, South America weather, biofuel policy, crude,
               dollar, Black Sea, fund positioning, trade policy...) and to every market that driver moves.
               "Pre-market" = published since the previous CBOT settlement (2:20 pm ET).
Headline tone and driver tags are RULE-BASED keyword inference and are labelled as such; prices are as published.
Writes cues.json to the orphan branch `cues` (read by cues-ui.js). Run: python scripts/cues.py [--dry-run]
"""
import json, os, re, subprocess, sys, time
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from urllib.parse import quote_plus, urlparse
from zoneinfo import ZoneInfo

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import ud_common as UDC
import facts as FACTS

ROOT = str(UDC.ROOT)
WT = os.path.join(ROOT, ".cues-wt")
BRANCH = "cues"
ETZ = ZoneInfo("America/Toronto")
UA = {"User-Agent": "Mozilla/5.0 (AGRITrade desk price cues; contact via repository)"}

# key: (yahoo symbol, name, unit, decimals, divisor, zig-zag threshold %, google-news query)
U = {
    "soybeans": ("ZS=F", "Soybeans", "$/bu", 4, 100, 4.0, "soybeans OR soybean futures OR soybean cargoes OR soybean purchases"),
    "soymeal": ("ZM=F", "Soybean meal", "$/st", 1, 1, 5.0, '"soybean meal" OR soymeal'),
    "soyoil": ("ZL=F", "Soybean oil", "¢/lb", 2, 1, 6.0, '"soybean oil" OR soyoil OR biofuel'),
    "corn": ("ZC=F", "Corn", "$/bu", 4, 100, 4.0, "corn futures OR corn prices OR corn exports"),
    "wheat": ("ZW=F", "Wheat", "$/bu", 4, 100, 5.0, "wheat futures OR wheat prices OR wheat exports OR wheat tender OR wheat purchase"),
    "wti": ("CL=F", "WTI crude", "$/bbl", 2, 1, 7.0, "crude oil prices OR OPEC"),
    "usdcad": ("CAD=X", "USD/CAD", "", 4, 1, 1.5, "Canadian dollar OR loonie"),
    "dxy": ("DX-Y.NYB", "US dollar index", "", 2, 1, 1.5, '"dollar index" OR "U.S. dollar"'),
    "brent": ("BZ=F", "Brent crude", "$/bbl", 2, 1, 7.0, "Brent crude"),
    "natgas": ("NG=F", "Natural gas", "$/MMBtu", 3, 1, 12.0, '"natural gas" prices OR LNG'),
    "gold": ("GC=F", "Gold", "$/oz", 1, 1, 4.0, "gold prices OR bullion"),
    "silver": ("SI=F", "Silver", "$/oz", 3, 1, 7.0, "silver prices"),
    "copper": ("HG=F", "Copper", "$/lb", 4, 1, 6.0, "copper prices"),
    "spx": ("^GSPC", "S&P 500", "", 2, 1, 4.0, '"S&P 500" OR "Wall Street" stocks'),
}
SITES = [  # top public sources for the grain and oilseed complex
    ["reuters.com", "bloomberg.com", "wsj.com", "ft.com", "cnbc.com", "marketwatch.com", "barchart.com", "nasdaq.com"],
    ["brownfieldagnews.com", "farmprogress.com", "agweb.com", "dtnpf.com", "agriculture.com", "producer.com", "grainews.ca",
     "farms.com", "farmdocdaily.illinois.edu", "usda.gov", "agri-pulse.com", "successful-farming.com", "world-grain.com", "feedstuffs.com"],
]
DRIVERS = [  # id, label, regex, markets it moves
    ("china", "China demand", r"\bchin(a|ese)\b|beijing|sinograin|cofco", ["soybeans", "soymeal", "soyoil", "corn", "wheat"]),
    ("tender", "Import tenders & state buying", r"\btenders?\b|gasc|mostakbal|state buyers?|sinograin|cofco|g2g|government-to-government|(bought|buys|purchas\w*|booked) .{0,40}(tonnes|tons|cargoes)|panamax|cargoes", ["wheat", "corn", "soybeans", "soymeal"]),
    ("exports", "US export sales / flash sales", r"exports?\b|export sales|export inspections|flash sale|private exporters|shipments|export demand", ["soybeans", "soymeal", "corn", "wheat"]),
    ("usda", "USDA reports (WASDE, crop progress)", r"\bwasde\b|usda (report|estimate|forecast)|crop progress|supply and demand|ending stocks|acreage report|grain stocks", ["soybeans", "soymeal", "soyoil", "corn", "wheat"]),
    ("samerica", "South America weather & crop", r"brazil|argentin|south americ|mato grosso|safrinha|la ni[nñ]a|el ni[nñ]o|paraguay", ["soybeans", "soymeal", "soyoil", "corn"]),
    ("weather", "North America weather", r"drought|rainfall|\brain\b|frost|heat wave|dry weather|winter wheat condition|snow", ["corn", "soybeans", "wheat"]),
    ("biofuel", "Biofuel policy (RVO, 45Z, blending)", r"biofuel|biodiesel|renewable diesel|\brvo\b|renewable fuel|45z|\bepa\b|ethanol|blend", ["soyoil", "soybeans", "corn"]),
    ("energy", "Crude & energy", r"\bcrude\b|opec|brent|\bwti\b|energy prices|oil prices", ["wti", "brent", "soyoil", "corn", "usdcad"]),
    ("dollar", "US dollar & FX", r"\bdollar\b|currenc|\breal\b|\bpeso\b|loonie|\bfx\b", ["dxy", "usdcad", "soybeans", "corn", "wheat"]),
    ("blacksea", "Black Sea (Russia / Ukraine)", r"russia|ukrain|black sea|odes+a|kremlin|grain corridor", ["wheat", "corn", "soyoil", "wti"]),
    ("funds", "Fund positioning & technicals", r"\bfunds?\b|short[- ]covering|speculat|\bcftc\b|commitments of traders|managed money|technical|chart|moving average", ["soybeans", "soymeal", "soyoil", "corn", "wheat"]),
    ("trade", "Trade policy & tariffs", r"tariff|trade (deal|war|talks|agreement|truce)|section 301|retaliat|sanction", ["soybeans", "corn", "wheat", "usdcad", "dxy"]),
    ("crush", "Crush & meal/oil demand", r"\bcrush|\bnopa\b|processing|soy(bean)? meal demand|oil share", ["soymeal", "soyoil", "soybeans"]),
    ("harvest", "Harvest / planting progress", r"harvest|planting|seeding|\byield", ["corn", "soybeans", "wheat"]),
    ("logistics", "Logistics (barge, rail, ports)", r"barge|mississippi|\brail\b|\bport\b|freight|strike|shipping lane", ["soybeans", "corn", "wheat"]),
    ("metals", "Metals demand & safe haven", r"\bgold\b|silver|copper|bullion|safe[- ]haven|precious metal|central bank buying", ["gold", "silver", "copper"]),
    ("gas", "Natural gas & LNG", r"natural gas|\blng\b|henry hub|storage (build|draw)|heating demand", ["natgas"]),
    ("macro", "Macro risk (Fed, equities)", r"federal reserve|\bfed\b|interest rate|inflation|stocks? (rall|fell|slid)|wall street|recession", ["dxy", "usdcad", "wti", "gold", "silver", "copper", "spx"]),
]
JUNK = r"price history|dividend|stocks? to buy|stock picks|swap .* futures|price idx|specifications|volatility & greeks|options? prices|historical (data|prices)|steps to|how to |podcast|recipe|purple corn|quiz|webinar|obituar"
BULL = r"rall(y|ies|ied)|surg|soar|jump|climb|gain|higher|\brises?\b|\brose\b|rebound|strong|tight|\bbuy|purchas|bullish|spike|advance|firm"
BEAR = r"\bslip|\bfall|\bfell\b|drop|slump|plung|slid|slide|lower|declin|weak|cancel|\bloss|pressure|glut|ample|bearish|retreat|tumbl|sink|sank|ease[sd]?\b"


def now():
    return datetime.now(timezone.utc)


def last_settle(t, M=None):
    """Previous CBOT settlement (2:20 pm ET). Uses the soybean bar dates when present, so holidays are skipped."""
    e = t.astimezone(ETZ)
    sb = (M or {}).get("soybeans")
    if sb:
        d = sb["prev_date"] if sb["date"] == e.strftime("%Y-%m-%d") else sb["date"]
        return datetime.fromisoformat(d + "T14:20:00").replace(tzinfo=ETZ).astimezone(timezone.utc)
    s = e.replace(hour=14, minute=20, second=0, microsecond=0)
    if e < s:
        s -= timedelta(days=1)
    while s.weekday() >= 5:
        s -= timedelta(days=1)
    return s.astimezone(timezone.utc)


# ------------------------------------------------------------------ prices
def bars(sym, div):
    h = UDC.yf().Ticker(sym).history(period="14mo", interval="1d", auto_adjust=False)["Close"].dropna()
    return [[d.strftime("%Y-%m-%d"), float(v) / div] for d, v in h.items() if float(v) == float(v) and float(v) > 0]


BARS = {}


def pct(a, b):
    return round((a / b - 1) * 100, 2) if b else None


def ema(px, n):
    """Exponential moving average, seeded with the simple average of the first n closes (same as ma-core.js)."""
    e = sum(px[:n]) / n
    k = 2 / (n + 1)
    for v in px[n:]:
        e += k * (v - e)
    return e


def zigzag(d, th):
    """Pivots where a move of at least th% began. d: [[date, px]] ascending. The last pivot's move runs to the latest close."""
    if len(d) < 3:
        return []
    piv, trend, hi, lo = [], 0, 0, 0
    for i in range(1, len(d)):
        px = d[i][1]
        if px > d[hi][1]:
            hi = i
        if px < d[lo][1]:
            lo = i
        if trend >= 0 and pct(px, d[hi][1]) <= -th and (trend == 1 or hi < i):
            piv.append((hi, "high")); trend, lo = -1, i
        elif trend <= 0 and pct(px, d[lo][1]) >= th and (trend == -1 or lo < i):
            piv.append((lo, "low")); trend, hi = 1, i
    out = []
    for k, (i, kind) in enumerate(piv):
        j = piv[k + 1][0] if k + 1 < len(piv) else len(d) - 1
        out.append({"d": d[i][0], "px": d[i][1], "kind": kind, "to": d[j][0], "to_px": d[j][1], "move": pct(d[j][1], d[i][1]), "open": k + 1 == len(piv)})
    return out


def market(key):
    sym, name, unit, dec, div, th, _ = U[key]
    d = bars(sym, div)
    if sym.endswith("=F"):   # the continuous series jumps at every roll: use the contract Yahoo's front month points to now
        try:
            from history import front_contract   # the same contract the desk's tiles and charts price
            und = front_contract(key, sym)
            d2 = bars(und, div) if und else []
            if len(d2) >= 30:
                d, sym = d2, und
        except Exception as e:
            print(f"  {key}: contract lookup failed ({str(e)[:60]}), using continuous")
    BARS[key] = d
    if len(d) < 30:
        raise ValueError("too few bars")
    px = [v for _, v in d]
    last = px[-1]

    def back(n):
        return pct(last, px[-1 - n]) if len(px) > n else None

    ma = {str(n): round(ema(px, n), dec) for n in (20, 50, 100, 200) if len(px) >= n}   # EMAs, the desk standard (ma-core.js)
    hi20, lo20 = max(px[-20:]), min(px[-20:])
    piv = zigzag(d[-130:], th)[-4:]
    for p in piv:
        p["px"], p["to_px"] = round(p["px"], dec), round(p["to_px"], dec)
    day_abs = round(last - px[-2], dec)
    big = [{"d": d[i][0], "chg": pct(px[i], px[i - 1])} for i in range(max(1, len(px) - 22), len(px)) if abs(pct(px[i], px[i - 1]) or 0) >= th / 2]
    return {"name": name, "sym": sym, "unit": unit, "dec": dec, "last": round(last, dec), "date": d[-1][0], "prev": round(px[-2], dec), "prev_date": d[-2][0],
            "chg": day_abs, "d1": back(1), "w1": back(5), "m1": back(21), "ma": ma,
            "above": {k: last > v for k, v in ma.items()}, "hi20": round(hi20, dec), "lo20": round(lo20, dec),
            "hi52": round(max(px[-252:]), dec), "lo52": round(min(px[-252:]), dec), "pivots": piv, "big_days": big[-6:], "th": th}


# ------------------------------------------------------------------ headlines
def rss(S, q, days):
    url = f"https://news.google.com/rss/search?q={quote_plus(q + f' when:{days}d')}&hl=en-US&gl=US&ceid=US:en"
    for i in range(3):
        r = S.get(url, headers=UA, timeout=30)
        if r.status_code == 429:
            time.sleep(8 * (i + 1)); continue
        r.raise_for_status(); break
    else:
        r.raise_for_status()
    out = []
    for it in ET.fromstring(r.content).iter("item"):
        title, link = (it.findtext("title") or "").strip(), it.findtext("link") or ""
        src = it.find("source")
        pub = (src.text or "").strip() if src is not None else ""
        dom = urlparse(src.get("url")).netloc.replace("www.", "") if src is not None and src.get("url") else ""
        if pub and title.endswith(" - " + pub):
            title = title[: -len(" - " + pub)]
        try:
            ts = parsedate_to_datetime(it.findtext("pubDate")).astimezone(timezone.utc)
        except Exception:
            continue
        out.append({"ts": ts.isoformat(timespec="seconds"), "title": title, "url": link, "outlet": pub or dom, "domain": dom})
    return out


def tag(h):
    t = h["title"].lower()
    drv = [x[0] for x in DRIVERS if re.search(x[2], t)]
    b, s = len(re.findall(BULL, t)), len(re.findall(BEAR, t))
    tone = "up" if b > s else "down" if s > b else ""
    mk = set()
    for k, v in U.items():
        if re.search(r"\b(" + {"soybeans": r"soy(bean)?s?\b(?! (meal|oil))", "soymeal": r"(soy(bean)? ?meal|soymeal|meal\b)", "soyoil": r"(soy(bean)? ?oil|soyoil)",
                                "corn": "corn|maize", "wheat": "wheat", "wti": "crude|opec|brent|wti",
                                "usdcad": "loonie|canadian dollar|usd/cad", "dxy": "dollar index|u\\.s\\. dollar|greenback", "brent": "brent|crude|opec",
                                "natgas": "natural gas|lng|nat-gas", "gold": "gold|bullion", "silver": "silver", "copper": "copper", "spx": "s&p 500|s&p|wall street|u\\.s\\. stocks|us stocks|dow jones|nasdaq"}[k] + r")", t):
            mk.add(k)
    ag = bool(re.search(r"grain|crop|farm|agri|oilseed|soy|corn|wheat|canola|food|fertili|livestock|harvest|planting", t))
    h.update({"drivers": drv, "tone": tone, "markets": sorted(mk), "ag": ag})
    return h


# state tenders and Black Sea shipping are reported first by trade and regional outlets (owner, Nov 30 2026)
TENDER_SITES = ["world-grain.com", "agricensus.com", "hellenicshippingnews.com", "dawn.com", "brecorder.com", "thedailystar.net", "tbsnews.net",
                "ukragroconsult.com", "apk-inform.com", "interfax.com", "ukrinform.net", "kyivindependent.com", "agroportal.ua", "grainews.ca"]
TENDER_Q = ['wheat tender OR "wheat purchase" OR "tonnes of wheat"', '"Black Sea" grain OR Odesa port OR "grain corridor"', 'soybean purchase OR "tonnes of soybeans" OR "corn tender"']


def headlines(S, errs):
    seen, out = {}, []
    for key, spec in U.items():
        for grp in SITES:
            q = "(" + spec[6] + ") (" + " OR ".join("site:" + s for s in grp) + ")"
            for days in (2, 30):
                try:
                    for h in rss(S, q, days):
                        k = re.sub(r"\W+", "", h["title"].lower())[:90]
                        if k and k not in seen:
                            seen[k] = 1; out.append(tag(h))
                except Exception as e:
                    errs["news:" + key] = str(e)[:120]
                time.sleep(1.2)
    for q0 in TENDER_Q:
        q = "(" + q0 + ") (" + " OR ".join("site:" + x for x in TENDER_SITES) + ")"
        try:
            for h in rss(S, q, 3):
                k = re.sub(r"\W+", "", h["title"].lower())[:90]
                if k and k not in seen:
                    seen[k] = 1; out.append(tag(h))
        except Exception as e:
            errs["news:tenders"] = str(e)[:120]
        time.sleep(1.2)
    out = [h for h in out if (h["drivers"] or h["markets"]) and not re.search(JUNK, h["title"].lower())]
    out.sort(key=lambda h: h["ts"], reverse=True)
    return out


# ------------------------------------------------------------------ flow: drivers -> markets per horizon
def flow(M, H, t):
    settle = last_settle(t, M)
    win = {"pre": settle, "day": t - timedelta(hours=30), "week": t - timedelta(days=7), "month": t - timedelta(days=31)}
    lab = {x[0]: x[1] for x in DRIVERS}
    DM = {x[0]: x[3] for x in DRIVERS}
    IX = {id(h): i for i, h in enumerate(H)}
    res = {}
    AG = {"soybeans", "soymeal", "soyoil", "corn", "wheat"}
    for k in M:
        res[k] = {}
        for w, since in win.items():
            items = [h for h in H if datetime.fromisoformat(h["ts"]) >= since and
                     (k in h["markets"] or (not set(h["markets"]) & AG and any(k in DM[dv] for dv in h["drivers"]) and (k not in AG or h["ag"])))]
            items.sort(key=lambda h: (k not in h["markets"], -datetime.fromisoformat(h["ts"]).timestamp()))
            cnt = {}
            for h in items:
                for dv in h["drivers"]:
                    if k in DM[dv]:
                        c = cnt.setdefault(dv, {"id": dv, "label": lab[dv], "n": 0, "up": 0, "down": 0})
                        c["n"] += 1
                        if h["tone"]:
                            c[h["tone"]] += 1
            res[k][w] = {"n": len(items), "drivers": sorted(cnt.values(), key=lambda c: -c["n"])[:5], "heads": [IX[id(h)] for h in items[:12]]}
    return res, settle


DATAQ = r"(\d[\d,.]*\s*(%|bcf|mmt|mt\b|tonnes|bushels|bu\b|barrels|bbl|million|billion|cents|¢)).*|.*(eia|usda|wasde|cftc|nopa|statcan|cgc|ams|fas|opec|api)\b.*\d"
FUND = {"tender", "china", "exports", "usda", "samerica", "weather", "biofuel", "energy", "blacksea", "trade", "crush", "harvest", "logistics", "metals", "gas"}


def why(M, H, t):
    """Best-supported reason for each market's move in the last ~30 h, per direction. Score: explicit mention, fundamental
    driver, tone agreeing with the direction, recency. Nothing below the bar is shown - an unexplained move stays unexplained."""
    AG = {"soybeans", "soymeal", "soyoil", "corn", "wheat"}
    DM = {x[0]: x[3] for x in DRIVERS}
    out = {}
    for k in M:
        res = {}
        # the session that made the move: from noon ET the day before the last bar (overnight + pre-market) to now
        since = datetime.fromisoformat(M[k]["prev_date"] + "T12:00:00").replace(tzinfo=ETZ).astimezone(timezone.utc)
        for dirn in ("up", "down"):
            sc = []
            for i, h in enumerate(H):
                ts = datetime.fromisoformat(h["ts"])
                if ts < since:
                    continue
                exp = k in h["markets"]
                rel = exp or (not set(h["markets"]) & AG and any(k in DM[dv] for dv in h["drivers"]) and (k not in AG or h["ag"]))
                if not rel:
                    continue
                if h.get("data"):   # an agency release for this market in this session always qualifies; its rule-based bias ranks it
                    b = (h.get("bias") or {}).get(k, "")
                    if exp:
                        sc.append((9 + (2 if b == dirn else -4 if b else 0), h["ts"], i))
                    continue
                s_ = (3 if exp else 0) + (2 if FUND & set(h["drivers"]) else 1 if h["drivers"] else 0)
                s_ += 2 if h["tone"] == dirn else -3 if h["tone"] else 0
                s_ += 2 if re.search(DATAQ, h["title"].lower()) else 0   # data-backed headline: a number from an agency
                s_ += 1 if (t - ts).total_seconds() < 6 * 3600 else 0
                if s_ >= 5 and (h["tone"] == dirn or FUND & set(h["drivers"])):
                    sc.append((s_, h["ts"], i))
            sc.sort(reverse=True)
            res[dirn] = [i for _, _, i in sc[:3]]
        out[k] = res
    return out


def breaks(M):
    """Pairs whose move today runs against their usual 90-day relationship (|corr| >= 0.35, both moves >= ~1 sigma)."""
    R = {}
    for k in M:
        d = BARS.get(k) or []
        R[k] = {d[i][0]: d[i][1] / d[i - 1][1] - 1 for i in range(max(1, len(d) - 91), len(d))}
    keys, out = list(M), []
    for a in range(len(keys)):
        for b in range(a + 1, len(keys)):
            x, y = keys[a], keys[b]
            if M[x]["date"] != M[y]["date"]:
                continue
            ds = sorted(set(R[x]) & set(R[y]))
            if len(ds) < 40 or ds[-1] != M[x]["date"]:
                continue
            hist = ds[:-1]
            X, Y = [R[x][d] for d in hist], [R[y][d] for d in hist]
            mx, my = sum(X) / len(X), sum(Y) / len(Y)
            sx = (sum((v - mx) ** 2 for v in X) / len(X)) ** .5
            sy = (sum((v - my) ** 2 for v in Y) / len(Y)) ** .5
            if not sx or not sy:
                continue
            rho = sum((X[i] - mx) * (Y[i] - my) for i in range(len(X))) / len(X) / sx / sy
            zx, zy = R[x][ds[-1]] / sx, R[y][ds[-1]] / sy
            if abs(rho) >= .35 and abs(zx) >= 1 and abs(zy) >= .75 and (zx * zy > 0) != (rho > 0):
                out.append({"a": x, "b": y, "rho": round(rho, 2), "a_chg": round(R[x][ds[-1]] * 100, 2), "b_chg": round(R[y][ds[-1]] * 100, 2),
                            "za": round(zx, 1), "zb": round(zy, 1), "date": ds[-1]})
    out.sort(key=lambda r: -abs(r["rho"]) * min(abs(r["za"]), abs(r["zb"])))
    return out[:8]


def main():
    t = now()
    errs, M = {}, {}
    for k in U:
        try:
            M[k] = market(k)
        except Exception as e:
            errs[k] = str(e)[:120]
    S = UDC.requests.Session()
    H = headlines(S, errs)
    for f in FACTS.collect(errs):   # the agencies' own numbers, ahead of any headline about them
        day = datetime.fromisoformat(f["ts"]).astimezone(ETZ).strftime("%Y-%m-%d")
        react = {}
        for k in f["markets"]:
            d = BARS.get(k) or []
            j = next((i for i in range(len(d) - 1, 0, -1) if d[i][0] == day), None)
            if j:
                react[k] = pct(d[j][1], d[j - 1][1])
        H.append({"ts": f["ts"], "title": f["title"], "url": f["url"], "outlet": f["src"], "domain": "", "drivers": f["drivers"], "tone": "",
                  "markets": f["markets"], "ag": True, "data": True, "bias": f["bias"], "key": f["key"], "react": react, "fid": f["id"]})
    H.sort(key=lambda h: h["ts"], reverse=True)
    F, settle = flow(M, H, t)
    W = why(M, H, t)
    used = sorted({i for k in F for w in F[k].values() for i in w["heads"]} | {i for k in W for v in W[k].values() for i in v} | {i for i, h in enumerate(H) if h.get("data") or datetime.fromisoformat(h["ts"]) >= t - timedelta(hours=36)})   # every headline of the last 36 h stays (Desk snapshot)
    remap = {o: n for n, o in enumerate(used)}
    for k in F:
        for w in F[k].values():
            w["heads"] = [remap[i] for i in w["heads"]]
    for k in W:
        for dn in W[k]:
            W[k][dn] = [remap[i] for i in W[k][dn]]
    H = [H[i] for i in used]
    for k, e in errs.items():
        print(f"! {k}: {e}")
    if not M:
        raise SystemExit("no market data")
    print(f"{len(M)} markets, {len(H)} tagged headlines")
    body = {"updated_at": t.isoformat(timespec="seconds"), "pre_since": settle.isoformat(timespec="seconds"), "markets": M, "flow": F, "why": W, "breaks": breaks(M),
            "heads": H, "drivers": [{"id": x[0], "label": x[1], "markets": x[3]} for x in DRIVERS], "errors": errs,
            "sources": {"prices": "Yahoo Finance daily bars (front-month continuous futures, FX)", "news": "Google News RSS limited to: " + ", ".join(s for g in SITES for s in g),
                        "method": "Driver tags and tone are rule-based keyword inference on headlines; inflections are zig-zag pivots on daily closes."}}
    if "--dry-run" in sys.argv:
        json.dump(body, open("/tmp/cues.json", "w"), indent=1); return
    publish(body)
    print("published cues.json to the cues branch")


def sh(*a, cwd=None, check=True):
    from gitretry import run as _run   # retries transient network errors on git push / fetch only
    return _run(a, cwd=cwd, check=check)


def publish(body):
    for k, v in (("user.name", "desk-cues-bot"), ("user.email", "41898282+github-actions[bot]@users.noreply.github.com")):
        sh("git", "config", k, v, cwd=ROOT)
    sh("rm", "-rf", WT, check=False); sh("git", "worktree", "prune", cwd=ROOT, check=False)
    exists = sh("git", "ls-remote", "--exit-code", "--heads", "origin", BRANCH, cwd=ROOT, check=False).returncode == 0
    if exists:
        sh("git", "fetch", "-q", "--depth", "1", "origin", f"{BRANCH}:refs/remotes/origin/{BRANCH}", cwd=ROOT, check=False)
        sh("git", "worktree", "add", "-f", "-B", BRANCH, WT, f"origin/{BRANCH}", cwd=ROOT)
    else:
        sh("git", "worktree", "add", "--detach", WT, cwd=ROOT)
        sh("git", "checkout", "-q", "--orphan", BRANCH, cwd=WT); sh("git", "rm", "-rfq", ".", cwd=WT, check=False)
    with open(os.path.join(WT, "cues.json"), "w", encoding="utf-8") as f:
        json.dump(body, f, separators=(",", ":"), ensure_ascii=False)
    sh("git", "add", "cues.json", cwd=WT)
    sh("git", "commit", "-q", *([] if not exists else ["--amend"]), "-m", "cues: " + body["updated_at"], cwd=WT)
    sh("git", "push", "-q", "-f", "origin", BRANCH, cwd=WT)


if __name__ == "__main__":
    main()

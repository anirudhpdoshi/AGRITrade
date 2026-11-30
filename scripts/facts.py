#!/usr/bin/env python3
"""Data-backed fundamentals for the price-cue engine (owner, Nov 29 2026): the actual numbers behind a move, straight
from the agency that publishes them, each compared with its own seasonal norm.

  EIA  Weekly Natural Gas Storage Report (ir.eia.gov/ngs/wngsr.json) — net change vs the 5-year average change for
       the same week (computed from EIA's own weekly history page), stocks vs the 5-year average
  EIA  Weekly Petroleum Status Report (ir.eia.gov/wpsr/table1.csv) — commercial crude, gasoline, distillate and fuel
       ethanol stocks; crude change vs the 5-year average change for the same week (EIA weekly history)
  USDA AMS  Grain export inspections (WA_GR101) — corn, soybeans, wheat: week vs prior week and year ago, and the
       marketing-year pace vs last year

Bias ("up"/"down" for a market) is a RULE: a draw bigger than normal / a build smaller than normal = supportive, and
the reverse = pressure; inspections are supportive only when the week beats both the prior week and a year ago. It is
labelled inference everywhere it is shown. Each fact carries the publisher's URL and the release time (ET).
Run alone to print what it finds: python scripts/facts.py
"""
import csv, io, re
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from zoneinfo import ZoneInfo

import requests

ETZ = ZoneInfo("America/Toronto")
UA = {"User-Agent": "Mozilla/5.0 (AGRITrade desk; contact via repository)"}
NG_JSON = "https://ir.eia.gov/ngs/wngsr.json"
NG_HIST = "https://www.eia.gov/dnav/ng/hist/nw2_epg0_swo_r48_bcfw.htm"
PET_T1 = "https://ir.eia.gov/wpsr/table1.csv"
CRUDE_HIST = "https://www.eia.gov/dnav/pet/hist/LeafHandler.ashx?n=PET&s=WCESTUS1&f=W"
INSP = "https://www.ams.usda.gov/mnreports/wa_gr101.txt"


def get(url):
    r = requests.get(url, headers=UA, timeout=45)
    r.raise_for_status()
    return r


def released(r, day=None, hh=10, mm=30):
    """Release time: the publication day (the server's Last-Modified date in ET, else the given day) at the scheduled time ET."""
    lm = r.headers.get("Last-Modified")
    if lm:
        try:
            day = parsedate_to_datetime(lm).astimezone(ETZ).date()
        except Exception:
            pass
    if day:
        return datetime(day.year, day.month, day.day, hh, mm, tzinfo=ETZ).astimezone(timezone.utc)
    return None


def weekly_hist(html):
    """EIA dnav weekly history table -> [(date, value)] ascending. Rows: 'YYYY-Mon' then pairs of 'MM/DD' end date and value."""
    cells = [re.sub(r"<[^>]+>|&nbsp;|,", "", c).strip() for c in re.findall(r"<td[^>]*>(.*?)</td>", html, re.S)]
    out, ym, i = [], None, 0
    while i < len(cells):
        c = cells[i]
        if re.match(r"^\d{4}-[A-Z][a-z]{2}$", c):
            ym = datetime.strptime(c, "%Y-%b")
        elif ym and re.match(r"^\d{2}/\d{2}$", c) and i + 1 < len(cells) and re.match(r"^-?\d+(\.\d+)?$", cells[i + 1]):
            mo, dd = int(c[:2]), int(c[3:])
            y = ym.year + (1 if mo < ym.month else 0)
            try:
                out.append((datetime(y, mo, dd).date(), float(cells[i + 1])))
            except ValueError:
                pass
            i += 1
        i += 1
    out.sort()
    return out


def norm_change(hist, end):
    """Average week-on-week change for the same week in the previous five years (weeks ending within ±3 days)."""
    idx = {d: n for n, (d, _) in enumerate(hist)}
    ch = []
    for k in range(1, 6):
        tgt = end.replace(year=end.year - k)
        best = min((d for d in idx if abs((d - tgt).days) <= 3), key=lambda d: abs((d - tgt).days), default=None)
        if best and idx[best] > 0:
            ch.append(hist[idx[best]][1] - hist[idx[best] - 1][1])
    return round(sum(ch) / len(ch), 1) if len(ch) >= 3 else None


def fmt(v, nd=0):
    s = f"{abs(v):,.{nd}f}"
    return ("+" if v > 0 else "−" if v < 0 else "") + s


def natgas():
    r = get(NG_JSON)
    j = r.json() if r.text[:1] != "﻿" else __import__("json").loads(r.text.lstrip("﻿"))
    s = next(x for x in j["series"] if "lower 48" in x["name"])
    c = s["calculated"]
    end = datetime.strptime(j["current_week"], "%Y-%m-%d").date()
    day = datetime.strptime(j["release_date"][:11], "%Y-%b-%d").date()
    net = c["net_change"]
    try:
        norm = norm_change(weekly_hist(get(NG_HIST).text), end)
    except Exception:
        norm = None
    bias = "" if norm is None else ("up" if net < norm - 3 else "down" if net > norm + 3 else "")
    t = f"U.S. natural gas storage {fmt(net)} Bcf, week ended {end:%b %-d}"
    t += (f" vs 5-yr avg {fmt(norm)} Bcf" if norm is not None else "") + f"; stocks {fmt(c['pct-chg_5yr-avg'], 1)}% vs 5-yr avg — EIA"
    return [{"id": f"eia-ng-{end}", "src": "EIA", "title": t, "ts": released(r, day).isoformat(timespec="seconds"), "url": "https://ir.eia.gov/ngs/ngs.html",
             "markets": ["natgas"], "bias": {"natgas": bias}, "drivers": ["gas"],
             "key": {"actual": net, "norm": norm, "unit": "Bcf", "level": s["data"][0][1], "vs5y_pct": c["pct-chg_5yr-avg"], "week": str(end)}}]


def petroleum():
    r = get(PET_T1)
    rows = list(csv.reader(io.StringIO(r.text.lstrip("﻿"))))
    hdr = rows[0]
    end = datetime.strptime(hdr[1], "%m/%d/%y").date()
    R = {row[0].strip(): row for row in rows[1:] if row}

    def diff(name):
        row = R.get(name)
        return float(row[3]) if row else None
    cr, gas, dist, eth = diff("Commercial (Excluding SPR)"), diff("Total Motor Gasoline"), diff("Distillate Fuel Oil"), diff("Fuel Ethanol")
    try:
        norm = norm_change([(d, v / 1000.0) for d, v in weekly_hist(get(CRUDE_HIST).text)], end)   # history is in thousand barrels
    except Exception:
        norm = None
    rel = released(r, end + timedelta(days=5)).isoformat(timespec="seconds")
    out = []
    if cr is not None:
        bias = "" if norm is None else ("up" if cr < norm - 0.5 else "down" if cr > norm + 0.5 else "")
        t = f"U.S. commercial crude stocks {fmt(cr, 1)}M bbl, week ended {end:%b %-d}" + (f" vs 5-yr avg {fmt(norm, 1)}M" if norm is not None else "")
        t += "".join(f"; {n} {fmt(v, 1)}M" for n, v in (("gasoline", gas), ("distillate", dist)) if v is not None) + " — EIA"
        out.append({"id": f"eia-crude-{end}", "src": "EIA", "title": t, "ts": rel, "url": "https://www.eia.gov/petroleum/supply/weekly/",
                    "markets": ["wti", "brent"], "bias": {"wti": bias, "brent": bias}, "drivers": ["energy"],
                    "key": {"actual": cr, "norm": norm, "unit": "M bbl", "gasoline": gas, "distillate": dist, "week": str(end)}})
    if eth is not None:
        out.append({"id": f"eia-eth-{end}", "src": "EIA", "title": f"U.S. fuel ethanol stocks {fmt(eth, 2)}M bbl, week ended {end:%b %-d} — EIA",
                    "ts": rel, "url": "https://www.eia.gov/petroleum/supply/weekly/", "markets": ["corn"], "bias": {"corn": ""}, "drivers": ["biofuel"],
                    "key": {"actual": eth, "unit": "M bbl", "week": str(end)}})
    return out


def inspections():
    r = get(INSP)
    txt = r.text
    m = re.search(r"(Mon|Tue|Wed|Thu|Fri)\s+(\w{3}) (\d{1,2}), (\d{4})", txt)
    day = datetime.strptime(" ".join(m.groups()[1:]), "%b %d %Y").date() if m else None
    w = re.search(r"WEEK ENDING (\w{3}) (\d{1,2}), (\d{4})", txt)
    end = datetime.strptime(" ".join(w.groups()), "%b %d %Y").date() if w else None
    out = []
    for name, key in (("CORN", "corn"), ("SOYBEANS", "soybeans"), ("WHEAT", "wheat")):
        row = re.search(r"^\s*" + name + r"\s+([\d,]+)\s+([\d,]+)\s+([\d,]+)\s+([\d,]+)\s+([\d,]+)", txt, re.M)
        if not row:
            continue
        cur, prev, yago, ytd, ytd0 = [int(x.replace(",", "")) for x in row.groups()]
        pace = round((ytd / ytd0 - 1) * 100) if ytd0 else None
        bias = "up" if cur > prev and cur > yago else "down" if cur < prev and cur < yago else ""
        t = f"U.S. {key} export inspections {cur / 1e6:.2f} MMT, week ended {end:%b %-d} (prior week {prev / 1e6:.2f}, year ago {yago / 1e6:.2f})"
        t += (f"; marketing year {ytd / 1e6:.1f} MMT, {'+' if pace >= 0 else '−'}{abs(pace)}% vs last year" if pace is not None else "") + " — USDA AMS"
        out.append({"id": f"ams-insp-{key}-{end}", "src": "USDA AMS", "title": t, "ts": released(r, day, 11, 0).isoformat(timespec="seconds"),
                    "url": INSP, "markets": [key] + (["soymeal", "soyoil"] if key == "soybeans" else []), "bias": {key: bias}, "drivers": ["exports"],
                    "key": {"actual": cur, "prior": prev, "year_ago": yago, "ytd": ytd, "ytd_prev": ytd0, "pace_pct": pace, "unit": "t", "week": str(end)}})
    return out


def collect(errs):
    out = []
    for name, fn in (("eia-natgas", natgas), ("eia-petroleum", petroleum), ("ams-inspections", inspections)):
        try:
            out += fn()
        except Exception as e:
            errs["facts:" + name] = str(e)[:140]
    try:   # USDA NASS weekly Crop Progress (condition + planting / harvest pace)
        import crop
        out += crop.facts(errs)
    except Exception as e:
        errs["facts:nass-crop"] = str(e)[:140]
    return out


if __name__ == "__main__":
    e = {}
    for f in collect(e):
        print(f["ts"], f["bias"], "|", f["title"])
    print(e)

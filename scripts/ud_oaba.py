"""Ontario Agri Business Association (OABA) — events and new publications for the Desk (owner, Dec 2 2026).

Source: OABA's public site, oaba.on.ca (robots.txt allows everything but /admin and /emergency):
  key-dates.php  every listed event: date or date range (or a year only), title, location, "More info" document.
  index.php      the same Key Dates box, and the Quick Links publications (annual report, studies, handbooks). Their
                 files are stored as /newsFiles/<unix time>--<name>, so the posting date is the file's own timestamp.
Read every 6 hours. Nothing is invented: an event the site gives only a year for stays undated; a past event drops off.
"""
import html as HTML
import re
from datetime import datetime, timedelta, timezone
from urllib.parse import urljoin

import ud_common as UDC
from ud_common import get, iso

BASE = "https://oaba.on.ca/"
MON = {m: i + 1 for i, m in enumerate(["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"])}
DRX = re.compile(r"^(%s)\s+(\d{1,2}),\s*(\d{4})(?:\s+to\s+(%s)\s+(\d{1,2}),\s*(\d{4}))?$" % ("|".join(MON), "|".join(MON)))
NOT_EVENT = re.compile(r"payment|e-transfer|credit card", re.I)


def _txt(s):
    s = re.sub(r"<br\s*/?>", "\n", s, flags=re.I)
    s = re.sub(r"<[^>]+>", " ", s)
    return re.sub(r"[ \t\r\xa0]+", " ", HTML.unescape(s)).strip()


def _date(s):
    m = DRX.match(re.sub(r"\s+", " ", s.strip()))
    if not m:
        return None
    a = "%s-%02d-%02d" % (m.group(3), MON[m.group(1)], int(m.group(2)))
    b = "%s-%02d-%02d" % (m.group(6), MON[m.group(4)], int(m.group(5))) if m.group(4) else a
    return a, b


def parse_key_dates(h):
    """key-dates.php: <h4> date </h4> <h4><b>title</b></h4> <h4>Location: … Contact: …</h4> <a …>More info...</a>"""
    out, date, cur = [], None, None
    for m in re.finditer(r"<h4[^>]*>(.*?)</h4>|<a[^>]*href=\"([^\"]+)\"[^>]*>\s*More info", h, flags=re.S | re.I):
        if m.group(2):
            if cur is not None and not cur.get("url"):
                cur["url"] = urljoin(BASE, m.group(2).strip())
            continue
        inner = m.group(1)
        if re.search(r"<b>", inner, re.I):
            t = _txt(inner)
            cur = {"title": t} if not NOT_EVENT.search(t) else None
            if cur is not None:
                cur["when"] = date
                out.append(cur)
            continue
        t = _txt(inner)
        if "Location:" in t:
            if cur is not None:
                loc = t.split("Location:", 1)[1].split("Contact:")[0].strip()
                if loc:
                    cur["loc"] = loc
            continue
        if t:
            date = t
    return out


def parse_home(h):
    """index.php: Key Dates box (<h4><span> date <br> <b>title</b> <br>Location: …) and Quick Links publications."""
    ev = []
    for m in re.finditer(r"<h4[^>]*>\s*<span>(.*?)</span>\s*</h4>\s*(?:<a[^>]*href=\"([^\"]+)\"[^>]*>\s*More info)?", h, flags=re.S | re.I):
        parts = [p.strip() for p in _txt(m.group(1)).split("\n") if p.strip()]
        if len(parts) < 2 or not (_date(parts[0]) or re.fullmatch(r"\d{4}", parts[0])):
            continue
        e = {"when": parts[0], "title": parts[1]}
        for p in parts[2:]:
            if p.startswith("Location:"):
                e["loc"] = p.split(":", 1)[1].strip()
        if m.group(2):
            e["url"] = urljoin(BASE, m.group(2).strip())
        if not NOT_EVENT.search(e["title"]):
            ev.append(e)
    docs = []
    for m in re.finditer(r"<b>([^<]{3,160})</b>\s*<br>\s*([^<]{0,240}?)\s*<br>\s*<a[^>]*href=\"(/?newsFiles/(\d{9,10})--[^\"]+)\"", h, flags=re.S | re.I):
        ts = int(m.group(4))
        docs.append({"title": _txt(m.group(1)), "note": _txt(m.group(2)), "url": urljoin(BASE, m.group(3)),
                     "posted": datetime.fromtimestamp(ts, timezone.utc).astimezone(UDC.TOR).date().isoformat()})
    return ev, docs


def oaba(D, N):
    meta = D["meta"]
    last = meta.get("oaba_checked")
    if last and UDC.NOW - datetime.fromisoformat(last) < timedelta(hours=6):
        print("  checked <6h ago - skipping")
        return False
    kd = parse_key_dates(get(BASE + "key-dates.php").text)
    hev, docs = parse_home(get(BASE + "index.php").text)
    if not kd and not hev:
        raise RuntimeError("OABA key dates: no events parsed (page layout changed?)")
    today = UDC.NOW.astimezone(UDC.TOR).date().isoformat()
    events, undated, seen = [], [], set()
    for e in kd + hev:
        d = _date(e.get("when") or "")
        key = (e["title"].lower(), d or e.get("when"))
        if key in seen:
            continue
        seen.add(key)
        row = {"title": e["title"], **({"loc": e["loc"]} if e.get("loc") else {}), **({"url": e["url"]} if e.get("url") else {})}
        if d:
            if d[1] >= today:
                events.append({"d": d[0], "end": d[1], **row})
        elif re.fullmatch(r"\d{4}", (e.get("when") or "").strip()) and int(e["when"]) >= int(today[:4]):
            undated.append({"year": int(e["when"]), **row})
    events.sort(key=lambda x: x["d"])
    docs.sort(key=lambda x: x["posted"], reverse=True)
    D["oaba"] = {"events": events, "undated": undated, "docs": docs[:12], "checked": iso(UDC.NOW),
                 "src": "Ontario Agri Business Association — oaba.on.ca (Key Dates, Quick Links)", "url": BASE + "key-dates.php"}
    meta["oaba_checked"] = iso(UDC.NOW)
    meta.setdefault("asof", {})["oaba"] = iso(UDC.NOW)
    print(f"  OABA: {len(events)} dated events, {len(undated)} undated, {len(docs)} publications")
    return True

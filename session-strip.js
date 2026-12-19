/* session-strip.js — one-row market-session strip in the header (owner, Dec 19 2026, UI audit B4).
   CBOT grains · NYSE · TSX · spot FX · NSE: an open / closed dot and the time to the next open or close, in ET.
   Sessions and holidays come only from market-hours.js (window.MKT); nothing here is a price or a feed.
   The countdown is found by stepping forward through the session function (5-minute steps, then to the minute). */
(function (root) {
  "use strict";
  var doc = root.document;
  var MK = [
    ["CBOT", "grain", "CBOT grains (corn, soybeans, wheat)"],
    ["NYSE", "us", "NYSE / Nasdaq regular session"],
    ["TSX", "tsx", "Toronto Stock Exchange"],
    ["FX", "fx", "Spot FX (USD/CAD)"],
    ["NSE", "nse", "NSE India cash session"]
  ];
  var ETF = new Intl.DateTimeFormat("en-US", { timeZone: "America/Toronto", weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

  function next(fn, now, open) {
    var t = now, lim = now + 6 * 864e5;
    while (t < lim && !!fn(t + 3e5) === open) t += 3e5;
    if (t >= lim) return null;
    for (var i = 1; i <= 5; i++) if (!!fn(t + i * 6e4) !== open) return t + i * 6e4;
    return t + 3e5;
  }
  function dur(ms) {
    var m = Math.max(1, Math.round(ms / 6e4)), d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60), mm = m % 60;
    return d ? d + "d " + h + "h" : h ? h + "h " + (mm < 10 ? "0" : "") + mm + "m" : mm + "m";
  }
  function holidayName(ty, now, until) {
    var M = root.MKT;
    if (ty === "tsx") { var d0 = M.et(now).d, d1 = M.et(until || now).d; for (var k in M.TSXH) if (k >= d0 && k <= d1) return M.TSXH[k]; return ""; }
    try { var h = M.holiday(ty, now, until); return h ? h.n : ""; } catch (e) { return ""; }
  }
  function cell(m, now) {
    var M = root.MKT, fn = M && M[m[1]];
    if (!fn) return "";
    var open = !!fn(now), at = next(fn, now, open), hol = open ? "" : holidayName(m[1], now, at);
    var txt = at == null ? (open ? "open" : "closed") : dur(at - now);   /* green: time left in the session; grey: time to the open */
    var title = m[2] + (open ? " open" : " closed") + (hol ? " (" + hol + ")" : "") + (at ? " · " + (open ? "closes " : "opens ") + ETF.format(new Date(at)) + " ET" : "");
    return '<span class="ss-m ' + (open ? "on" : "off") + '" title="' + title.replace(/"/g, "&quot;") + '"><i></i><b>' + m[0] + "</b><em>" + txt + "</em></span>";
  }
  var last = "";
  function paint() {
    var hd = doc.getElementById("app-hd");
    if (!hd || !root.MKT) return;
    var el = doc.getElementById("ah-sess");
    if (!el) { el = doc.createElement("div"); el.id = "ah-sess"; el.className = "ah-sess no-nf no-tx"; el.setAttribute("aria-label", "Market sessions, Eastern Time"); el.title = "Market sessions (ET) — green: open, time left in the session; grey: closed, time to the next open. Hover a market for the exact time and any holiday."; hd.appendChild(el); }
    var now = Date.now(), h = MK.map(function (m) { return cell(m, now); }).join("");
    if (h !== last) { el.innerHTML = h; last = h; }
  }
  root.SESSION_STRIP = { paint: paint, next: next, dur: dur };
  function boot() { paint(); setInterval(paint, 30000); var n = 0, iv = setInterval(function () { paint(); if (++n > 10) clearInterval(iv); }, 600); }
  if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", boot); else boot();
  root.addEventListener("desk:unlock", function () { setTimeout(paint, 400); });
})(window);

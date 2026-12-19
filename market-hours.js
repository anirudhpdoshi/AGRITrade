/* market-hours.js — when each market is open, in Eastern Time, with its exchange holidays and early closes (owner, Dec 1 2026).
   One calendar for every tab: tiles show a green dot when open, a countdown to the next open when closed, and a holiday marker.

   Sources for the holiday table:
     us   NYSE Group 2026–2028 holiday and early-closings calendar (ICE press release): closed, or 1:00 pm ET early close.
     bond SIFMA US fixed-income recommendations: full close, or 2:00 pm ET early close (Dec 2026 – Jan 2027 confirmed on
          sifma.org; 2027 full closes follow SIFMA's US holiday list).
     grain CBOT grains (CME holiday calendar as summarised from CME's holiday notices): "X" no trading that trade date,
          "N" no day session (the evening session reopens 7:00 pm CT / 8:00 pm ET), a number = day session early close (ET minutes).
     fut  CME Globex energy · metals · FX futures: "X" closed, {h} trading halt at that ET minute (reopens 6:00 pm ET),
          {e} early close with no evening reopen.
     fx   Spot FX: venues shut on Christmas and New Year's Day.
   Regular hours (ET): NYSE 9:30–16:00 · Treasury yield indices 8:00–17:00 · CBOT grains day 9:30–14:20 and overnight
   20:00–08:45 Sun–Fri · Globex Sun 18:00 – Fri 17:00 with a 17:00–18:00 daily break · spot FX Sun 17:00 – Fri 17:00. */
(function (root) {
  "use strict";
  var F = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", weekday: "short", year: "numeric", month: "2-digit", day: "2-digit", hour: "numeric", minute: "numeric", hourCycle: "h23" });
  function et(t) { var p = {}; F.formatToParts(new Date(t == null ? Date.now() : t)).forEach(function (x) { p[x.type] = x.value; });
    return { wd: p.weekday, m: (+p.hour % 24) * 60 + (+p.minute), d: p.year + "-" + p.month + "-" + p.day }; }
  function shift(d, n) { var x = new Date(d + "T12:00:00Z"); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); }
  function wdOf(d) { return ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][new Date(d + "T12:00:00Z").getUTCDay()]; }
  var WK = { Mon: 1, Tue: 1, Wed: 1, Thu: 1, Fri: 1 }, EVE = { Sun: 1, Mon: 1, Tue: 1, Wed: 1, Thu: 1 };
  var X = "X", N = "N";
  var H = {
    "2026-11-26": { n: "Thanksgiving", us: X, bond: X, grain: X, fut: { h: 870 } },
    "2026-11-27": { n: "Day after Thanksgiving", us: 780, bond: 840, grain: 785, fut: { e: 885 } },
    "2026-12-24": { n: "Christmas Eve", us: 780, bond: 840, grain: 785, fut: { e: 825 } },
    "2026-12-25": { n: "Christmas Day", us: X, bond: X, grain: X, fut: X, fx: X },
    "2026-12-31": { n: "New Year's Eve", bond: 840 },
    "2027-01-01": { n: "New Year's Day", us: X, bond: X, grain: X, fut: X, fx: X },
    "2027-01-18": { n: "Martin Luther King Jr. Day", us: X, bond: X, grain: N, fut: { h: 870 } },
    "2027-02-15": { n: "Presidents' Day", us: X, bond: X, grain: N, fut: { h: 870 } },
    "2027-03-26": { n: "Good Friday", us: X, bond: X, grain: X, fut: X },
    "2027-05-31": { n: "Memorial Day", us: X, bond: X, grain: N, fut: { h: 870 } },
    "2027-06-18": { n: "Juneteenth (observed)", us: X, bond: X, grain: X, fut: { e: 780 } },
    "2027-07-05": { n: "Independence Day (observed)", us: X, bond: X, grain: N, fut: { h: 870 } },
    "2027-09-06": { n: "Labor Day", us: X, bond: X, grain: N, fut: { h: 870 } },
    "2027-10-11": { n: "Columbus Day", bond: X },
    "2027-11-11": { n: "Veterans Day", bond: X },
    "2027-11-25": { n: "Thanksgiving", us: X, bond: X, grain: X, fut: { h: 870 } },
    "2027-11-26": { n: "Day after Thanksgiving", us: 780, grain: 785, fut: { e: 885 } },
    "2027-12-24": { n: "Christmas Day (observed)", us: X, bond: X, grain: X, fut: X, fx: X }
  };
  function rule(ty, d) { var h = H[d]; return h && h[ty] != null ? h[ty] : null; }
  /* CBOT grains */
  function gEve(d) { if (!EVE[wdOf(d)] || rule("grain", d) === X) return false; var n = rule("grain", shift(d, 1)); return n == null; }
  function grain(t) { var p = et(t), g = rule("grain", p.d); if (!WK[p.wd] && !(p.wd === "Sun" && p.m >= 1200)) return false;
    if (p.m >= 1200) return gEve(p.d);
    if (g === X) return false; if (g === N) return false;
    if (p.m < 525) return WK[p.wd] && g == null && gEve(shift(p.d, -1));
    return !!WK[p.wd] && p.m >= 570 && p.m < (typeof g === "number" ? g : 860); }
  /* CME Globex energy · metals · FX futures */
  function fEve(d) { if (!EVE[wdOf(d)]) return false; var f = rule("fut", d), n = rule("fut", shift(d, 1)); return f !== X && !(f && f.e) && n !== X; }
  function fut(t) { var p = et(t); if (p.m >= 1080) return fEve(p.d); if (p.m >= 1020 || !WK[p.wd]) return false;
    var f = rule("fut", p.d); if (f === X || !fEve(shift(p.d, -1))) return false; if (f && f.h && p.m >= f.h) return false; if (f && f.e && p.m >= f.e) return false; return true; }
  /* spot FX */
  function fx(t) { var p = et(t); if (p.wd === "Sat" || (p.wd === "Fri" && p.m >= 1020) || (p.wd === "Sun" && p.m < 1020)) return false;
    if (rule("fx", p.d) === X) return false; if (p.m >= 1020 && rule("fx", shift(p.d, 1)) === X) return false; return true; }
  /* NYSE / Nasdaq cash session */
  function us(t) { var p = et(t), r = rule("us", p.d); if (!WK[p.wd] || r === X) return false; return p.m >= 570 && p.m < (typeof r === "number" ? r : 960); }
  /* US equities 23/5 (owner, Dec 6 2026): Nasdaq and NYSE Arca overnight session 9:00 PM–4:00 AM ET from Sun Dec 6 2026,
     pre-market 4:00–9:30, core 9:30–4:00, after-hours 4:00–8:00 PM; 8–9 PM is the daily maintenance gap. The overnight session
     starting at 9 PM belongs to the next trading day, so it runs Sun–Thu nights and not into a full US holiday. */
  var US23 = "2026-12-06";
  function usSess(t) { var p = et(t), r = rule("us", p.d);
    if (p.m >= 1260) { var n = shift(p.d, 1); return p.d >= US23 && WK[wdOf(n)] && rule("us", n) !== X ? "overnight" : null; }
    if (!WK[p.wd] || r === X) return null;
    var close = typeof r === "number" ? r : 960, ext = typeof r === "number" ? r + 240 : 1200;
    if (p.m < 240) { return p.d > US23 && rule("us", p.d) !== X ? "overnight" : null; }
    if (p.m < 570) return "pre"; if (p.m < close) return "regular"; if (p.m < ext) return "post"; return null; }
  function us23(t) { return !!usSess(t); }
  /* Treasury yield indices (SIFMA calendar) */
  function bond(t) { var p = et(t), r = rule("bond", p.d); if (!WK[p.wd] || r === X) return false; return p.m >= 480 && p.m < (typeof r === "number" ? r : 1020); }
  /* NSE cash & index session, 09:15–15:30 IST Mon–Fri (owner, India Markets brief Dec 1 2026). Holidays from NSE's circular
     "Trading holidays for the calendar year 2026"; the 2027 list is issued by NSE in December and goes here when published. */
  var FI = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Kolkata", weekday: "short", year: "numeric", month: "2-digit", day: "2-digit", hour: "numeric", minute: "numeric", hourCycle: "h23" });
  function ist(t) { var p = {}; FI.formatToParts(new Date(t == null ? Date.now() : t)).forEach(function (x) { p[x.type] = x.value; }); return { wd: p.weekday, m: (+p.hour % 24) * 60 + (+p.minute), d: p.year + "-" + p.month + "-" + p.day }; }
  var NSEH = { "2026-12-25": "Christmas" };
  function nse(t) { var p = ist(t); return !!WK[p.wd] && !NSEH[p.d] && p.m >= 555 && p.m < 930; }
  /* Toronto Stock Exchange, 09:30–16:00 ET Mon–Fri (owner, Dec 19 2026, header session strip). Closures and early closes from
     TMX: "2026 Stock Market Holidays" (tsx.com calendar) and the 2027 TSX settlement schedule (tsx.com/en/resource/3591). */
  var TSXH = { "2026-12-25": "Christmas Day", "2026-12-28": "Boxing Day (in lieu)", "2027-01-01": "New Year's Day", "2027-02-15": "Family Day",
    "2027-03-26": "Good Friday", "2027-05-24": "Victoria Day", "2027-07-01": "Canada Day", "2027-08-02": "Civic Holiday", "2027-09-06": "Labour Day",
    "2027-10-11": "Thanksgiving", "2027-12-27": "Christmas Day (in lieu)", "2027-12-28": "Boxing Day (in lieu)", "2028-01-03": "New Year's Day (in lieu)" };
  var TSXE = { "2026-12-24": 780 };
  function tsx(t) { var p = et(t); return !!WK[p.wd] && !TSXH[p.d] && p.m >= 570 && p.m < (TSXE[p.d] || 960); }
  var FN = { grain: grain, fut: fut, fx: fx, us: us, bond: bond, nse: nse, tsx: tsx };
  /* the holiday that touches this market today or before its next open (for the label), and today's early close */
  function holiday(ty, t, until) {
    if (ty === "nse") { var a = ist(t).d, b = ist(until == null ? t : until).d; for (var j = 0; j < 8; j++) { if (NSEH[a]) return { d: a, n: NSEH[a], full: true }; if (a >= b) break; a = shift(a, 1); } return null; }
    var p = et(t), d = p.d, end = et(until == null ? t : until).d, hit = null;
    for (var i = 0; i < 8 && !hit; i++) { var r = rule(ty, d); if (r === X || r === N || (r && typeof r === "object" && r.h) || (ty === "fut" && r && r.e && i === 0)) hit = { d: d, n: H[d].n, full: r === X }; if (d >= end) break; d = shift(d, 1); }
    return hit;
  }
  function early(ty, t) { var p = et(t), r = rule(ty, p.d); if (typeof r === "number") return { m: r, n: H[p.d].n }; if (r && r.e) return { m: r.e, n: H[p.d].n }; if (r && r.h) return { m: r.h, n: H[p.d].n, halt: 1 }; return null; }
  var MKT = { grain: grain, fut: fut, fx: fx, us: us, us23: us23, usSess: usSess, bond: bond, nse: nse, tsx: tsx, holiday: holiday, early: early, et: et, ist: ist, H: H, NSEH: NSEH, TSXH: TSXH, TSXE: TSXE };
  root.MKT = MKT;
  if (typeof module !== "undefined" && module.exports) module.exports = MKT;
})(typeof window !== "undefined" ? window : globalThis);

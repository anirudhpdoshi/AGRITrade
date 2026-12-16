/* predwatch-ui.js — Macro Prediction Watch (owner, Dec 12 2026): prediction-market odds on major economic events in the
   next 14 days, on the Desk's middle column above Breakouts (it replaced the OABA card), in the Key events tile style.
   Data: the fast lane's live.json "pred" block (Polymarket + Kalshi, ~1 min, scripts/predwatch.py), matched here to the
   desk's own events calendar (EVENTS.on) for country / date ±1 day / keyword. While the Desk is open and visible the page
   also polls the public Polymarket API for the tracked events — every 15 s in a release window, 3 min in market hours,
   20 min overnight; a failed request retries after 10 s, then 60 s; a source is Stale after three failed cycles; if the
   browser is refused (CORS), the minute-by-minute server copy carries on. Odds are market-implied, not guarantees. */
(function (root) {
  "use strict";
  var doc = root.document, PW_W = null, WINS = [["today", "Today", 0, 1], ["tom", "Tomorrow", 1, 2], ["d7", "7 days", 0, 7], ["d14", "14 days", 0, 14]], VIS = [], ROT = { id: null, at: Date.now() }, S = null, F = "All", LAST = {}, SEC = null, SECH = "", OBS = null;
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var CHIPS = ["All", "Rates", "Inflation", "Labour", "Growth"];
  var KW = { Rates: /\b(fed|fomc|rate|ecb|bank of|boc|boe|boj|monetary)\b/i, Inflation: /\b(cpi|inflation|pce|ppi)\b/i, Labour: /\b(payroll|nfp|jobs|unemployment|jobless|employment)\b/i, Growth: /\b(gdp|retail|ism|pmi|recession)\b/i };
  var CCF = { US: "us", CA: "ca", EU: "eu", UK: "gb", JP: "jp" };

  /* ---------- calendar matching: same country, within one day, shared keyword ---------- */
  function deskEvents() {
    var L = [], now = Date.now(); if (!root.EVENTS || !EVENTS.on) return L;
    for (var d = -1; d < 15; d++) { try { (EVENTS.on(now + d * 864e5) || []).forEach(function (e) { if (e && e.t != null && e.label) L.push(e); }); } catch (x) {} }
    return L;
  }
  function ccOf(e) { try { return root.EVENTS && EVENTS.ccOf ? String(EVENTS.ccOf(e) || "").toUpperCase() : ""; } catch (x) { return ""; } }
  function match(c, DE) {
    var rel = Date.parse(c.release || ""), kw = KW[c.category]; if (!kw || !isFinite(rel)) return null;
    var cc = c.country === "UK" ? "GB" : c.country, best = null;
    DE.forEach(function (e) {
      var lb = String(e.label).replace(/<[^>]+>/g, ""), ec = ccOf(e);
      if (Math.abs(e.t - rel) > 864e5 * 1.05 || !kw.test(lb)) return;
      if (ec && ec !== cc && !(ec === "EU" && cc === "EU")) return;
      var sh = c.event.toLowerCase().split(/\W+/).filter(function (w) { return w.length > 2 && lb.toLowerCase().indexOf(w) >= 0; }).length;
      var sc = sh * 10 - Math.abs(e.t - rel) / 36e5; if (!best || sc > best.sc) best = { e: e, sc: sc };
    });
    return best ? best.e : null;
  }

  /* ---------- render ---------- */
  function spark(pts) {
    if (!pts || pts.length < 2) return '<svg class="pw-sp" viewBox="0 0 84 24" aria-hidden="true"></svg>';
    var t0 = pts[0][0], t1 = pts[pts.length - 1][0] || t0 + 1, lo = 100, hi = 0;
    pts.forEach(function (p) { lo = Math.min(lo, p[1]); hi = Math.max(hi, p[1]); }); if (hi - lo < 4) { var m = (hi + lo) / 2; lo = m - 2; hi = m + 2; }
    var d = pts.map(function (p, i) { return (i ? "L" : "M") + ((p[0] - t0) / Math.max(1, t1 - t0) * 82 + 1).toFixed(1) + " " + (22 - (p[1] - lo) / (hi - lo) * 20).toFixed(1); }).join("");
    var up = pts[pts.length - 1][1] >= pts[0][1];
    return '<svg class="pw-sp" viewBox="0 0 84 24" aria-label="7-day odds"><path d="' + d + '" class="' + (up ? "up" : "dn") + '"/></svg>';
  }
  function dlt(x) {   /* words + arrow + colour, no +/− signs (owner, Dec 12 2026) */
    if (x == null || Math.abs(x) < 0.05) return '<span class="pw-d fl">■ Unchanged</span>';
    return '<span class="pw-d ' + (x > 0 ? "up" : "dn") + '">' + (x > 0 ? "▲ Up " : "▼ Down ") + Math.abs(x).toFixed(1) + " pts</span>"; }
  function money(v) { v = +v || 0; return v >= 1e6 ? "$" + (v / 1e6).toFixed(1) + "M" : v >= 1e3 ? "$" + Math.round(v / 1e3) + "k" : "$" + Math.round(v); }
  function when(c) { var t = c._t || Date.parse(c.release || ""); if (!isFinite(t)) return "";
    return new Date(t).toLocaleString("en-US", { timeZone: "America/New_York", weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) + " ET"; }
  function flagOf(c) { var f = CCF[c.country]; return f && root.flag ? root.flag(f, 12) + " " : ""; }
  /* ---------- "is this print good or bad?" in plain words (owner, Dec 12 2026) ----------
     The leading outcome is compared with the last official reading the desk already shows on the Macro page
     (DATA.macro: value, measure, and which direction is good). Nothing is guessed: no matching reading (or a different
     measure, e.g. monthly vs yearly) → no verdict, and a yes/no market that isn't a rate decision gets none either. */
  var MAP = [
    ["US", /core pce/i, "us_core_pce"], ["US", /\bpce\b/i, "us_pce"], ["US", /core cpi|core inflation/i, "us_core_cpi"], ["US", /\bcpi\b|inflation/i, "us_cpi"],
    ["US", /\bppi\b/i, "us_ppi"], ["US", /jobless claims|initial claims/i, "us_claims"], ["US", /unemployment/i, "us_ur"], ["US", /payroll|\bnfp\b|jobs report/i, "us_nfp"],
    ["US", /retail sales/i, "us_retail"], ["US", /\bgdp\b/i, "us_gdp"], ["US", /\bfed\b|fomc|federal reserve/i, "us_policy"],
    ["CA", /cpi-?trim|trimmed/i, "ca_trim"], ["CA", /cpi-?median|median cpi/i, "ca_median"], ["CA", /\bcpi\b|inflation/i, "ca_cpi"], ["CA", /unemployment/i, "ca_ur"],
    ["CA", /employment change|jobs/i, "ca_emp"], ["CA", /\bgdp\b/i, "ca_gdp"], ["CA", /bank of canada|\bboc\b/i, "ca_policy"]];
  function macroOf(c) {
    var L = (root.DATA && DATA.macro) || [], ev = c.event || "", hit = null;
    MAP.some(function (m) { if (m[0] === c.country && m[1].test(ev)) { hit = m[2]; return true; } return false; }); if (!hit) return null;
    var M = L.filter(function (x) { return x.key === hit; })[0]; if (!M || M.value == null) return null;
    var yy = /\b(yoy|y\/y|annual|year[- ]over[- ]year|12[- ]month)\b/i.test(ev), mm = /\b(mom|m\/m|monthly|month[- ]over[- ]month)\b/i.test(ev);
    if (M.measure === "y/y" && mm || M.measure === "m/m" && yy) return null;   /* different measure: no comparison */
    return M;
  }
  function num(t) { var n = String(t).replace(/,/g, "").match(/-?\d+(\.\d+)?/g); if (!n) return null; var a = n.map(Number), lo = a[0], hi = a[1] != null ? a[1] : a[0];
    if (/≤|<=|below|under|less than|at most|or (lower|less)/i.test(t)) return { hi: lo, lo: -Infinity };
    if (/≥|>=|above|over|more than|at least|or (higher|more)/i.test(t)) return { lo: lo, hi: Infinity };
    return { lo: Math.min(lo, hi), hi: Math.max(lo, hi) }; }
  function meaning(c) {
    var lead = String(c.leader || ""), ev = c.event || "";
    if (c.category === "Rates") {
      var who = /\bfed\b|fomc|federal reserve/i.test(ev) ? "the Fed" : /bank of canada|\bboc\b/i.test(ev) ? "the Bank of Canada" : /ecb/i.test(ev) ? "the ECB" : /bank of england|\bboe\b/i.test(ev) ? "the Bank of England" : /bank of japan|\bboj\b/i.test(ev) ? "the Bank of Japan" : "the central bank";
      if (/hike|increase|raise|\bup\b/i.test(lead)) return { k: "tight", tag: "Rate hike", tx: "Markets expect " + who + " to raise rates. Borrowing gets more expensive, which usually supports that currency." };
      if (/cut|decrease|lower|\bdown\b/i.test(lead)) return { k: "easy", tag: "Rate cut", tx: "Markets expect " + who + " to cut rates. Borrowing gets cheaper, which usually weighs on that currency." };
      if (/no change|hold|unchanged|maintain/i.test(lead)) return { k: "flat", tag: "On hold", tx: "Markets expect " + who + " to leave rates where they are. No change for borrowers." };
      return null;
    }
    if (/^(yes|no)$/i.test(lead)) return null;
    var M = macroOf(c), R = num(lead); if (!M || !R) return null;
    var n0 = isFinite(R.lo) ? R.lo : R.hi, v0 = +M.value; if (M.unit === "K" && Math.abs(n0) >= 1000 && Math.abs(v0) < 1000) n0 /= 1000;
    if (Math.abs(n0 - v0) > Math.max(3, Math.abs(v0) * 0.6)) return null;   /* different scale (e.g. a monthly threshold against a yearly reading) */
    if (M.unit === "K") { if (isFinite(R.lo) && Math.abs(R.lo) >= 1000) R.lo /= 1000; if (isFinite(R.hi) && Math.abs(R.hi) >= 1000) R.hi /= 1000; }   /* "190,000" vs a reading kept in thousands */
    var v = +M.value, d = M.dec != null ? M.dec : 1, u = M.unit === "%" ? "%" : M.unit === "K" ? "k" : "", last = v.toFixed(d) + u + " in " + M.period;
    var ph = lead.replace(/^≤\s*(.+)$/, "$1 or lower").replace(/^≥\s*(.+)$/, "$1 or higher").replace(/^(Above|Below|At least|At most|Over|Under)\b/, function (w) { return w.toLowerCase(); });
    var tol = Math.pow(10, -d) / 2, dir = R.hi < v - tol ? -1 : R.lo > v + tol ? 1 : (isFinite(R.lo) && isFinite(R.hi) && Math.abs((R.lo + R.hi) / 2 - v) <= tol * 2) ? 0 : null;
    if (dir === null) return null;   /* the range straddles last time's reading: no clear call */
    var goodDown = M.good === "heat" || M.good === "down", good = dir === 0 ? null : (dir < 0) === goodDown, nm = (M.group === "ca" ? "Canada " : "US ") + M.name;
    if (dir === 0) return { k: "flat", tag: "Same as last", tx: "Markets expect " + nm + " of " + ph + ", about the same as last time (" + last + "). No surprise expected." };
    var why = c.category === "Inflation" ? (dir < 0 ? "Prices are rising more slowly. That leaves room for rate cuts." : "Prices are rising faster. Rates are likely to stay high.")
      : /unemployment/i.test(nm) ? (dir < 0 ? "Fewer people out of work: a healthy job market." : "More people out of work: the job market is softening.")
      : /claims/i.test(nm) ? (dir < 0 ? "Fewer new layoffs: the job market is holding up." : "More new layoffs: the job market is softening.")
      : /payroll|employment/i.test(nm) ? (dir > 0 ? "More jobs added: the job market is strong." : "Fewer jobs added: hiring is slowing.")
      : (dir > 0 ? "The economy is picking up." : "The economy is slowing.");
    return { k: good ? "good" : "bad", tag: good ? "Good sign" : "Warning sign", tx: "Markets expect " + nm + " of " + ph + ", " + (dir < 0 ? "lower" : "higher") + " than last time (" + last + "). " + why };
  }

  /* ---------- Key events: market expectation vs the actual (owner, Dec 12 2026) ----------
     The fast lane freezes the last odds seen before the official release time (scripts/predwatch.py "exp"). Key events
     shows that expectation beside the event, and once the actual is on the desk says, in plain words, how it compared. */
  function expFor(e) {
    if (!S || !e || e.t == null || !root.EVENTS || !EVENTS.key) return null; var k = EVENTS.key(e); if (!k) return null;
    var L = (S.exp || []).concat((S.cards || []).filter(function (c) { return c.macro && c.rel_at; }));
    return L.filter(function (x) { return x.macro === k && Math.abs(Date.parse(x.rel_at) - e.t) < 36 * 36e5; })[0] || null;
  }
  function vs(e, act) {
    var X = expFor(e); if (!X) return null;
    var out = { exp: X.leader + " (" + Math.round(X.p) + "%)", src: X.source };
    if (X.category === "Rates") return out;   /* a decision is not a number to set against the leader's threshold */
    var a = act ? String(act).replace(/,/g, "").match(/-?\d+(\.\d+)?/) : null, R = num(X.leader); if (!a || !R) return out;
    var v = +a[0], M = ((root.DATA && DATA.macro) || []).filter(function (m) { return m.key === X.macro; })[0] || {}, d = M.dec != null ? M.dec : 1, tol = Math.pow(10, -d) / 2;
    if (M.unit === "K") { if (isFinite(R.lo) && Math.abs(R.lo) >= 1000 && Math.abs(v) < 1000) R.lo /= 1000; if (isFinite(R.hi) && Math.abs(R.hi) >= 1000 && Math.abs(v) < 1000) R.hi /= 1000; }
    var dir = v > R.hi + tol ? 1 : v < R.lo - tol ? -1 : 0, goodDown = M.good === "heat" || M.good === "down", infl = X.category === "Inflation";
    if (!dir) { out.tag = "As markets expected"; out.k = "flat"; return out; }
    out.tag = (infl ? (dir > 0 ? "Hotter" : "Cooler") : (dir > 0 ? "Higher" : "Lower")) + " than markets expected";
    out.k = (dir < 0) === goodDown ? "good" : "bad"; return out;
  }
  function meanHTML(c) { var m = meaning(c); return m ? '<p class="pw-mn"><b class="mk-' + m.k + '">' + m.tag + "</b> " + esc(m.tx) + "</p>" : ""; }
  function card(c, feat) {
    var fl = LAST[c.id] && LAST[c.id] !== c.p.toFixed(1) ? " pw-fl" : "";
    var meta = (c.vol24 ? money(c.vol24) + " 24h" : "") + (c.vol ? " · " + money(c.vol) + " total" : "");
    return '<article class="pw-c' + (feat ? " feat" : "") + fl + '" data-pwid="' + esc(c.id) + '">' +
      '<div class="pw-h"><span class="pw-st s-' + c.status.toLowerCase() + '">' + c.status + "</span>" + '<span class="pw-src ' + (c.source === "Kalshi" ? "ks" : "pm") + '">' + c.source + "</span>" +
      '<span class="pw-cd" data-pwcd="' + (c._t || "") + '"></span></div>' +
      '<a class="pw-ev" href="' + esc(c.url) + '" target="_blank" rel="noopener">' + flagOf(c) + esc(c.event) + "</a>" +
      '<div class="pw-w">' + esc(when(c)) + (c._desk ? ' · <button type="button" class="pw-cal" data-pwdesk="' + esc(c._desk.id || "") + '">on the desk calendar</button>' : "") + "</div>" +
      '<div class="pw-m"><div class="pw-lead"><small>Leading</small><b>' + esc(c.leader) + '</b></div><div class="pw-p">' + c.p.toFixed(0) + '<i>%</i></div></div>' +
      '<div class="pw-r">' + dlt(c.d24) + '<span class="pw-dl">24h</span>' + dlt(c.d1h) + '<span class="pw-dl">1h</span>' + spark(c.spark) + "</div>" +
      '<div class="pw-f"><span>' + meta + '</span><span title="' + esc(c.res) + '">' + (c.res ? "Resolves: " + esc(c.res.replace(/^https?:\/\//, "").slice(0, 46)) : "") + "</span></div>" +
      meanHTML(c) + (feat && c.analysis ? '<p class="pw-an">' + esc(c.analysis) + "</p>" : "") + "</article>";
  }
  function html() {
    if (!S || !S.cards || !S.cards.length) return "";
    var DE = deskEvents(), now = Date.now();
    var cards = S.cards.map(function (c) { var m = match(c, DE), o = Object.assign({}, c); if (m) { o._desk = m; o._t = m.t; } else o._t = Date.parse(c.release || "") || null;
      var r0 = Date.parse(c.rel_at || ""); if (isFinite(r0)) o._t = r0;   /* the official release time when the desk calendar has it */
      if (o._t && o.status !== "Settled" && o.status !== "Stale" && now >= o._t - 15 * 60e3 && now < o._t) { o.status = "Live"; o.bucket = "Live"; } return o; });
    cards = cards.filter(function (c) {   /* once the print is out the market leaves the tile (owner, Dec 12 2026) */
      var r = Date.parse(c.rel_at || ""); return c.status !== "Settled" && !(isFinite(r) && r <= now) && !(c._t && c._t <= now); });
    var rk = function (c) { return c.status === "Live" ? 0 : c.status === "Stale" || c.status === "Settled" ? 2 : 1; };
    cards.sort(function (a, b) { return rk(a) - rk(b) || (b.score || 0) - (a.score || 0); });   /* featured = live now, else the top trending score */
    /* grouped by day like Key events and the Events page: Today · Tomorrow · 7 days · 14 days (owner, Dec 12 2026) */
    var dE = function (t) { return new Date(t).toLocaleDateString("en-CA", { timeZone: "America/New_York" }); }, t0 = Date.parse(dE(now) + "T12:00:00Z");
    var off = function (c) { return c._t ? Math.round((Date.parse(dE(c._t) + "T12:00:00Z") - t0) / 864e5) : 13; };
    var inW = function (c, w) { var o = off(c); return o >= w[2] && o < w[3]; };
    var byCat = cards.filter(function (c) { return F === "All" || c.category === F; });
    if (!PW_W || !WINS.some(function (w) { return w[0] === PW_W; })) { var f0 = WINS.filter(function (w) { return byCat.some(function (c) { return inW(c, w); }); })[0]; PW_W = f0 ? f0[0] : "d14"; }
    var W = WINS.filter(function (w) { return w[0] === PW_W; })[0];
    var vis = byCat.filter(function (c) { return inW(c, W); });
    /* one tile at a time, the next one every 15 s (owner, Dec 12 2026: "I only want 1 tile — the rest change every 15 seconds") */
    VIS = vis.map(function (c) { return c.id; });
    var ix = Math.max(0, VIS.indexOf(ROT.id)), cur = vis[ix]; ROT.id = cur ? cur.id : null;
    var live = cards.some(function (c) { return c.status === "Live"; });
    return '<div class="kr-hd"><b>Prediction markets</b><small>' + (live ? "live now" : "ET") + "</small>" +
      (vis.length > 1 ? '<span class="pw-pg"><button type="button" data-pwstep="-1" aria-label="Previous market">‹</button><i>' + (ix + 1) + " / " + vis.length + '</i><button type="button" data-pwstep="1" aria-label="Next market">›</button></span>' : "") + "</div>" +
      '<div class="kr-tabs pw-wins" role="tablist">' + WINS.map(function (w) { var n = byCat.filter(function (c) { return inW(c, w); }).length; return '<button type="button" role="tab" data-pww="' + w[0] + '" aria-selected="' + (w[0] === PW_W) + '">' + w[1] + ' <small class="pw-n' + (n ? "" : " z") + '">' + n + "</small></button>"; }).join("") + "</div>" +
      '<div class="pw-chips" role="tablist">' + CHIPS.map(function (x) { return '<button type="button" role="tab" data-pwf="' + x + '" aria-selected="' + (x === F) + '">' + x + "</button>"; }).join("") + "</div>" +
      (cur ? card(cur, true) : '<p class="kr-e">No ' + (F === "All" ? "" : esc(F.toLowerCase()) + " ") + "markets " + (PW_W === "today" ? "today" : PW_W === "tom" ? "tomorrow" : "in the next " + W[3] + " days") + ".</p>") +
      '<p class="pw-ft">Odds are market-implied probabilities, not guarantees. Polymarket &amp; Kalshi · ' + (S.at ? "updated " + new Date(S.at).toLocaleTimeString("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "2-digit" }) + " ET" : "") + (DIRECT.ok ? " · direct" : "") + "</p>";
  }
  function fillCd() { if (!SEC) return; var now = Date.now();
    SEC.querySelectorAll("[data-pwcd]").forEach(function (el) { var t = +el.getAttribute("data-pwcd"); if (!t) { el.textContent = ""; return; } var ms = t - now, tx;
      if (ms <= 0) tx = ms > -36e5 ? "now" : "out"; else { var d = Math.floor(ms / 864e5), h = Math.floor(ms % 864e5 / 36e5), m = Math.floor(ms % 36e5 / 6e4); tx = d ? d + "d " + h + "h" : h ? h + "h " + m + "m" : m + "m"; }
      if (el.textContent !== tx) el.textContent = tx; }); }
  function onDesk() { var P = doc.getElementById("panel-desk"); return !!(P && P.classList.contains("active")); }   /* Desk only (owner) */
  function paint() {   /* Desk middle column, in the old OABA card's place, above Breakouts (owner, Dec 12 2026) */
    var P = doc.getElementById("panel-desk"), side = P && P.querySelector(".dk-side"); if (!side) return;
    if (!SEC) { SEC = doc.createElement("section"); SEC.id = "pw-rail"; SEC.className = "kev-rail pw-rail no-nf"; SEC.setAttribute("aria-label", "Prediction markets"); }
    var h = onDesk() ? html() : ""; SEC.hidden = !h;
    if (h !== SECH) { SEC.innerHTML = h; SECH = h; fillCd(); (S && S.cards || []).forEach(function (c) { LAST[c.id] = c.p.toFixed(1); });
      setTimeout(function () { SEC.querySelectorAll(".pw-fl").forEach(function (x) { x.classList.remove("pw-fl"); }); }, 1300); }   /* one flash per poll */
    /* under the FX cross-rate matrix when it is there (owner, Dec 15 2026), else first in the column */
    var want = function (sd) { var fx = sd.querySelector(":scope > #fxx-rail"); return fx ? fx.nextSibling : sd.firstChild; };
    if (want(side) !== SEC) side.insertBefore(SEC, want(side));
    if (root.MutationObserver && !OBS) { OBS = new MutationObserver(function () { var sd = P.querySelector(".dk-side"); if (sd && want(sd) !== SEC) paint(); }); OBS.observe(P, { childList: true }); }   /* the Desk repaints its own HTML */
  }

  /* ---------- direct polling (browser → Polymarket) ---------- */
  var DIRECT = { ok: false, off: false, fails: 0, timer: 0 };
  function cadence() {
    var now = Date.now(), live = S && S.cards && S.cards.some(function (c) { var t = Date.parse(c.release || ""); return isFinite(t) && now >= t - 15 * 60e3 && now <= t + 60 * 60e3; });
    if (live) return 15e3;
    var open = root.MKT && MKT.usSess ? /regular|pre|post/.test(String(MKT.usSess(new Date()))) : true;
    return open ? 180e3 : 1200e3;
  }
  function pollPM(retry) {
    clearTimeout(DIRECT.timer);
    if (DIRECT.off || !S || doc.hidden || root.DESK_LOCKED || !onDesk()) { DIRECT.timer = setTimeout(pollPM, cadence()); return; }
    var ids = S.cards.filter(function (c) { return c.source === "Polymarket" && c.status !== "Settled"; }).slice(0, 12);
    if (!ids.length) { DIRECT.timer = setTimeout(pollPM, cadence()); return; }
    Promise.all(ids.map(function (c) { return fetch("https://gamma-api.polymarket.com/events/" + c.id.slice(3), { cache: "no-store" }).then(function (r) { if (!r.ok) throw r.status; return r.json(); }).then(function (e) { return [c, e]; }); }))
      .then(function (res) {
        DIRECT.ok = true; DIRECT.fails = 0; var moved = false;
        res.forEach(function (x) { var c = x[0], e = x[1], best = null;
          var mk = (e.markets || []).filter(function (m) { return !(m.closed && !e.closed); });   /* same reading as the server (scripts/predwatch.py) */
          mk.forEach(function (m) { var pr; try { pr = +JSON.parse(m.outcomePrices)[0] * 100; } catch (z) { return; } if (!isFinite(pr)) return;
            var lab = String(m.groupItemTitle || m.question || "Yes").slice(0, 60);
            if (mk.length === 1) { lab = pr >= 50 ? "Yes" : "No"; pr = pr >= 50 ? pr : 100 - pr; } if (!best || pr > best.p) best = { lab: lab, p: pr }; });
          if (!best || best.lab !== c.leader) return;   /* a new leader waits for the server pass, which keeps the history straight */
          var dp = best.p - c.p; if (Math.abs(dp) < 0.05) return;
          c.d24 = Math.round(((c.d24 || 0) + dp) * 10) / 10; c.d1h = Math.round(((c.d1h || 0) + dp) * 10) / 10; c.d15 = Math.round(((c.d15 || 0) + dp) * 10) / 10; c.p = best.p;
          if (c.spark && c.spark.length) c.spark = c.spark.concat([[Math.floor(Date.now() / 6e4), best.p]]); moved = true; });
        if (moved) paint();
        DIRECT.timer = setTimeout(pollPM, cadence());
      })
      .catch(function (err) {
        DIRECT.fails++;
        if (typeof err !== "number" && DIRECT.fails >= 3) { DIRECT.off = true; DIRECT.ok = false; return; }   /* refused by the browser (CORS): server copy only */
        DIRECT.timer = setTimeout(function () { pollPM((retry || 0) + 1); }, retry === 1 ? 60e3 : retry ? cadence() : 10e3);
      });
  }

  /* ---------- data in ---------- */
  function take(P) { if (!P || !P.cards) return; S = JSON.parse(JSON.stringify(P)); paint(); if (!DIRECT.timer && !DIRECT.off) DIRECT.timer = setTimeout(pollPM, 4000); }
  root.addEventListener("desk:pred", function (e) { take(e.detail); });
  if (root.DESK_PRED) setTimeout(function () { take(root.DESK_PRED); }, 0);
  doc.addEventListener("click", function (ev) {
    var t = ev.target;
    if (S && t.closest && t.closest(".tab-btn,[data-gnav],[data-nav],.sn-row,a[href^='#']")) setTimeout(paint, 120);   /* page switches show/hide the section */ if (!t.closest || !t.closest("#pw-rail")) return;
    var f = t.closest("[data-pwf]"); if (f) { F = f.getAttribute("data-pwf"); ROT.id = null; ROT.at = Date.now(); SECH = ""; paint(); return; }
    var ww = t.closest("[data-pww]"); if (ww) { PW_W = ww.getAttribute("data-pww"); ROT.id = null; ROT.at = Date.now(); SECH = ""; paint(); return; }
    var st = t.closest("[data-pwstep]"); if (st) { step(+st.getAttribute("data-pwstep")); return; }
    var d = t.closest("[data-pwdesk]"); if (d && root.EVENTS && EVENTS.openAt) { EVENTS.openAt(d.getAttribute("data-pwdesk"), "d14"); }
  });
  function step(n) { if (!VIS.length) return; var i = VIS.indexOf(ROT.id); ROT.id = VIS[((i < 0 ? 0 : i) + n + VIS.length) % VIS.length]; ROT.at = Date.now(); paint(); }
  setInterval(function () {   /* rotate: paused while the pointer is on the tile, the tab is hidden or the Desk is not showing */
    if (!S || !SEC || doc.hidden || !onDesk() || SEC.matches(":hover") || Date.now() - ROT.at < 14500) return; step(1); }, 1000);
  setInterval(fillCd, 30000);
  setInterval(function () { if (S) paint(); }, 60000);   /* release windows open and close on the clock */

  var css = doc.createElement("style");
  css.textContent = "#panel-desk .dk-side .pw-rail{margin:0}.pw-rail .kr-hd{align-items:center}.pw-pg{margin-left:auto;display:inline-flex;align-items:center;gap:4px}.pw-pg i{font:600 11px 'IBM Plex Sans',sans-serif;font-style:normal;color:#9fb0c7;font-variant-numeric:tabular-nums;min-width:38px;text-align:center}.pw-pg button{width:22px;height:22px;border-radius:6px;border:1px solid rgba(130,170,230,.2);background:rgba(22,33,50,.7);color:#d6e2f2;cursor:pointer;font-size:14px;line-height:1}.pw-pg button:hover{border-color:#2f7bff}.pw-rail .pw-chips{display:grid;grid-template-columns:repeat(5,1fr);gap:3px;margin-bottom:7px}.pw-rail .pw-chips button{background:rgba(22,33,50,.7);border:1px solid rgba(130,170,230,.16);color:#b9c5d6;border-radius:8px;padding:5px 2px;font:600 11px 'IBM Plex Sans',sans-serif;cursor:pointer}" +
    ".pw-rail .pw-chips button[aria-selected=true]{background:rgba(47,123,255,.18);border-color:#2f7bff;color:#fff}" +
    ".pw-c{border:1px solid rgba(130,170,230,.14);border-radius:10px;padding:8px 9px;margin-bottom:6px;background:rgba(14,22,36,.55);transition:box-shadow .25s}.pw-c.feat{border-color:rgba(233,185,73,.38);background:linear-gradient(120deg,rgba(233,185,73,.10),rgba(14,22,36,.6))}" +
    ".pw-c.pw-fl{box-shadow:0 0 0 1px #2f7bff,0 0 14px rgba(47,123,255,.35)}" +
    ".pw-h{display:flex;align-items:center;gap:5px;margin-bottom:4px}.pw-st{font:700 9.5px 'IBM Plex Sans',sans-serif;letter-spacing:.05em;text-transform:uppercase;padding:1px 6px;border-radius:4px;color:#fff;background:#3b4b66}" +
    ".pw-st.s-live{background:#d64545}.pw-st.s-trending{background:#c97a1c}.pw-st.s-watch{background:#2f6bd6}.pw-st.s-quiet{background:#3b4b66}.pw-st.s-stale{background:#5b5b5b}.pw-st.s-settled{background:#2d6a4f}" +
    ".pw-src{font:600 10px 'IBM Plex Sans',sans-serif;padding:1px 6px;border-radius:4px;border:1px solid rgba(160,190,230,.3);color:#cfe0ff}.pw-src.ks{border-color:rgba(46,229,157,.35);color:#9be3c3}" +
    ".pw-cd{margin-left:auto;color:#f3d27a;font:600 11.5px 'IBM Plex Sans',sans-serif;font-variant-numeric:tabular-nums}" +
    ".pw-ev{display:block;color:#e6edf6;font:600 12.5px/1.3 'IBM Plex Sans',sans-serif;text-decoration:none}.pw-ev:hover{text-decoration:underline}.pw-w{color:#8f9db3;font-size:11px;margin:2px 0 4px}" +
    ".pw-cal{background:none;border:0;padding:0;color:#9fd0ff;font:inherit;cursor:pointer}" +
    ".pw-m{display:flex;align-items:flex-end;justify-content:space-between;gap:8px}.pw-lead{min-width:0}.pw-lead small{display:block;font-size:10px;color:#8494aa;text-transform:uppercase;letter-spacing:.05em}.pw-lead b{color:#f3f7fc;font-size:13px}" +
    ".pw-p{font:700 28px/1 'IBM Plex Sans',sans-serif;color:#fff;font-variant-numeric:tabular-nums}.pw-p i{font-style:normal;font-size:15px;color:#aab8cb;margin-left:1px}.pw-c:not(.feat) .pw-p{font-size:22px}" +
    ".pw-r{display:flex;flex-wrap:wrap;align-items:center;gap:4px 5px;margin-top:5px}.pw-d{font:700 11.5px 'IBM Plex Sans',sans-serif;font-variant-numeric:tabular-nums}.pw-d.up{color:#2ee59d}.pw-d.dn{color:#ff6b81}.pw-d.fl{color:#8f9db3}.pw-dl{font-size:10px;color:#8494aa;margin-right:4px}" +
    ".pw-sp{margin-left:auto;width:84px;height:24px}.pw-sp path{fill:none;stroke-width:1.6}.pw-sp path.up{stroke:#2ee59d}.pw-sp path.dn{stroke:#ff6b81}" +
    ".pw-f{display:flex;justify-content:space-between;gap:8px;margin-top:4px;font-size:10.5px;color:#8494aa}.pw-f span:last-child{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:60%}" +
    ".pw-rail .pw-wins{grid-template-columns:repeat(4,1fr)}.pw-rail .pw-wins small.pw-n{font:700 10px 'IBM Plex Sans',sans-serif;min-width:16px;padding:0 4px;border-radius:3px;background:#2f6bd6;color:#fff}.pw-rail .pw-wins small.pw-n.z{background:#3b4b66}" +
    ".pw-mn{margin:7px 0 0;padding:6px 8px;border-radius:8px;background:rgba(130,170,230,.07);font-size:12px;line-height:1.45;color:#dbe5f2}.pw-mn b{display:inline-block;margin-right:4px;padding:0 6px;border-radius:4px;font:700 10.5px 'IBM Plex Sans',sans-serif;color:#fff}" +
    ".pw-mn .mk-good{background:#1f8f5a}.pw-mn .mk-bad{background:#c0392b}.pw-mn .mk-flat{background:#55657c}.pw-mn .mk-tight{background:#b7791f}.pw-mn .mk-easy{background:#2f6bd6}" +
    "html[data-theme=light] .pw-mn{background:#eef2f8;color:#223}" +
    ".pw-an{margin:6px 0 0;font-size:11.5px;line-height:1.4;color:#c9d4e3}.pw-ft{margin:6px 2px 0;font-size:10.5px;color:#7f8ea4}" +
    "html[data-theme=light] .pw-c{background:#f6f8fb;border-color:#d6dde8}html[data-theme=light] .pw-c.feat{background:linear-gradient(120deg,#fff6df,#f6f8fb)}html[data-theme=light] .pw-ev,html[data-theme=light] .pw-lead b,html[data-theme=light] .pw-p{color:#121a26}" +
    "html[data-theme=light] .pw-an{color:#334}html[data-theme=light] .pw-d.up{color:#0d8a4f}html[data-theme=light] .pw-d.dn{color:#c2253e}" +
    "@media (prefers-reduced-motion:reduce){.pw-c{transition:none}}";
  doc.head.appendChild(css);
  root.PREDWATCH = { take: take, paint: paint, exp: expFor, vs: vs, _s: function () { return S; } };
})(window);

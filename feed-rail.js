/* feed-rail.js — one Feed panel, the same on every tab.
   Source: the desk's milestone feed (events-ui.js — data arrivals, macro prints, central-bank documents and decisions,
   open-interest and wall moves, level crossings, world alerts, legislation and earnings due). Every item is tagged
   (Corn · Wheat · Soybeans · USD/CAD · Macro · Central banks · World · Legislation · Earnings) and the panel opens on the
   tab you are on (Corn tab → Corn). Breaking items are red, pinned to the top for 2 hours and pop a notification.
   Tabs with a right rail get the panel at the top of the rail; full-width tabs get it as a docked drawer on the right. */
(function () {
  "use strict";
  var TAGS = [["all", "All"], ["wires", "Wires"], ["agri", "Agri"], ["corn", "Corn"], ["wheat", "Wheat"], ["soybeans", "Soybeans"], ["fx", "USD/CAD"], ["macro", "Macro"], ["cb", "Central banks"], ["world", "World"], ["energy", "Energy"], ["metals", "Metals"], ["leg", "Legislation"], ["earn", "Earnings"]];
  var TN = {}; TAGS.forEach(function (t) { TN[t[0]] = t[1]; });
  var TC = { corn: "#e8b93d", wheat: "#d9a066", soybeans: "#3fb97f", fx: "#38b6c9", macro: "#6ea8ff", cb: "#9b8cff", world: "#ff8a84", leg: "#c9a3ff", earn: "#f5c542", energy: "#f08a5d", metals: "#d4b25a", wires: "#9fb4cf" };
  var DEF = { corn: "corn", wheat: "wheat", soybeans: "soybeans", fx: "fx", world: "world", policy: "cb", earnings: "earn", briefing: "all", events: "all", intel: "agri" };
  var LOADED = Date.now();   /* news older than the page never pops a notification, however late the stored feed arrives */
  var FM = "all"; try { FM = localStorage.getItem("desk.feedmode") || "all"; } catch (e) {}   /* All | Agri intel (owner, Nov 22 2026) */
  var pick = {}, seen = {}, firstPass = true, lastSig = "", lastCtx = "", lastPaint = 0, ONLY = true;
  try { ONLY = localStorage.getItem("desk.feedall") !== "1"; } catch (e) {}
  function esc(s) { return DeskCore.esc(s); }
  function hm(t) { return HF.format(new Date(t)) + " ET"; }   /* every time on the desk is Eastern (owner, Nov 23 2026) */
  function hmr(t) { return HF.format(new Date(t)); }          /* row time: the Feed header says ET (one-line rows, owner, Dec 19 2026) */
  /* one-line rows (owner, Dec 19 2026): a short source tag in its own column; the full name stays in the title */
  var SRC_TAG = { "Desk alert": "ALERT", "Desk data": "DATA", "Options": "OPT", "Macro data": "MACRO", "Earnings": "EARN", "Price alert": "PRICE" };
  function srcB(s) { s = String(s || ""); var k = SRC_TAG[s] || (/^Wire\b/.test(s) ? "WIRE" : s.split(/[\s·—–-]+/)[0].toUpperCase().slice(0, 7));
    return '<b class="fs-src" data-k="' + esc(k.toLowerCase()) + '" title="' + esc(s) + '">' + esc(k) + "</b>"; }
  var DF = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto", year: "numeric", month: "2-digit", day: "2-digit" }), HF = new Intl.DateTimeFormat("en-US", { timeZone: "America/Toronto", hour: "numeric", minute: "2-digit" });
  function day(t) { return DF.format(new Date(t)); }
  function tab() { var a = document.querySelector(".tab-panel.active"); return a ? a.id.replace("panel-", "") : "corn"; }
  var WIRE_OK = null;   /* ids of wire alerts the server still sends; a stored one it has withdrawn is hidden */
  function feed() { try { return ((window.EVENTS && EVENTS._feed && EVENTS._feed()) || []).filter(function (m) { var id = m.id || ""; return !(WIRE_OK && /^al\|wire\|/.test(id) && !WIRE_OK[id]); }); } catch (e) { return []; } }

  function tagsOf(m) {
    var t = {}, g = (m.go || "").split("@")[0].split(":")[0], h = (m.h || "").replace(/<[^>]+>/g, " ");
    if (/^(corn|wheat|soybeans)$/.test(g)) t[g] = 1;
    if (/\bcorn\b/i.test(h)) t.corn = 1; if (/\bwheat\b/i.test(h)) t.wheat = 1; if (/soybean|\bsoy\b|\bbeans\b/i.test(h)) t.soybeans = 1;
    if (/CBOT|grains?\b|WASDE|export sales|Commitments of Traders — grains|Options open interest|fundamentals|settlements/i.test(h)) { t.corn = t.wheat = t.soybeans = 1; }
    if (g === "fx" || /USD\/CAD|Canadian dollar|\bCAD\b/.test(h)) t.fx = 1;
    if (m.k === "release" || /^macro:/.test(m.go || "") || /^\s*(US|Canada) /.test(h)) t.macro = 1;
    if (m.k === "policy" || g === "policy" || /Federal Reserve|Bank of Canada|ECB|Bank of England|Bank of Japan|central bank|\bFed\b|\bFed's|\bFOMC\b|\bBoC\b/i.test(h)) t.cb = 1;
    if (m.k === "world" || g === "world") t.world = 1;
    if (g === "briefing" || /Commons|Congress|hearing|House floor|Senate/i.test(h)) t.leg = 1;
    if (g === "earnings" || /earnings/i.test(h)) t.earn = 1;
    if (/WTI crude|\bcrude\b|\bOPEC|\boil (price|output|supply)/i.test(h)) t.energy = 1;
    if (/\b(Gold|Silver)\b/.test(h)) t.metals = 1;
    if (m.k === "alert" && /S&P 500|Nasdaq|Dow Jones|S&P\/TSX|Euro Stoxx|FTSE|US Dollar Index/.test(h)) t.world = 1;
    if (m.k === "wire") t.wires = 1;
    if (!Object.keys(t).length) t.macro = 1;
    return t;
  }
  /* item metadata (chunk 3): when it happened vs when the desk got it, why it matters, where it came from */
  var META = {};
  var BREAK_H = 3;   /* "breaking" lasts 3 hours from the event, then the item is a plain entry */
  function breaking(m) {
    var h = (m.h || "").replace(/<[^>]+>/g, " "), mt = META[m.id] || {};
    if (mt.undated) return false;                                  /* no publication time: never breaking */
    if (Date.now() - m.t > BREAK_H * 3600e3) return false;
    /* desk rule: only confirmed intraday breaks, new market-moving announcements, macro prints and central-bank decisions */
    if (day(m.t) !== day(Date.now())) return false;   /* breaking means today's (ET) news only; older items stay in the feed as plain entries */
    return m.k === "alert" || m.k === "release" || (m.k === "policy" && /statement|decision|HIKE|CUT|HOLD|minutes/i.test(h)) || /Federal Reserve: |Bank of Canada: /.test(h);
  }
  function matches(m, f) { var t = m._t || (m._t = tagsOf(m)); return f === "all" || (f === "agri" ? t.corn || t.wheat || t.soybeans : t[f]); }

  /* One clean stream: source · time, then the plain headline. Newest on top, nothing dated in the future, no tags. */
  function plain(h) { var d = document.createElement("div"); d.innerHTML = h || ""; return (d.textContent || "").replace(/\s+/g, " ").trim(); }
  function itemOf(m) {
    var d = document.createElement("div"); d.innerHTML = m.h || "";
    var src = "", txt = "", url = "", sEl = d.querySelector(".fr-src"), a = d.querySelector("a[href^='http']");
    if (sEl) { src = sEl.textContent.trim(); sEl.remove(); }
    if (a) { url = a.getAttribute("href"); }
    d.querySelectorAll(".fr-lnk,small").forEach(function (x) { x.remove(); });
    if (m.k === "alert" || m.k === "release") {
      var b = d.querySelector("b"); txt = plain(b ? b.innerHTML : m.h).replace(/^\[(BREAKING|PRICE ALERT)\]\s*[–-]\s*/, "");
      var tr = d.querySelector(".fr-al div"); var tt = tr ? plain(tr.innerHTML).replace(/^Trigger\s*/i, "") : "";
      if (tt && m.k !== "release" && !/earnings/i.test(txt) && tt.toLowerCase().indexOf(txt.toLowerCase().slice(0, 30)) < 0) txt += " — " + tt;
      if (!src) src = m.k === "release" ? "Macro data" : /earn/.test(m.go || "") ? "Earnings" : /PRICE ALERT/.test(m.h) ? "Price alert" : "Desk alert";
    } else txt = plain(d.innerHTML);
    if (!src) src = { policy: "Central bank", data: "Desk data", oi: "Options", level: "Price alert", world: "World markets", wire: "Wire" }[m.k] || "Desk";
    return { src: src, txt: txt, url: url };
  }
  /* green or red background by direction; anything without a clear direction stays neutral */
  function tone(m, txt) {
    var t = plain(m.h || "") + " " + txt;
    if (/\bmixed\b|inconclusive/i.test(t)) return ""; if (/\bbullish\b/i.test(t)) return " pos"; if (/\bbearish\b/i.test(t)) return " neg";
    if (/\bbeat\b|\bbeats\b/i.test(t) && !/\bmiss/i.test(t)) return " pos"; if (/\bmiss(es|ed)?\b/i.test(t) && !/\bbeat/i.test(t)) return " neg";
    var pm = t.match(/(^|[\s(])([+\u2212-])\d[\d.,]*\s?(%|bps?|pips|¢)/);   /* a printed signed move decides the colour; words only when there is none */
    if (pm) return pm[2] === "+" ? " pos" : " neg";
    var up = /(^|[\s(])\+\d/.test(t) || /\b(surge|soar|jump|rall(y|ies)|gain|rise|rises|rose|climb|higher|boost|upgrade|record high|week high|approv|agree(s|d|ment)|deal\b|ceasefire|truce|lifts? (a |the )?ban|eases?\b|recover|surplus|strong demand|exports? (up|rise))/i.test(t),
        dn = /(^|[\s(])[−-]\d/.test(t) || /\b(plunge|tumble|slump|sink|sank|drop|fall|falls|fell|decline|lower|cut|cuts|downgrade|crash|week low|lowest|recall|warning|threat|attack|missile|strike[sd]?\b|ban(s|ned)?\b|sanction|tariff|halt|shortage|drought|flood|outbreak|default|deficit|layoff|bankrupt|probe|lawsuit|irregularit)/i.test(t);
    return up && !dn ? " pos" : dn && !up ? " neg" : "";
  }
  function dot(t) { return t === " pos" ? '<i class="fs-dot pos" title="Positive"></i>' : t === " neg" ? '<i class="fs-dot neg" title="Negative"></i>' : '<i class="fs-dot" title="Neutral"></i>'; }
  var STOP = { the: 1, a: 1, an: 1, of: 1, in: 1, on: 1, to: 1, for: 1, and: 1, as: 1, at: 1, by: 1, with: 1, from: 1, is: 1, its: 1, after: 1, says: 1, said: 1 };
  function words(t) { return t.toLowerCase().replace(/[^a-z0-9% ]/g, " ").split(/\s+/).filter(function (w) { return w.length > 2 && !STOP[w]; }); }
  var CHIP = { corn: "Corn", wheat: "Wheat", soybeans: "Soybeans", fx: "USD/CAD", cb: "Central banks", energy: "Energy", metals: "Metals", earn: "Earnings", leg: "Legislation" };
  function chips(m) { var t = m._t || (m._t = tagsOf(m)), o = [];
    if (t.corn && t.wheat && t.soybeans) o.push("Grains"); else ["corn", "wheat", "soybeans"].forEach(function (k) { if (t[k]) o.push(CHIP[k]); });
    ["fx", "cb", "energy", "metals", "earn", "leg"].forEach(function (k) { if (t[k]) o.push(CHIP[k]); });
    if (!o.length && t.macro && m.k !== "wire") o.push("Macro");
    return o.slice(0, 3).map(function (c) { return '<i class="fs-c">' + c + "</i>"; }).join(""); }
  /* Global Commodity Intelligence (intel.json, the Intelligence tab's feed) as feed rows: newest first, source, time, link,
     the crops it touches and the desk's read of the price direction */
  var BIAS = { bullish: ["▲ supportive", "up"], bearish: ["▼ pressure", "dn"], mixed: ["◆ mixed", ""], watch: ["● watch", ""] };
  var CROPN = { corn: "Corn", soybeans: "Soybeans", wheat: "Wheat" };
  function intelRows(days) {
    var D = window.INTEL && INTEL._data && INTEL._data(); if (!D || !D.items) return [];
    var lim = Date.now() - days * 864e5;
    return D.items.filter(function (i) { var t = Date.parse(i.ts || i.seen || 0); return t && t >= lim && t <= Date.now() + 60000; }).map(function (i) {
      var t = Date.parse(i.ts || i.seen), imp = i.impact || {}, ks = ["corn", "soybeans", "wheat"].filter(function (c) { return imp[c]; });
      var b = ks.length ? imp[ks[0]].bias : null, bb = BIAS[b] || null;
      return { intel: 1, t: t, id: "in|" + i.id, src: i.source || (i.verified ? "Official" : "Intel"), url: i.url, txt: i.title, verified: i.verified,
        crops: ks.map(function (c) { return CROPN[c]; }), bias: bb, why: i.why || "", alert: i.alert || i.material, kc: i.kind === "data" && i.key ? i.key : null };
    });
  }
  function intelLi(r, now) {
    var tm = day(r.t) === day(now) ? hmr(r.t) : new Date(r.t).toLocaleDateString("en-US", { timeZone: "America/Toronto", month: "short", day: "numeric" }) + " " + hmr(r.t);
    var chipsH = (r.crops.length === 3 ? ['<i class="fs-c">Grains</i>'] : r.crops.map(function (c) { return '<i class="fs-c">' + c + "</i>"; })).join("") + (r.verified ? '<i class="fs-c fs-v">Verified</i>' : "");
    var body = r.url ? '<a class="fs-t" href="' + (window.safeUrl ? safeUrl(r.url) : "#") + '" target="_blank" rel="noopener noreferrer">' + esc(r.txt) + ' <span class="fs-ext">↗</span></a>' : '<div class="fs-t">' + esc(r.txt) + "</div>";
    return '<li class="fs-i fs-in' + (r.alert ? " br" : "") + '" data-id="' + esc(r.id) + '" data-t="' + r.t + '"><div class="fs-h">' + dot(r.bias ? (r.bias[1] === "up" ? " pos" : r.bias[1] === "dn" ? " neg" : "") : tone({ h: r.txt }, r.why || "")) + srcB(r.src) + chipsH + "<span>" + tm + "</span></div>" + body +
      (r.bias ? '<div class="fs-s">Agri read: <b class="' + r.bias[1] + '">' + r.bias[0] + "</b>" + (r.crops.length ? " · " + esc(r.crops.join(", ")) : "") + "</div>" : "") + (r.why ? '<div class="fs-why"><b>Why it matters</b> ' + esc(r.why) + "</div>" : "") + (r.n ? '<div class="fs-s">+' + r.n + " more report" + (r.n > 1 ? "s" : "") + " of the same story (" + esc(r.more.slice(0, 3).join(", ")) + ")</div>" : "") + "</li>";
  }
  function modeBar() {
    var D = window.INTEL && INTEL._data && INTEL._data(), n = D && D.items ? intelRows(2).length : 0, nb = catRows("bonds", 2).length, nt = catRows("trade", 2).length;
    function bt(k, lab, c) { return '<button type="button" role="tab" data-frm="' + k + '" aria-selected="' + (FM === k) + '">' + lab + (c ? " <small>" + c + " in 48h</small>" : "") + "</button>"; }
    return '<div class="fr-modes" role="tablist" aria-label="Feed view">' + bt("all", "All") + bt("agri", "Agri intel", n) + bt("bonds", "Bonds &amp; yields", nb) + bt("trade", "Trade &amp; tariffs", nt) + "</div>";
  }
  /* Bonds & yields and Trade & tariffs (owner, Dec 2): the North America briefing's "Central bank & rates" and "Trade & tariffs"
     wires (US, Canada, cross-border desks) plus desk-feed items on the same subjects, newest first, one row per story */
  var CATRX = { bonds: /\b(yields?|treasur(y|ies)|bonds?|gilts?|bunds?|JGBs?|T-bills?|curve|auction|basis points|bps?\b|Fed\b|Fed's|FOMC|Federal Reserve|Bank of Canada|BoC\b|ECB|BoJ|Bank of England|rate (cut|hike|decision)s?|rate[- ]hikes?|rate[- ]cuts?|policy rate|interest[- ]rates?|CORRA|SOFR|Macklem|Lagarde|Ueda|Bessent|hawkish|dovish|monetary|inflation|\bCPI\b)/i,
    trade: /tariff|\btrade (deal|war|talks|deficit|surplus|balance|agreement|policy|tensions?|data)|\bexports?\b|\bimports?\b|USMCA|CUSMA|customs|\bduties\b|\bduty\b|sanction|\bWTO\b|anti-dumping|countervailing|quota/i };
  var ITC = {};   /* itemOf() parses HTML: once per feed item */
  setInterval(function () { if (Object.keys(ITC).length > 3000) ITC = {}; }, 600000);
  var CATSEC = { bonds: "policy", trade: "trade" }, CATTAG = { bonds: "rates", trade: "trade" };
  function catRows(kind, days) {
    var lim = Date.now() - days * 864e5, out = [], seen = {}, rx = CATRX[kind];
    function add(r) { var k = (r.url || r.txt).toLowerCase().slice(0, 90); if (seen[k] || !(r.t >= lim) || r.t > Date.now() + 60000) return; seen[k] = 1; out.push(r); }
    var J = window.BRIEFING && BRIEFING._data && BRIEFING._data();
    if (J && J.desks) ["us", "ca", "both"].forEach(function (dk) { var d = J.desks[dk]; if (!d) return;
      ((d.sections && d.sections[CATSEC[kind]]) || []).concat((d.top || []).filter(function (c) { return (c.tags || []).indexOf(CATTAG[kind]) >= 0 || rx.test(c.title || ""); })).forEach(function (c) {
        if (!rx.test(c.title || "")) return;   /* the briefing files by desk; only stories that are actually about rates / trade */
        add({ t: Date.parse(c.ts), src: "Wire · " + ({ us: "US", ca: "Canada", both: "US–Canada" })[dk], txt: c.title, url: c.url, why: c.why || "", n: c.n || 1 }); }); });
    feed().forEach(function (m) { var ck = m.id + "|" + m.t, it = ITC[ck] || (ITC[ck] = itemOf(m)); if (!it.txt || !rx.test(it.txt)) return; add({ t: m.t, src: it.src, txt: it.txt, url: it.url, why: (META[m.id] || {}).why || "", n: 1 }); });
    return out.sort(function (a, b) { return b.t - a.t; });
  }
  function ysnap() {   /* Bonds & yields: today's US/Canada 2Y and 10Y and the 10Y spread, change on the day (bp) */
    var Y = window.DATA && DATA.fx && DATA.fx.ysm, H = Y && Y.hist; if (!H || H.length < 2) return "";
    var a = H[H.length - 1], b = H[H.length - 2], f = function (c, t) { var v = a[c] && a[c][t], p = b[c] && b[c][t]; return v == null ? null : [v, p == null ? null : (v - p) * 100]; };
    var bp = function (x) { return x == null ? "" : '<small class="' + (x > 0 ? "up" : x < 0 ? "dn" : "") + '">' + (x > 0 ? "+" : x < 0 ? "−" : "") + Math.abs(Math.round(x)) + " bp</small>"; };
    var cells = [["US 2Y", f("us", "2Y")], ["US 10Y", f("us", "10Y")], ["CA 2Y", f("ca", "2Y")], ["CA 10Y", f("ca", "10Y")]].map(function (x) { return x[1] ? "<span><b>" + x[0] + "</b> " + x[1][0].toFixed(2) + "% " + bp(x[1][1]) + "</span>" : ""; }).join("");
    var u = f("us", "10Y"), c = f("ca", "10Y"), sp = u && c ? (u[0] - c[0]) * 100 : null, sp0 = u && c && u[1] != null && c[1] != null ? sp - (u[1] - c[1]) : null;
    return '<div class="fr-ys" title="Official closes ' + esc(a.d) + ' (US Treasury par curve; Bank of Canada). Desk › US vs Canada yields has every tenor.">' + cells + (sp != null ? "<span><b>10Y spread</b> " + (sp > 0 ? "+" : "") + Math.round(sp) + " bp " + bp(sp0 != null ? sp - sp0 : null) + "</span>" : "") + '<em>close ' + esc(a.d) + "</em></div>";
  }
  function catHTML(kind) {
    var now = Date.now(), R = catRows(kind, 7).slice(0, 120), lab = kind === "bonds" ? "Bonds &amp; yields" : "Trade &amp; tariffs";
    var li = R.map(function (r) { var tm = day(r.t) === day(now) ? hmr(r.t) : new Date(r.t).toLocaleDateString("en-US", { timeZone: "America/Toronto", month: "short", day: "numeric" }) + " " + hmr(r.t), tn = tone({ h: r.txt }, "");
      return '<li class="fs-i' + tn + '" data-t="' + r.t + '"><div class="fs-h">' + dot(tn) + srcB(r.src) + "<span>" + tm + "</span></div>" +
        (r.url ? '<a class="fs-t" href="' + (window.safeUrl ? safeUrl(r.url) : "#") + '" target="_blank" rel="noopener noreferrer">' + esc(r.txt) + ' <span class="fs-ext">↗</span></a>' : '<div class="fs-t">' + esc(r.txt) + "</div>") +
        (r.n > 1 ? '<div class="fs-s">+' + (r.n - 1) + " more report" + (r.n > 2 ? "s" : "") + " of the same story</div>" : "") + (r.why ? '<div class="fs-why"><b>Why it matters</b> ' + esc(r.why) + "</div>" : "") + "</li>"; }).join("");
    return '<div class="fr-head"><span class="fr-title">Feed</span><span class="fr-live"><i></i>' + lab + "</span></div>" + modeBar() + (kind === "bonds" ? ysnap() : "") +
      '<ul class="fr-list fs">' + (li || '<li class="fr-empty">No ' + lab + " stories in the last 7 days.</li>") + "</ul>" +
      '<div class="fr-foot">' + lab + " · last 7 days · newest first · North America briefing wires and desk feed</div>";
  }
  function foldIntel(R) {   /* the same story from several outlets within 2 days is one row with "+N more reports" */
    var K2 = [];
    R.forEach(function (r) { var w = words(r.txt), hit = null;
      for (var i = 0; i < K2.length && !hit; i++) { var o = K2[i]; if (Math.abs(o.t - r.t) > 1728e5) continue; var inter = w.filter(function (x) { return o._w.indexOf(x) >= 0; }).length, uni = w.length + o._w.length - inter; if (uni && inter / uni >= 0.45) hit = o; }
      if (hit) { hit.n = (hit.n || 0) + 1; if (hit.more.indexOf(r.src) < 0) hit.more.push(r.src); } else { r._w = w; r.more = []; K2.push(r); } });
    return K2;
  }
  function agriHTML() {
    var now = Date.now(), R = intelRows(14).sort(function (a, b) { return b.t - a.t; }), seen2 = {};
    R = foldIntel(R).slice(0, 120);
    var D = window.INTEL && INTEL._data && INTEL._data();
    return '<div class="fr-head"><span class="fr-title">Feed</span><span class="fr-live" title="When the intelligence server last ran"><i></i>intel · ' + (D && D.updated_at ? hm(Date.parse(D.updated_at)) : "—") + "</span></div>" + modeBar() +
      '<ul class="fr-list fs">' + (R.length ? R.map(function (r) { return intelLi(r, now); }).join("") : '<li class="fr-empty">' + (D ? "No agri intelligence in the last 14 days." : "Loading global commodity intelligence…") + "</li>") + "</ul>" +
      '<div class="fr-foot">Global Commodity Intelligence · last 14 days · newest first · official figures marked Verified · the agri read is rule-based, not a trading signal</div>';
  }
  function cardHTML(ctx) {
    if (FM === "agri") return agriHTML();
    if (FM === "bonds" || FM === "trade") return catHTML(FM);
    var now = Date.now(), seen = {}, kept = [];
    var L = feed().filter(function (m) { return m.t <= now + 60000; }).slice().sort(function (a, b) { return b.t - a.t; });
    /* the same story from several sources within 3 hours is one row with "+N" (FEED-05/08) */
    L.forEach(function (m) {
      var it = itemOf(m); if (!it.txt) return;
      var key = it.txt.toLowerCase().slice(0, 80); if (seen[key]) return; seen[key] = 1;
      var w = words(it.txt), nums = (it.txt.match(/\d[\d.,]*/g) || []).sort().join("|"), hit = null;
      if (m.k === "wire" || m.k === "alert") for (var i = 0; i < kept.length && !hit; i++) { var o = kept[i]; if (o.m.k !== "wire" && o.m.k !== "alert") continue; if (Math.abs(o.m.t - m.t) > 3 * 3600e3) continue;
        if (nums && o.nums && nums !== o.nums) continue;   /* different figures = a different print (corn vs soybean stocks), never folded */
        var inter = w.filter(function (x) { return o.w.indexOf(x) >= 0; }).length, uni = w.length + o.w.length - inter; if (uni && inter / uni >= 0.4) hit = o; }
      if (hit) { var ms = (META[m.id] || {}).src || it.src; if (hit.more.indexOf(ms) < 0) hit.more.push(ms); hit.n = (hit.n || 0) + 1; return; }
      kept.push({ m: m, it: it, w: w, nums: nums, more: [] });
    });
    var rows = kept.map(function (K) {
      var m = K.m, it = K.it, mt = META[m.id] || {};
      var tm = mt.undated ? "time unknown" : day(m.t) === day(now) ? hmr(m.t) : new Date(m.t).toLocaleDateString("en-US", { timeZone: "America/Toronto", month: "short", day: "numeric" }) + " " + hmr(m.t);
      var lag = mt.seen && !mt.undated && mt.seen - m.t > 10 * 60000 ? '<span class="fs-lag" title="When the desk detected it">· seen ' + hm(mt.seen) + "</span>" : "";
      var extra = (mt.why ? '<div class="fs-why"><b>Why it matters</b> ' + esc(mt.why) + "</div>" : "") + (mt.src && m.k === "alert" ? '<div class="fs-s">Source: ' + esc(mt.src) + "</div>" : "") +
        (K.n ? '<div class="fs-s">+' + K.n + " more report" + (K.n > 1 ? "s" : "") + " of the same story" + (K.more.length ? " (" + esc(K.more.slice(0, 3).join(", ")) + ")" : "") + "</div>" : "");
      var go = !it.url && m.go ? ' data-evgo="' + esc(m.go) + '" role="link" tabindex="0"' : "";
      var body = it.url ? '<a class="fs-t" href="' + (window.safeUrl ? safeUrl(it.url) : "#") + '" target="_blank" rel="noopener noreferrer">' + esc(it.txt) + "</a>" : '<div class="fs-t">' + esc(it.txt) + "</div>";
      return '<li class="fs-i' + (breaking(m) ? " br" : "") + tone(m, it.txt) + (go ? " go" : "") + '"' + go + ' data-id="' + esc(m.id) + '" data-t="' + m.t + '"><div class="fs-h">' + dot(tone(m, it.txt)) + srcB(it.src) + chips(m) + "<span>" + tm + lag + "</span></div>" + body + extra + "</li>";
    }).join("");
    /* All = the desk feed and the last 48 hours of agri intelligence, interleaved by time */
    var IR = foldIntel(intelRows(2).sort(function (a, b) { return b.t - a.t; })), parts = rows ? rows.split(/(?=<li class="fs-i)/) : [];
    if (IR.length) {
      var have = {}; kept.forEach(function (K) { have[K.it.txt.toLowerCase().slice(0, 70)] = 1; });
      var A = parts.map(function (h) { var m = /data-t="(\d+)"/.exec(h); return { t: m ? +m[1] : 0, h: h }; });
      IR.forEach(function (r) { var k = r.txt.toLowerCase().slice(0, 70); if (have[k]) return; have[k] = 1; A.push({ t: r.t, h: intelLi(r, now) }); });
      rows = A.sort(function (a, b) { return b.t - a.t; }).map(function (x) { return x.h; }).join("");
    }
    return '<div class="fr-head"><span class="fr-title">Feed</span><span class="fr-live" title="Time of the last live update this page received"><i></i>live · ' + (window.DESK_WIRES && DESK_WIRES.at ? hm(Date.parse(DESK_WIRES.at)) : "—") + "</span></div>" + modeBar() +
      '<ul class="fr-list fs">' + (rows || '<li class="fr-empty">Waiting for the first items…</li>') + "</ul>";
  }


  /* ---------- mounting ---------- */
  var drawer = null, dbtn = null;
  function host() {
    var P = document.querySelector(".tab-panel.active"); if (!P) return null;
    var r = P.querySelector("aside.rail, .rail"); return r || null;
  }
  /* open drawer pushes the page instead of covering it (wide screens); on phones it stays an overlay */
  function setOpen(on) { if (!drawer) return; drawer.classList.toggle("open", !!on); document.body.classList.toggle("fr-push", !!on); try { localStorage.setItem("desk.feedOpen", on ? "1" : "0"); } catch (e) {} window.dispatchEvent(new Event("resize")); }
  /* one docked right panel on every tab (owner, Nov 22 2026): expanded it pushes the page; contracted it is a slim "Feed" tab */
  function paint(force) {
    var ctx = tab(), html = cardHTML(ctx);
    document.querySelectorAll(".rail > .fr-card").forEach(function (c) { c.remove(); });   /* no second copy inside page rails */
    if (!drawer) {
      drawer = document.createElement("aside"); drawer.className = "fr-drawer fr-card"; drawer.setAttribute("aria-label", "Feed"); document.body.appendChild(drawer);
      dbtn = document.createElement("button"); dbtn.type = "button"; dbtn.className = "fr-dbtn"; dbtn.title = "Expand the feed"; document.body.appendChild(dbtn);
      dbtn.addEventListener("click", function () { setOpen(!drawer.classList.contains("open")); });
    }
    if (!drawer._init) { drawer._init = 1; var o = null; try { o = localStorage.getItem("desk.feedOpen"); } catch (e) {} setOpen(o == null ? innerWidth >= 1280 : o === "1" && innerWidth >= 1000); }
    if (drawer.getAttribute("data-ctx") !== ctx && drawer._h === html) drawer.setAttribute("data-ctx", ctx);   /* same feed on the new page: no rebuild (owner Dec 2: page switches lagged) */
    if (force || drawer._h !== html || drawer.getAttribute("data-ctx") !== ctx) { var sc = drawer.querySelector(".fr-list"), top = sc ? sc.scrollTop : 0;
      if (!drawer.querySelector(".fr-body")) { drawer.innerHTML = '<button class="fr-close" type="button" aria-label="Contract feed" title="Contract the feed">⟩</button><div class="fr-top"></div><div class="fr-body"></div>'; if (window.SIDE_TOP) setTimeout(SIDE_TOP.paint, 0); }
      drawer.querySelector(".fr-body").innerHTML = html; drawer._h = html; drawer.setAttribute("data-ctx", ctx);
      var sc2 = drawer.querySelector(".fr-list"); if (sc2) sc2.scrollTop = top; }
    var nb = feed().filter(function (m) { return breaking(m) && Date.now() - m.t < 2 * 3600000; }).length;
    dbtn.innerHTML = "⟨ Feed" + (nb ? ' <b>' + nb + "</b>" : "");
  }
  /* breaking items pop a red notification the moment they arrive (not for the items already stored when the page opens) */
  function watch() {
    var L = feed(), sig = L.length + "|" + (L[0] && L[0].id);
    L.forEach(function (m) {
      if (seen[m.id]) return; seen[m.id] = 1;
      if (!firstPass && breaking(m) && m.t >= LOADED - 300000 && window.DESK_LIVE && DESK_LIVE.toast) {
        window.__evNoLog = true;
        try { DESK_LIVE.toast('<span class="fr-tbk">BREAKING</span> ' + (m.k === "alert" ? (m.h.match(/^<b>[\s\S]*?<\/b>/) || [m.h])[0] + ' — ' + ((m.h.match(/<i>Trigger<\/i>([^<]*)/) || [, ''])[1]) : m.h)); } catch (e) {}
        window.__evNoLog = false;
      }
    });
    firstPass = false;
    /* repaint when the feed changes, the page changes, or every 30 s for the "x min ago" times — not every second */
    var ctx = tab(), now = Date.now();
    if (sig !== lastSig) { lastSig = sig; lastCtx = ctx; lastPaint = now; paint(true); }
    else if (ctx !== lastCtx || now - lastPaint > 30000 || !document.querySelector(".fr-card, .fr-drawer")) { lastCtx = ctx; lastPaint = now; paint(false); }
  }
  document.addEventListener("click", function (e) {
    var it = e.target.closest && e.target.closest(".fs-i[data-evgo]");
    if (it && window.evCtxShow) { var id = it.getAttribute("data-id"), mt = META[id] || {}, go = it.getAttribute("data-evgo") || "", tb = go.split(/[:@]/)[0];
      var key = /^(corn|wheat|soybeans)$/.test(tb) ? tb : null, sh = key && window.DATA && DATA.grains[key] && DATA.grains[key].fan ? (DATA.grains[key].near || {}).contract : null;
      evCtxShow({ tab: tb, key: key, t: +it.getAttribute("data-t"), src: ((it.querySelector(".fs-h b") || {}).title || (it.querySelector(".fs-h b") || {}).textContent), txt: mt.txt || (it.querySelector(".fs-t") || {}).textContent, contract: mt.contract, shown: (window.DATA && key && DATA.grains[key].fan && DATA.grains[key].fan.contract) || sh }); }
    var fm = e.target.closest && e.target.closest("[data-frm]"); if (fm) { e.preventDefault(); e.stopPropagation(); FM = fm.getAttribute("data-frm"); try { localStorage.setItem("desk.feedmode", FM); } catch (x) {} if (FM === "agri" && window.INTEL && INTEL.poll) INTEL.poll(); paint(true); return; }
    var b = e.target.closest && e.target.closest("[data-frf]"); if (b) { e.preventDefault(); e.stopPropagation(); pick[tab()] = b.getAttribute("data-frf"); paint(true); return; }
    var md = e.target.closest && e.target.closest("[data-frmode]"); if (md) { e.preventDefault(); e.stopPropagation(); ONLY = md.getAttribute("data-frmode") === "1"; try { localStorage.setItem("desk.feedall", ONLY ? "0" : "1"); } catch (x) {} paint(true); return; }
    if (e.target.closest && e.target.closest(".fr-close")) { setOpen(false); return; }
    if (e.target.closest && e.target.closest(".tab-btn")) setTimeout(function () { paint(false); }, 60);
  }, true);
  setInterval(watch, 1000); setTimeout(watch, 800);

  /* alert engine (server, fast lane) -> feed, in the desk format */
  /* chunk 4: each alert opens the card that shows its evidence */
  function dest(a) {
    var g = a.tag, x = ((a.head || "") + " " + (a.trigger || "")).toLowerCase();
    if (/^(corn|wheat|soybeans)$/.test(g)) return /open interest|\bwall\b|options/.test(x) ? g + ":deriv@.oi-snap-row" : g + ':overview@[data-src="grains_quote"]';
    if (g === "fx") return "fx:overview@#fx-spot-tile";
    if (g === "cb") return "policy:monitor";
    return GO[g] || "";
  }
  var GO = { corn: "corn:overview", wheat: "wheat:overview", soybeans: "soybeans:overview", fx: "fx:overview", energy: "fx:rates", metals: "world", world: "world", cb: "policy", macro: "briefing", earn: "earnings" };
  function etHM(iso) { var t = Date.parse(iso); return isNaN(t) ? "" : hm(t); }
  function alertHTML(a) {
    var imp = /^Bullish/.test(a.impact) ? "bull" : /^Bearish/.test(a.impact) ? "bear" : "mix";
    return "<b>[" + (a.kind === "news" ? "BREAKING" : "PRICE ALERT") + "] – " + esc(a.head.replace(/^(BREAKING|PRICE ALERT) – /, "")) + "</b>" +
      '<div class="fr-al"><div><i>Trigger</i>' + esc(a.trigger) + "</div>" +
      "<div><i>Market impact</i><span class=\"fr-imp " + imp + "\">" + esc(a.impact) + "</span>" + (a.status ? ' <span class="fr-st">' + esc(a.status) + "</span>" : "") + "</div>" +
      "</div>";
  }
  function ingest(list) {
    if (!window.EVENTS || !EVENTS.log || !list) return;
    WIRE_OK = {}; list.forEach(function (a) { if (a && a.id) WIRE_OK["al|" + a.id] = 1; });
    list.forEach(function (a) {
      if (!a || !a.id || !a.head) return;
      var ev = Date.parse(a.mt), seen = Date.parse(a.t), t = isFinite(ev) ? ev : isFinite(seen) ? seen : null;   /* order by when it happened, not when it was detected */
      META["al|" + a.id] = { seen: isFinite(seen) ? seen : null, why: a.why || "", src: a.src || "", undated: t == null, impact: a.impact || "", tag: a.tag, kind: a.kind,
        contract: ((a.head || "") + " " + (a.trigger || "")).match(/\b(Z[CSWM]|KE|ZL)[FGHJKMNQUVXZ]\d{2}\b/) ? RegExp.lastMatch : "", txt: (a.head || "").replace(/^(BREAKING|PRICE ALERT) – /, "") };
      EVENTS.log("alert", alertHTML(a), dest(a), "al|" + a.id, t == null ? Date.parse((window.DESK_WIRES && DESK_WIRES.at) || "") || Date.now() : t);
    });
  }
  window.addEventListener("desk:alerts", function (e) { ingest(e.detail); });
  /* newswires and official press rooms (fast lane, every ~2 min): plain items, linked to the release */
  function wires(W) {
    if (!window.EVENTS || !EVENTS.log || !W || !W.items) return;
    W.items.slice(0, 80).reverse().forEach(function (x) {
      if (!x || !x.id || !x.title) return;
      var pt = Date.parse(x.t); META["wr|" + x.id] = { undated: !isFinite(pt), src: x.src || "", tags: x.tags || [] };
      var u = /^https?:\/\//.test(x.url || "") ? x.url : "";
      EVENTS.log("wire", '<span class="fr-src">Wire</span> ' + esc(x.title) + (x.tick && x.tick.length ? " <small>(" + esc(x.tick.join(", ")) + ")</small>" : "") +
        (u ? ' <a class="fr-lnk" href="' + (window.safeUrl ? safeUrl(u) : "#") + '" target="_blank" rel="noopener noreferrer">↗</a>' : ""), "", "wr|" + x.id, isFinite(pt) ? pt : (Date.parse(W.at) || Date.now()));
    });
  }
  window.addEventListener("desk:wires", function (e) { wires(e.detail); paint(true); });
  setTimeout(function () { wires(window.DESK_WIRES); }, 1600);
  setTimeout(function () { ingest(window.DESK_ALERTS); }, 1500);

  var css = document.createElement("style");
  css.textContent =
    ".fr-modes{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0 8px}.fr-ys{display:flex;flex-wrap:wrap;gap:6px 12px;padding:8px 10px;margin:0 0 8px;border:1px solid var(--line2,#2a3442);border-radius:8px;font:500 12px \"IBM Plex Mono\",monospace;color:var(--ink,#e8eef4)}.fr-ys b{font:700 11px \"IBM Plex Sans\",sans-serif;color:var(--muted,#8a97a8)}.fr-ys small{font-size:11px}.fr-ys small.up{color:var(--up,#34d27b)}.fr-ys small.dn{color:var(--dn,#ff6b6b)}.fr-ys em{font-style:normal;color:var(--faint,#6b7686);font-size:10.5px;width:100%}.fr-modes button{all:unset;cursor:pointer;font-size:12.5px;font-weight:700;padding:4px 12px;border:1px solid var(--line2,#2a3442);border-radius:999px;color:var(--muted,#8a97a8)}" +
    ".fr-modes button[aria-selected=true]{background:#ffb84d;border-color:#ffb84d;color:#101825}.fr-modes small{font-weight:600;opacity:.8;margin-left:4px}" +
    ".fs-in .fs-ext{font-size:11px;opacity:.7}.fs-v{border-color:rgba(63,185,127,.6)!important;color:#3fb97f!important}.fs-s b.up{color:var(--green,#3fb97f)}.fs-s b.dn{color:var(--red,#ff6b6b)}" +
    ".fr-foot{font-size:11px;color:var(--faint,#6b778a);padding:8px 2px 2px;line-height:1.4}" +
    "#evRail > .rail-card.ev-feed{display:none}" +
    ".fr-card{padding:12px 14px}.fr-head{display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;padding-right:28px}.fr-title{font:600 12.5px 'IBM Plex Mono',monospace;letter-spacing:.14em;text-transform:uppercase;color:var(--ink)}" +
    ".fr-live{font:11.5px 'IBM Plex Mono',monospace;color:#7dd8e6;display:flex;align-items:center;gap:5px}.fr-live i{width:7px;height:7px;border-radius:50%;background:var(--green);box-shadow:0 0 0 3px rgba(63,185,127,.18);animation:frp 2s infinite}@keyframes frp{50%{opacity:.4}}" +
    ".fr-chips{display:flex;flex-wrap:wrap;gap:5px;padding-bottom:8px;border-bottom:1px solid var(--line)}" +
    ".fr-chips button{appearance:none;font:600 11.5px 'IBM Plex Mono',monospace;padding:3px 8px;border-radius:12px;border:1px solid var(--line2);background:transparent;color:var(--muted);cursor:pointer}" +
    ".fr-chips button small{color:var(--faint);font-weight:400;margin-left:2px}.fr-chips button[aria-pressed=true]{background:#13304a;border-color:var(--tc,var(--cyan));color:#fff}" +
    ".fr-list{list-style:none;margin:0;padding:0;max-height:520px;overflow:auto}.fr-d{font:600 11px 'IBM Plex Mono',monospace;letter-spacing:.1em;text-transform:uppercase;color:var(--faint);padding:8px 0 2px}" +
    ".fr-i{padding:8px 6px;border-bottom:1px dashed var(--line);border-radius:6px}.fr-i.go{cursor:pointer}.fr-i.go:hover{background:rgba(56,182,201,.07)}" +
    ".fr-h{font-size:13px;line-height:1.45;color:#d4deea}.fr-h b{color:#fff}.fr-h small{color:var(--muted)}" +
    ".fr-m{display:flex;flex-wrap:wrap;gap:4px 6px;align-items:center;margin-top:4px;font:11px 'IBM Plex Mono',monospace;color:var(--faint)}" +
    ".fr-t{border:1px solid var(--tc);color:var(--tc);border-radius:4px;padding:0 5px;font-weight:600}.fr-o{color:#7dd8e6;margin-left:auto}" +
    ".fr-i.br{background:rgba(224,69,58,.10);border:1px solid rgba(224,69,58,.45);border-left:3px solid #e0453a;margin:6px 0}.fr-i.br .fr-h{color:#ffd9d4;font-weight:600}.fr-i.br .fr-h b{color:#fff}" +
    ".fr-bk,.fr-tbk{display:inline-block;font:700 10.5px 'IBM Plex Mono',monospace;letter-spacing:.12em;color:#fff;background:#e0453a;border-radius:3px;padding:1px 6px;margin-bottom:4px}" +
    ".fr-src{font:700 10px 'IBM Plex Mono',monospace;color:#9fb4cf;border:1px solid var(--line2);border-radius:3px;padding:0 4px;margin-right:3px}.fr-lnk{color:#7dd8e6;text-decoration:none}" +
    ".fs .fs-i{padding:9px 4px;border-bottom:1px solid var(--line)}.fs .fs-i.go{cursor:pointer}.fs .fs-i.br{border-left:3px solid #e0453a;padding-left:8px}.fs-h{display:flex;justify-content:space-between;gap:6px;font-size:12.5px;align-items:baseline}.fs-h b{color:#fff}.fs-h span{font:11.5px 'IBM Plex Mono',monospace;color:var(--faint)}" +
    ".fs-t{display:block;font-size:13.5px;line-height:1.45;color:#d4deea;margin-top:3px;text-decoration:none}a.fs-t:hover{color:#7dd8e6}" +
    ".fr-empty{font-size:13px;color:var(--muted);padding:10px 0}" +
    ".fs-h b{margin-right:auto}.fs-c{font:600 9.5px 'IBM Plex Mono',monospace;font-style:normal;color:#9fb3c8;border:1px solid var(--line2);border-radius:3px;padding:0 4px;align-self:center;white-space:nowrap}.fs-lag{margin-left:4px;color:#f0a35a}" +
    ".fs-why{font-size:12px;line-height:1.4;color:var(--muted);margin-top:4px}.fs-why b{font:700 9.5px 'IBM Plex Sans',sans-serif;letter-spacing:.06em;text-transform:uppercase;color:#e8b93d;margin-right:4px}.fs-s{font-size:11px;color:var(--faint);margin-top:2px}" +
    ".fr-mode{display:inline-flex;border:1px solid var(--line2);border-radius:12px;overflow:hidden}.fr-mode button{appearance:none;border:0;background:transparent;color:var(--muted);font:600 11px 'IBM Plex Mono',monospace;padding:3px 8px;cursor:pointer}.fr-mode button[aria-pressed=true]{background:#e0453a;color:#fff}.fr-mode button[data-frmode='0'][aria-pressed=true]{background:#13304a}" +
    ".fr-al{margin-top:4px;display:grid;gap:3px;font-size:12.5px;font-weight:400;color:#d4deea}.fr-al i{display:inline-block;min-width:96px;font:normal 600 10.5px 'IBM Plex Mono',monospace;letter-spacing:.05em;text-transform:uppercase;color:#ff9d94;margin-right:6px}.fr-al a{color:#7dd8e6}" +
    ".fs-dot{flex:0 0 auto;width:8px;height:8px;border-radius:50%;background:#5b6677;align-self:center;margin-right:2px}.fs-dot.pos{background:#3fb97f;box-shadow:0 0 0 3px rgba(63,185,127,.2),0 0 8px rgba(63,185,127,.7)}.fs-dot.neg{background:#ff5d5d;box-shadow:0 0 0 3px rgba(255,93,93,.2),0 0 8px rgba(255,93,93,.7)}" +
    ".fr-imp{font:700 11px 'IBM Plex Mono',monospace;padding:0 6px;border-radius:4px}.fr-imp.bull{background:rgba(63,185,127,.2);color:#3fb97f}.fr-imp.bear{background:rgba(224,101,95,.2);color:#ff8a84}.fr-imp.mix{background:rgba(232,163,61,.18);color:#e8a33d}.fr-st{font:11px 'IBM Plex Mono',monospace;color:var(--muted)}" +
    ".fr-drawer{position:fixed;top:0;right:0;bottom:0;width:min(440px,92vw);z-index:70;display:flex;flex-direction:column;padding:14px 14px 10px;background:linear-gradient(160deg,rgba(28,40,58,.55),rgba(10,16,24,.62));-webkit-backdrop-filter:blur(18px) saturate(150%);backdrop-filter:blur(18px) saturate(150%);border-left:1px solid rgba(255,255,255,.12);box-shadow:-14px 0 40px rgba(0,0,0,.35),inset 1px 0 0 rgba(255,255,255,.06);transform:translateX(105%);transition:transform .25s ease;overflow:hidden}" +
    ".fr-drawer .fr-body{flex:1 1 auto;min-height:0;display:flex;flex-direction:column}.fr-drawer .fr-list{flex:1 1 auto;min-height:0;overflow:auto;padding-right:4px}.fr-drawer .fs .fs-i{border-bottom-color:rgba(255,255,255,.08)}.fr-drawer .fs .fs-i:hover{background:rgba(255,255,255,.04)}" +
    "body.fr-push #gnav{flex-wrap:wrap;row-gap:4px}body.fr-push{transition:padding-right .25s ease}@media (min-width:1000px){body.fr-push{padding-right:min(440px,92vw)}body.fr-push .fr-dbtn{right:min(440px,92vw)}}" +
    ".fr-drawer.open{transform:none}.fr-drawer .fr-list{max-height:none}.fr-close{position:absolute;top:8px;right:10px;appearance:none;border:0;background:transparent;color:var(--faint);font-size:20px;cursor:pointer}" +
    ".fr-dbtn{position:fixed;right:0;top:45%;z-index:69;appearance:none;writing-mode:vertical-rl;transform:rotate(180deg);padding:12px 7px;border:1px solid var(--line2);border-right:0;border-radius:0 8px 8px 0;background:rgba(19,48,74,.7);-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);color:#bfe3ec;font:600 12px 'IBM Plex Mono',monospace;letter-spacing:.12em;cursor:pointer}body.fr-push .fr-dbtn{display:none}" +
    ".fr-dbtn b{writing-mode:horizontal-tb;display:inline-block;background:#e0453a;color:#fff;border-radius:8px;padding:0 5px;margin-top:6px;font-size:11px}";
  document.head.appendChild(css);
  window.FEEDRAIL = { intelRows: intelRows, paint: paint, tagsOf: tagsOf, breaking: breaking, itemOf: itemOf, feed: function () { return feed(); } };
})();

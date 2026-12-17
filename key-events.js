/* key-events.js — Key events at the top right of every page (owner, Dec 4 2026: "events near the top right corner … key events
   with Today / Tomorrow / Next 7 days / 14 days on top, easily reached from the desk; OABA dates part of key events").
   A header button (next to Recap) shows the next key event's countdown; it opens a panel with the four windows, a Key-only
   switch and every event from the desk calendar (USDA, CFTC, StatCan/AAFC, macro releases, central banks, contract dates, OABA).
   Times are ET. Nothing here is invented: the rows are the calendar the Events page already uses (EVENTS.on). */
(function (root) {
  "use strict";
  var doc = root.document, W = "d1", KO = true, OPEN = false;
  try { W = localStorage.getItem("desk.kev.w") || "d1"; KO = localStorage.getItem("desk.kev.ko") !== "0"; } catch (e) {}
  var WIN = [["d1", "Today", 0, 1], ["d2", "Tomorrow", 1, 2], ["w1", "Next 7 days", 0, 7], ["w2", "Next 14 days", 0, 14]];
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function dayET(t) { return new Date(t).toLocaleDateString("en-CA", { timeZone: "America/New_York" }); }
  function isKey(e) { var lb = String(e.label || "");
    if (e.kind === "oaba") return true;
    if (/close · settlement|session (opens|closes)|daily (USD\/CAD )?rate|House of Commons sits/i.test(lb)) return false;   /* routine, every day */
    if (/(House|Senate|NoChamber)( floor| hearing|:)/i.test(lb) && !/agricultur|farm|USDA|crop|grain|tariff|trade/i.test(lb)) return false;   /* Congress: only farm and trade business */
    return !!(root.DeskCore && DeskCore.keyReport(e)) || /^H/i.test(e.impact || "") || !!e.high; }
  function cd(t) { var s = Math.max(0, Math.round((t - Date.now()) / 1000)), d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60), x = s % 60;
    return (d ? d + "d " : "") + ("0" + h).slice(-2) + ":" + ("0" + m).slice(-2) + ":" + ("0" + x).slice(-2); }
  var CACHE = { at: 0, L: [] };
  function events() {   /* 15 days from today, de-duplicated, sorted; cached for 30 s */
    if (Date.now() - CACHE.at < 30000 && CACHE.L.length) return CACHE.L;
    var now = Date.now(), L = [], seen = {};
    if (!root.EVENTS || !EVENTS.on) return L;
    for (var d = 0; d < 15; d++) { var day; try { day = EVENTS.on(now + d * 864e5) || []; } catch (x) { day = []; }
      day.forEach(function (e) { var lb = String(e.label || "").replace(/<[^>]+>/g, "").trim();
        if (!lb || e.t == null || e.kind === "desk" || /refresh|desk data|server/i.test(lb)) return;
        var k = e.t + "|" + lb; if (seen[k]) return; seen[k] = 1; L.push({ t: e.t, lb: lb, e: e, key: isKey(e), ad: !!e.allday, oaba: e.kind === "oaba" }); }); }
    L.sort(function (a, b) { return a.t - b.t; });
    L = mergeCPI(L);
    CACHE = { at: Date.now(), L: L }; return L;
  }
  /* one CPI release = one row (owner, Dec 12 2026: "why does the CPI event have 3 tracking — CPI, CPI-trim, CPI-median").
     Statistics Canada publishes headline CPI and the Bank of Canada's core measures (CPI-trim, CPI-median) in the same 8:30 ET
     release; BLS publishes CPI and core CPI together. Rows with the same time and country whose names are CPI measures
     become one row; each measure keeps its own actual once it is out. The Events page still lists every measure. */
  function cpiName(lb) { return lb.replace(/^(USD|CAD)\s+/, "").replace(/\s+[my]\/[my]\b.*$/i, "").replace(/^Trimmed CPI/i, "CPI-trim").replace(/^Median CPI/i, "CPI-median").trim(); }
  function mergeCPI(L) {
    var out = [], at = {};
    L.forEach(function (o) {
      if (o.parts || o.ad || o.oaba || !/\bCPI\b/i.test(o.lb)) { out.push(o); return; }
      var cc = ""; try { cc = root.EVENTS && EVENTS.ccOf ? EVENTS.ccOf(o.e) : (o.e && o.e.cc) || ""; } catch (x) {}
      var k = o.t + "|" + cc, g = at[k];
      if (!g) { g = at[k] = { t: o.t, lb: o.lb, e: o.e, key: o.key, ad: false, oaba: false, parts: [] }; out.push(g); }
      g.parts.push(o); if (o.key) g.key = true;
      if (/^(USD |CAD )?CPI\b/i.test(o.lb) && !/^(USD |CAD )?CPI\b/i.test(g.e && g.e.label ? String(g.e.label).replace(/<[^>]+>/g, "") : "")) g.e = o.e;   /* headline CPI leads */
    });
    out.forEach(function (g) { if (!g.parts) return; if (g.parts.length < 2) { var o = g.parts[0]; delete g.parts; g.lb = o.lb; g.e = o.e; return; }
      var names = []; g.parts.forEach(function (o) { var n = cpiName(o.lb); if (names.indexOf(n) < 0) names.push(n); });
      names.sort(function (a, b) { return (/^CPI$/i.test(b) ? 1 : 0) - (/^CPI$/i.test(a) ? 1 : 0); });
      var pre = (g.parts[0].lb.match(/^(USD|CAD)\s+/) || [""])[0];
      g.lb = pre + names.join(" · "); });
    return out;
  }
  function inWin(o, w, now) { var today = dayET(now), a = Date.parse(today + "T12:00:00Z") + w[2] * 864e5, b = Date.parse(today + "T12:00:00Z") + w[3] * 864e5;
    var od = Date.parse(dayET(o.t) + "T12:00:00Z"); return od >= a && od < b; }
  function nextKey() { var now = Date.now(); return events().filter(function (o) { return o.key && !o.ad && o.t > now; })[0] || null; }

  /* top-right corner of the page (owner, Dec 4 + Dec 6 2026): in the Feed panel's header, beside the live clock; when the
     Feed panel is collapsed or hidden, in the top bar before Recap. The Feed panel redraws its header, so a watcher puts
     the button straight back. */
  var OBS = null;
  function place(b) {
    var hd = doc.querySelector(".fr-head"), top = hd && hd.offsetParent !== null && hd.getBoundingClientRect().width > 0;
    var inRail = rail(); b.style.display = inRail ? "none" : "";   /* the Feed shows Key events itself; the button is for a collapsed Feed */
    if (top) {
      if (b.parentNode !== hd) { hd.insertBefore(b, hd.querySelector(".fr-live")); b._h = ""; }
      b.classList.add("kev-top");
      var root_ = hd.parentNode;
      if (root_ && (!OBS || OBS._r !== root_) && root.MutationObserver) { if (OBS) OBS.disconnect(); OBS = new MutationObserver(function () { var h2 = doc.querySelector(".fr-head"); if (h2 && b.parentNode !== h2) btn(); }); OBS._r = root_; OBS.observe(root_, { childList: true }); }
    } else {
      var rc = doc.getElementById("rc-btn"); if (!rc || !rc.parentNode) return;
      if (b.parentNode !== rc.parentNode) rc.parentNode.insertBefore(b, rc);
      b.classList.remove("kev-top");
    }
  }
  function btn() {
    var b = doc.getElementById("kev-btn");
    if (!b) { b = doc.createElement("button"); b.type = "button"; b.id = "kev-btn"; b.className = "kev-btn"; b.setAttribute("aria-haspopup", "dialog"); b.setAttribute("aria-expanded", "false"); }
    place(b);
    var n = nextKey(), today = events().filter(function (o) { return o.key && dayET(o.t) === dayET(Date.now()); }).length;
    var h = '★ Events' + (today ? ' <small>' + today + " today</small>" : "") + (n ? ' <b data-kevcd="' + n.t + '">' + cd(n.t) + "</b>" : "");
    if (b._h !== h) { b.innerHTML = h; b._h = h; b.title = n ? "Next key event: " + n.lb + " — " + new Date(n.t).toLocaleString("en-US", { timeZone: "America/New_York", weekday: "short", hour: "numeric", minute: "2-digit" }) + " ET" : "Key events"; }
    return b;
  }
  function panelHTML() {
    var now = Date.now(), w = WIN.filter(function (x) { return x[0] === W; })[0] || WIN[0], all = events(), rows = all.filter(function (o) { return inWin(o, w, now) && (!KO || o.key); });
    var cnt = function (x) { return all.filter(function (o) { return inWin(o, x, now) && (!KO || o.key); }).length; };
    var last = "", tm = function (t) { return new Date(t).toLocaleTimeString("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "2-digit" }); };
    var dl = function (t) { var d = dayET(t); return d === dayET(now) ? "Today" : d === dayET(now + 864e5) ? "Tomorrow" : new Date(t).toLocaleDateString("en-US", { timeZone: "America/New_York", weekday: "short", month: "short", day: "numeric" }); };
    var li = rows.map(function (o) { var dd = dl(o.t), hd = dd !== last ? '<li class="kev-d">' + dd + "</li>" : ""; last = dd;
      var past = o.ad ? dayET(o.t) < dayET(now) : o.t <= now;
      return hd + '<li class="kev-r' + (past ? " past" : "") + (o.key ? " key" : "") + '"><time>' + (o.ad ? "All day" : tm(o.t) + " ET") + "</time><span>" +
        (o.oaba ? '<i class="kev-tag oaba">OABA</i>' : o.key ? '<i class="kev-tag">★ Key</i>' : "") + esc(o.oaba ? o.lb.replace(/^OABA:\s*/, "") : o.lb) + "</span><b>" + (past ? "Released" : o.ad ? (dayET(o.t) === dayET(now) ? "Today" : "") : '<span data-kevcd="' + o.t + '">' + cd(o.t) + "</span>") + "</b></li>"; }).join("");
    return '<div class="kev-h"><b>Key events</b><span>ET</span><button type="button" class="kev-x" data-kevx aria-label="Close">✕</button></div>' +
      '<div class="kev-tabs" role="tablist">' + WIN.map(function (x) { return '<button type="button" role="tab" data-kevw="' + x[0] + '" aria-selected="' + (x[0] === W) + '">' + x[1] + " <small>" + cnt(x) + "</small></button>"; }).join("") + "</div>" +
      '<label class="kev-ko"><input type="checkbox" data-kevko' + (KO ? " checked" : "") + "> Key events only <small>(USDA, CFTC, StatCan/AAFC, central banks, top-tier data, contract dates, OABA)</small></label>" +
      '<ul class="kev-l">' + (li || '<li class="kev-e">No ' + (KO ? "key " : "") + "events in this window.</li>") + "</ul>" +
      '<button type="button" class="kev-all" data-kevall>Open the full Events calendar ↗</button>';
  }
  /* Desk card (owner, Dec 6 2026: "on the desk as a proper positioned item with countdown"): top of the Desk's right column.
     Big countdown to the next key event, Today / Tomorrow / Next 7 / Next 14 days with counts, the window's key events.
     Countdown digits are filled by the 1-second tick, so the Desk's own redraw only runs when the list changes. */
  function fillCd(scope) { [].forEach.call((scope || doc).querySelectorAll("[data-kevcd]"), function (e) { var v = cd(+e.getAttribute("data-kevcd")); if (e.textContent !== v) e.textContent = v; }); }
  /* Key events at the top of the Feed (owner, Dec 8 2026: "start the feed with the events, feeds below the key events; the
     key events must have this view [the Events calendar]; take the user to the page if an event is clicked").
     Calendar look: Yesterday / Today / Tomorrow / 7 / 14 days with High-Medium-Low counts, then each high-importance or key
     grain event with its time, country flag, importance, forecast / previous and a countdown. A click opens that event on
     the Events page. The countdowns are filled by the 1-second tick; the block survives the Feed's own redraws. */
  /* owner, Dec 17 2026: "once the event is out it should move to Completed; rename Yesterday to Completed; shrink the events tab;
     if no events, show Tomorrow or 7 days depending on the next event window". Completed = yesterday's and today's events that are
     out, newest first; every other window lists only what is still to come. The window follows the next event unless the user picks one. */
  var DW = null, DWU = false, RWIN = [["done", "Completed", -1, 1], ["today", "Today", 0, 1], ["tom", "Tomorrow", 1, 2], ["d7", "7 days", 0, 7], ["d14", "14 days", 0, 14]];
  function isPast(o, now) { return o.ad ? dayET(o.t) < dayET(now) : o.t <= now; }
  function inRW(o, w, now) { var p = isPast(o, now); return w[0] === "done" ? p && inR(o, w, now) : !p && inR(o, w, now); }
  function impOf(o) { try { return root.EVENTS && EVENTS.imp ? EVENTS.imp(o.e) : (o.key ? "H" : "L"); } catch (x) { return o.key ? "H" : "L"; } }
  function ccOf(o) { try { return root.EVENTS && EVENTS.ccOf ? EVENTS.ccOf(o.e) : o.e.cc; } catch (x) { return o.e && o.e.cc; } }
  function evAll() {   /* yesterday + the next 14 days */
    var now = Date.now(), L = events().slice(), seen = {}; L.forEach(function (o) { seen[o.t + "|" + o.lb] = 1; });
    try { (EVENTS.on(now - 864e5) || []).forEach(function (e) { var lb = String(e.label || "").replace(/<[^>]+>/g, "").trim(); if (!lb || e.t == null || e.kind === "desk" || seen[e.t + "|" + lb]) return; L.unshift({ t: e.t, lb: lb, e: e, key: isKey(e), ad: !!e.allday, oaba: e.kind === "oaba" }); }); L = mergeCPI(L); } catch (x) {}
    return L;
  }
  function inR(o, w, now) { var a = Date.parse(dayET(now) + "T12:00:00Z") + w[2] * 864e5, b = Date.parse(dayET(now) + "T12:00:00Z") + w[3] * 864e5, od = Date.parse(dayET(o.t) + "T12:00:00Z"); return od >= a && od < b; }
  function railHTML() {
    var now = Date.now(), all = evAll(), n = nextKey(), sel = function (o) { return o.key || impOf(o) === "H"; };
    if (!DWU) { var f = RWIN.slice(1).filter(function (x) { return all.some(function (o) { return sel(o) && inRW(o, x, now); }); })[0]; DW = f ? f[0] : "d14"; }
    var w = RWIN.filter(function (x) { return x[0] === DW; })[0], rows = all.filter(function (o) { return sel(o) && inRW(o, w, now); });
    if (DW === "done") rows.sort(function (a, b) { return b.t - a.t; });
    var cnt = function (x) { var c = { H: 0, M: 0, L: 0 }; all.forEach(function (o) { if (inRW(o, x, now)) c[impOf(o)] = (c[impOf(o)] || 0) + 1; }); return '<span class="kr-c"><i class="h">' + c.H + '</i><i class="m">' + c.M + '</i><i class="l">' + c.L + "</i></span>"; };
    var tm = function (t) { return new Date(t).toLocaleTimeString("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "2-digit" }); };
    var dl = function (t) { var d = dayET(t); return d === dayET(now) ? "Today" : d === dayET(now + 864e5) ? "Tomorrow" : d === dayET(now - 864e5) ? "Yesterday" : new Date(t).toLocaleDateString("en-US", { timeZone: "America/New_York", weekday: "short", month: "short", day: "numeric" }); };
    var IMN = { H: "High", M: "Med", L: "Low" }, MAX = 6, last = "";
    var li = rows.slice(0, MAX).map(function (o) { var I = impOf(o), cc = ccOf(o), past = o.ad ? dayET(o.t) < dayET(now) : o.t <= now, e = o.e || {};
      var dd = dl(o.t), hd = dd !== last && (DW === "d7" || DW === "d14" || DW === "done") ? '<div class="kr-d">' + dd + "</div>" : ""; last = dd;
      var act = past && e.id && root.EVENTS && EVENTS.actual ? EVENTS.actual(e) : "";
      if (past && o.parts && root.EVENTS && EVENTS.actual) act = o.parts.map(function (p) { var a = p.e && p.e.id ? EVENTS.actual(p.e) : ""; return a ? cpiName(p.lb) + (/\b[my]\/[my]\b/i.test(p.lb) ? " " + p.lb.match(/\b[my]\/[my]\b/i)[0] : "") + " " + a : ""; }).filter(Boolean).join(" · ");
      var meta = [act ? '<b class="kr-act">act ' + esc(act) + "</b>" : "", e.fc ? "fc " + esc(e.fc) : "", e.prev ? "prev " + esc(e.prev) : ""].filter(Boolean).join(" · ");
      var X = root.PREDWATCH && PREDWATCH.vs ? PREDWATCH.vs(e, past && e.id && root.EVENTS && EVENTS.actual ? EVENTS.actual(e) : "") : null;   /* prediction markets: expectation, then vs the actual */
      if (X) meta += (meta ? " · " : "") + '<span class="kr-pm" title="Prediction markets (' + esc(X.src) + '), last odds before the release">mkts ' + esc(X.exp) + "</span>" + (X.tag ? ' <b class="kr-vs v-' + X.k + '">' + esc(X.tag) + "</b>" : "");
      return hd + '<button type="button" class="kr-r' + (past ? " past" : "") + '" data-krid="' + esc(e.id || "") + '" title="Open on the Events page"><time>' + (o.ad ? "All day" : tm(o.t)) + '</time><span class="kr-ev">' +
        (cc && root.flag ? root.flag(cc, 13) + " " : "") + '<b>' + esc((o.oaba ? o.lb.replace(/^OABA:\s*/, "") : o.lb).replace(/^(USD|CAD) /, "")) + "</b>" + (o.oaba ? ' <i class="kev-tag oaba">OABA</i>' : "") +
        '<small><em class="kr-i i' + I + '">' + IMN[I] + "</em>" + (meta ? " " + meta : "") + "</small></span>" +
        (past || o.ad ? '<span class="kr-cd done">' + (past ? "Out" : "") + "</span>" : '<span class="kr-cd" data-kevcd="' + o.t + '"></span>') + "</button>"; }).join("");
    var nx = n ? '<button type="button" class="kd-next" data-krid="' + esc(n.e && n.e.id || "") + '"><div class="kd-nl"><span>Next key event</span><b>' + esc((n.oaba ? n.lb.replace(/^OABA:\s*/, "") : n.lb).replace(/^(USD|CAD) /, "")) + "</b><small>" + dl(n.t) + " · " + tm(n.t) + ' ET</small></div><div class="kd-cd" data-kevcd="' + n.t + '"></div></button>' : "";
    return '<div class="kr-hd"><b>Key events</b><small>ET</small><button type="button" data-krall>All events ↗</button></div>' + nx +
      '<div class="kr-tabs" role="tablist">' + RWIN.map(function (x) { return '<button type="button" role="tab" data-krw="' + x[0] + '" aria-selected="' + (x[0] === DW) + '">' + x[1] + cnt(x) + "</button>"; }).join("") + "</div>" +
      '<div class="kr-l">' + (li || '<p class="kr-e">' + (DW === "done" ? "Nothing released since yesterday." : "No high-importance events in this window.") + "</p>") + "</div>" + (rows.length > MAX ? '<button type="button" class="kr-more" data-krall>+' + (rows.length - MAX) + " more on the Events page</button>" : "");
  }
  var KR = null, KRH = "", KROBS = null;
  function rail() {
    var hd = doc.querySelector(".fr-head"); if (!hd || !hd.parentNode) return false;
    if (!KR) { KR = doc.createElement("section"); KR.id = "kev-rail"; KR.className = "kev-rail"; KR.setAttribute("aria-label", "Key events"); }
    var h = railHTML(); if (h !== KRH) { KR.innerHTML = h; KRH = h; fillCd(KR); }
    if (KR.previousSibling !== hd) hd.parentNode.insertBefore(KR, hd.nextSibling);
    if (root.FXX_PLACE) try { FXX_PLACE(); } catch (x) {}
    if (root.MutationObserver && (!KROBS || KROBS._r !== hd.parentNode)) { if (KROBS) KROBS.disconnect(); KROBS = new MutationObserver(function () { var h2 = doc.querySelector(".fr-head"); if (h2 && KR.previousSibling !== h2) rail(); }); KROBS._r = hd.parentNode; KROBS.observe(hd.parentNode, { childList: true }); }
    return hd.offsetParent !== null;
  }
  function openEv(id, day) { if (root.EVENTS && EVENTS.openAt) EVENTS.openAt(id, day); else if (root.DESK_NAV) DESK_NAV.go("events"); }
  function panel() { var p = doc.getElementById("kev-panel");
    if (!OPEN) { if (p) p.hidden = true; return; }
    if (!p) { p = doc.createElement("div"); p.id = "kev-panel"; p.setAttribute("role", "dialog"); p.setAttribute("aria-label", "Key events"); doc.body.appendChild(p); }
    var h = panelHTML(); if (p._h !== h) { p.innerHTML = h; p._h = h; } p.hidden = false;
    var b = doc.getElementById("kev-btn"); if (!b || !b.offsetParent) b = doc.querySelector(".dk-kev .kd-tabs") || b; if (b && b.offsetParent) { var r = b.getBoundingClientRect(); p.style.top = Math.round(r.bottom + 8) + "px"; p.style.right = Math.max(12, Math.round(innerWidth - r.right)) + "px"; }
  }
  function save() { try { localStorage.setItem("desk.kev.w", W); localStorage.setItem("desk.kev.ko", KO ? "1" : "0"); } catch (e) {} }
  doc.addEventListener("click", function (e) {
    var t = e.target;
    if (t.closest("#kev-btn")) { OPEN = !OPEN;
      if (OPEN) { var now = Date.now(), all = events(), has = function (x) { return all.some(function (o) { return inWin(o, x, now) && (!KO || o.key); }); };   /* open on the nearest window that has something */
        var cur = WIN.filter(function (x) { return x[0] === W; })[0]; if (cur && !has(cur)) { var f = WIN.filter(has)[0]; if (f) W = f[0]; } } doc.getElementById("kev-btn").setAttribute("aria-expanded", String(OPEN)); panel(); return; }
    var rw = t.closest("[data-krw]"); if (rw) { DW = rw.getAttribute("data-krw"); DWU = true; rail(); return; }
    var rr = t.closest("#kev-rail [data-krid]"); if (rr) { var day = DW === "done" ? "today" : DW === "today" || DW === "tom" ? DW : null; openEv(rr.getAttribute("data-krid"), day || (DW === "d7" ? "d7" : DW === "d14" ? "d14" : null)); return; }
    if (t.closest("#kev-rail [data-krall]")) { openEv("", DW === "done" ? "today" : DW === "today" || DW === "tom" || DW === "d7" || DW === "d14" ? DW : null); return; }
    if (!t.closest("#kev-panel")) { if (OPEN) { OPEN = false; panel(); } return; }
    var w = t.closest("[data-kevw]"); if (w) { W = w.getAttribute("data-kevw"); save(); panel(); return; }
    if (t.closest("[data-kevx]")) { OPEN = false; panel(); return; }
    if (t.closest("[data-kevall]")) { OPEN = false; panel(); if (root.DESK_NAV) DESK_NAV.go("events"); return; }
  });
  doc.addEventListener("change", function (e) { if (e.target.matches && e.target.matches("[data-kevko]")) { KO = e.target.checked; save(); panel(); } });
  doc.addEventListener("keydown", function (e) { if (e.key === "Escape" && OPEN) { OPEN = false; panel(); } });
  setInterval(function () { btn(); [].forEach.call(doc.querySelectorAll("[data-kevcd]"), function (s) { var v = cd(+s.getAttribute("data-kevcd")); if (s.textContent !== v) s.textContent = v; }); if (OPEN && Date.now() - CACHE.at > 30000) panel(); }, 1000);
  var css = doc.createElement("style"); css.id = "kev-css";
  css.textContent = ".kev-btn{align-self:center;appearance:none;background:rgba(232,185,61,.08);border:1px solid #d9b46a;color:#e8c46a;border-radius:999px;padding:4px 12px;margin-right:8px;font:600 12.5px 'IBM Plex Sans',system-ui,sans-serif;cursor:pointer;white-space:nowrap}" +
    "#kev-panel[hidden]{display:none!important}" + ".fr-head .kev-btn.kev-top{margin:0 10px 0 auto;padding:3px 11px;font-size:12px}" + ".kev-btn small{font-weight:500;opacity:.85;margin-left:4px}.kev-btn b{font:700 12px 'IBM Plex Mono',monospace;margin-left:6px;color:#f3d27a}.kev-btn[aria-expanded=true]{background:rgba(232,185,61,.2)}" +
    "#kev-panel{position:fixed;z-index:9000;width:min(520px,calc(100vw - 24px));max-height:72vh;display:flex;flex-direction:column;background:#0f1724;border:1px solid #2a3647;border-radius:14px;box-shadow:0 18px 48px rgba(0,0,0,.45);color:#e8eef4;font:13px 'IBM Plex Sans',system-ui,sans-serif}" +
    ".kev-h{display:flex;align-items:baseline;gap:8px;padding:12px 14px 6px}.kev-h b{font-size:15px}.kev-h span{color:#8f9db3;font-size:11.5px}.kev-x{margin-left:auto;background:none;border:0;color:#8f9db3;font-size:15px;cursor:pointer}" +
    ".kev-tabs{display:flex;gap:4px;padding:4px 12px}.kev-tabs button{flex:1;background:#162132;border:1px solid #2a3647;color:#b9c5d6;border-radius:8px;padding:6px 4px;font-family:inherit;font-size:12px;font-weight:600;cursor:pointer}.kev-tabs button small{opacity:.7;font-weight:500}" +
    ".kev-tabs button[aria-selected=true]{background:rgba(232,185,61,.16);border-color:#d9b46a;color:#f3d27a}.kev-ko{display:flex;gap:6px;align-items:center;padding:8px 14px;font-size:12px;color:#cfd8e3}.kev-ko small{color:#8f9db3}" +
    ".kev-l{list-style:none;margin:0;padding:0 8px 8px;overflow:auto}.kev-d{padding:10px 6px 4px;font:700 11px 'IBM Plex Sans',sans-serif;letter-spacing:.06em;text-transform:uppercase;color:#e8b93d;border-bottom:1px solid #223045}" +
    ".kev-r{display:grid;grid-template-columns:86px 1fr auto;gap:10px;align-items:baseline;padding:7px 6px;border-bottom:1px solid #1b2738}.kev-r time{font:12px 'IBM Plex Mono',monospace;color:#8f9db3}.kev-r b{font:600 12px 'IBM Plex Mono',monospace;color:#e8b93d;white-space:nowrap}" +
    ".kev-r.key span{color:#f1f5f9;font-weight:600}.kev-r.past{opacity:.55}.kev-r.past b{color:#8f9db3}.kev-tag{font-style:normal;display:inline-block;margin-right:6px;padding:0 6px;border-radius:4px;background:rgba(232,185,61,.16);color:#f3d27a;font:700 10.5px 'IBM Plex Sans',sans-serif}" +
    ".kev-tag.oaba{background:rgba(63,185,127,.16);color:#5fd39a}.kev-e{padding:16px;color:#8f9db3}.kev-all{margin:0 12px 12px;background:none;border:1px solid #2a3647;border-radius:8px;color:#9fd0ff;padding:7px;font-family:inherit;font-size:12px;font-weight:600;cursor:pointer}";
  css.textContent += ".dk-kev .kd-next{display:flex;align-items:center;gap:12px;padding:10px 12px;margin:6px 0 8px;border-radius:10px;border:1px solid rgba(233,185,73,.38);background:linear-gradient(120deg,rgba(233,185,73,.12),rgba(233,185,73,.02));box-shadow:0 0 18px -6px rgba(233,185,73,.4)}" +
    ".dk-kev .kd-nl{flex:1;min-width:0}.dk-kev .kd-nl span{display:block;font-size:11px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:#e9b949}.dk-kev .kd-nl b{display:block;font-size:14px;color:#f3f7fc;margin:2px 0;line-height:1.3}.dk-kev .kd-nl small{color:#aab8cb;font-size:12px}" +
    ".dk-kev .kd-cd{font:700 24px/1 'IBM Plex Sans',sans-serif;color:#f6d27a;font-variant-numeric:tabular-nums;white-space:nowrap;text-shadow:0 0 12px rgba(233,185,73,.35)}" +
    ".dk-kev .kd-tabs{display:grid;grid-template-columns:repeat(4,1fr);gap:4px;margin-bottom:6px}.dk-kev .kd-tabs button{background:rgba(22,33,50,.7);border:1px solid rgba(130,170,230,.18);color:#b9c5d6;border-radius:8px;padding:5px 2px;font:600 12px 'IBM Plex Sans',sans-serif;cursor:pointer}" +
    ".dk-kev .kd-tabs button small{color:#8494aa;font-weight:500}.dk-kev .kd-tabs button[aria-selected=true]{background:rgba(47,123,255,.2);border-color:#2f7bff;color:#fff}.dk-kev .kd-tabs button[aria-selected=true] small{color:#cfe0ff}" +
    ".dk-kev .kd-l{list-style:none;margin:0;padding:0}.dk-kev .kd-d{padding:8px 2px 3px;font-size:11px;font-weight:700;letter-spacing:.05em;text-transform:uppercase;color:#e9b949}" +
    ".dk-kev .kd-r{display:grid;grid-template-columns:64px 1fr auto;gap:8px;align-items:baseline;padding:6px 2px;border-bottom:1px solid rgba(130,165,215,.1);font-size:12.5px}.dk-kev .kd-r time{color:#8f9db3}.dk-kev .kd-r span{color:#e6edf6}.dk-kev .kd-r b{color:#f3d27a;font-weight:600;font-variant-numeric:tabular-nums;white-space:nowrap}" +
    ".dk-kev .kd-r.past{opacity:.55}.dk-kev .kd-r.past b{color:#8f9db3}.dk-kev .kd-e{padding:10px 2px;color:#8f9db3;font-size:12.5px}.dk-kev .kd-more{margin-top:6px;background:none;border:0;color:#9fd0ff;font:600 12px 'IBM Plex Sans',sans-serif;cursor:pointer;padding:2px}";
  css.textContent += ".kev-rail{margin:8px 10px 12px;padding:10px 10px 8px;border:1px solid rgba(130,170,230,.16);border-radius:12px;background:linear-gradient(180deg,rgba(24,36,56,.6),rgba(9,15,26,.72))}" +
    ".kev-rail .kr-hd{display:flex;align-items:baseline;gap:6px;margin-bottom:6px}.kev-rail .kr-hd b{font-size:14px;color:#9be37a}.kev-rail .kr-hd small{color:#8494aa;font-size:11px}.kev-rail .kr-hd button{margin-left:auto;background:none;border:1px solid rgba(130,170,230,.25);border-radius:7px;color:#cfe0ff;font:600 11.5px 'IBM Plex Sans',sans-serif;padding:3px 8px;cursor:pointer}" +
    ".kev-rail .kd-next{display:flex;width:100%;text-align:left;align-items:center;gap:10px;padding:9px 11px;margin:2px 0 8px;border-radius:10px;border:1px solid rgba(233,185,73,.38);background:linear-gradient(120deg,rgba(233,185,73,.12),rgba(233,185,73,.02));cursor:pointer;color:inherit}" +
    ".kev-rail .kd-nl{flex:1;min-width:0}.kev-rail .kd-nl span{display:block;font-size:10.5px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:#e9b949}.kev-rail .kd-nl b{display:block;font-size:13.5px;color:#f3f7fc;margin:2px 0}.kev-rail .kd-nl small{color:#aab8cb;font-size:11.5px}" +
    ".kev-rail .kd-cd{font:700 22px/1 'IBM Plex Sans',sans-serif;color:#f6d27a;font-variant-numeric:tabular-nums;white-space:nowrap}" +
    ".kev-rail .kr-pm{color:#c9b6ff}.kev-rail .kr-vs{display:inline-block;padding:0 5px;border-radius:4px;font-size:10px;color:#fff;background:#55657c}.kev-rail .kr-vs.v-good{background:#1f8f5a}.kev-rail .kr-vs.v-bad{background:#c0392b}html[data-theme=light] .kev-rail .kr-pm{color:#6a3fc4}" +
    ".kev-rail .kr-tabs{display:grid;grid-template-columns:repeat(5,1fr);gap:3px;margin-bottom:6px}.kev-rail .kr-tabs button{background:rgba(22,33,50,.7);border:1px solid rgba(130,170,230,.16);color:#b9c5d6;border-radius:8px;padding:5px 2px 4px;font:600 11px 'IBM Plex Sans',sans-serif;cursor:pointer;display:flex;flex-direction:column;align-items:center;gap:3px}" +
    ".kev-rail .kr-tabs button[aria-selected=true]{background:rgba(47,123,255,.18);border-color:#2f7bff;color:#fff}.kev-rail .kr-c{display:flex;gap:2px}.kev-rail .kr-c i{font-style:normal;font-size:9.5px;font-weight:700;min-width:14px;padding:0 3px;border-radius:3px;color:#fff;text-align:center}" +
    ".kev-rail .kr-c i.h{background:#d64545}.kev-rail .kr-c i.m{background:#c99a1c}.kev-rail .kr-c i.l{background:#3b5b9a}" +
    ".kev-rail .kr-l{display:flex;flex-direction:column}.kev-rail .kr-d{padding:7px 2px 2px;font-size:10.5px;font-weight:700;letter-spacing:.05em;text-transform:uppercase;color:#e9b949}" +
    ".kev-rail .kr-r{display:grid;grid-template-columns:58px 1fr auto;gap:8px;align-items:start;text-align:left;width:100%;padding:6px 3px;border:0;border-bottom:1px solid rgba(130,165,215,.1);background:none;color:inherit;cursor:pointer;font:12.5px 'IBM Plex Sans',sans-serif;border-radius:6px}" +
    ".kev-rail .kr-r:hover{background:rgba(47,123,255,.08)}.kev-rail .kr-r time{color:#8f9db3;padding-top:1px}.kev-rail .kr-ev b{color:#e6edf6;font-weight:600}.kev-rail .kr-ev small{display:block;color:#8494aa;font-size:11px;margin-top:2px}" +
    ".kev-rail .kr-i{font-style:normal;font-weight:700;font-size:10px;padding:0 5px;border-radius:3px;color:#fff;margin-right:4px}.kev-rail .kr-i.iH{background:#d64545}.kev-rail .kr-i.iM{background:#c99a1c}.kev-rail .kr-i.iL{background:#3b5b9a}" +
    ".kev-rail .kr-cd{color:#f3d27a;font-weight:600;font-variant-numeric:tabular-nums;white-space:nowrap;padding-top:1px}.kev-rail .kr-cd.done{color:#8f9db3}.kev-rail .kr-act{color:#e8eef7;font-weight:700}.kev-rail .kr-r.past{opacity:.6}" +
    ".kev-rail .kr-e{color:#8f9db3;font-size:12px;margin:8px 2px}.kev-rail .kr-more{margin-top:5px;background:none;border:0;color:#9fd0ff;font:600 11.5px 'IBM Plex Sans',sans-serif;cursor:pointer}" +
    "tr.kv-flash td{animation:kvFlash 2.4s ease-out}@keyframes kvFlash{0%{background:rgba(233,185,73,.35)}100%{background:transparent}}";
  /* compact rail (owner, Dec 17 2026: "shrink the events tab") */
  css.textContent += ".kev-rail{margin:6px 8px 10px;padding:7px 8px 6px}.kev-rail .kr-hd{margin-bottom:4px}.kev-rail .kr-hd b{font-size:13px}" +
    ".kev-rail .kd-next{padding:6px 9px;margin:0 0 6px;gap:8px}.kev-rail .kd-nl span{font-size:9.5px}.kev-rail .kd-nl b{font-size:12.5px;margin:1px 0}.kev-rail .kd-nl small{font-size:11px}.kev-rail .kd-cd{font-size:17px}" +
    ".kev-rail .kr-tabs{gap:2px;margin-bottom:4px}.kev-rail .kr-tabs button{padding:3px 1px 3px;font-size:10.5px;gap:2px;border-radius:6px}.kev-rail .kr-c i{font-size:9px;min-width:12px;padding:0 2px}" +
    ".kev-rail .kr-tabs button[data-krw=done]{color:#9fdcb8}.kev-rail .kr-tabs button[data-krw=done][aria-selected=true]{background:rgba(52,210,123,.16);border-color:#34d27b;color:#dff7ea}" +
    ".kev-rail .kr-r{padding:4px 3px;font-size:12px;gap:6px;grid-template-columns:54px 1fr auto}.kev-rail .kr-d{padding:5px 2px 2px;font-size:10px}.kev-rail .kr-more{font-size:11.5px;padding:2px}";
  doc.head.appendChild(css);
  root.KEYEVENTS = { open: function () { OPEN = true; btn(); panel(); }, rail: rail, fill: fillCd };
})(window);

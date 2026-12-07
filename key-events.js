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
    CACHE = { at: Date.now(), L: L }; return L;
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
    var onDesk = !!doc.querySelector("#panel-desk.active"); b.style.display = onDesk ? "none" : "";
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
  var DW = null;
  function fillCd(scope) { [].forEach.call((scope || doc).querySelectorAll("[data-kevcd]"), function (e) { var v = cd(+e.getAttribute("data-kevcd")); if (e.textContent !== v) e.textContent = v; }); }
  function deskHTML() {
    var now = Date.now(), all = events().filter(function (o) { return o.key; }), n = nextKey();
    var has = function (x) { return all.some(function (o) { return inWin(o, x, now); }); };
    if (!DW || !WIN.some(function (x) { return x[0] === DW; })) { var f = WIN.filter(has)[0]; DW = f ? f[0] : "w1"; }
    var w = WIN.filter(function (x) { return x[0] === DW; })[0], rows = all.filter(function (o) { return inWin(o, w, now); });
    var cnt = function (x) { return all.filter(function (o) { return inWin(o, x, now); }).length; };
    var tm = function (t) { return new Date(t).toLocaleTimeString("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "2-digit" }); };
    var dl = function (t) { var d = dayET(t); return d === dayET(now) ? "Today" : d === dayET(now + 864e5) ? "Tomorrow" : new Date(t).toLocaleDateString("en-US", { timeZone: "America/New_York", weekday: "short", month: "short", day: "numeric" }); };
    var MAX = 7, last = "", li = rows.slice(0, MAX).map(function (o) { var dd = dl(o.t), hd = dd !== last && DW !== "d1" && DW !== "d2" ? '<li class="kd-d">' + dd + "</li>" : ""; last = dd;
      var past = o.ad ? dayET(o.t) < dayET(now) : o.t <= now;
      return hd + '<li class="kd-r' + (past ? " past" : "") + '"><time>' + (o.ad ? "All day" : tm(o.t)) + "</time><span>" + (o.oaba ? '<i class="kev-tag oaba">OABA</i>' : "") + esc(o.oaba ? o.lb.replace(/^OABA:\s*/, "") : o.lb) + "</span><b" + (past || o.ad ? ">" + (past ? "Released" : "") : ' data-kevcd="' + o.t + '">') + "</b></li>"; }).join("");
    var nx = n ? '<div class="kd-next"><div class="kd-nl"><span>Next key event</span><b>' + esc(n.oaba ? n.lb.replace(/^OABA:\s*/, "") : n.lb) + "</b><small>" + dl(n.t) + " · " + tm(n.t) + ' ET</small></div><div class="kd-cd" data-kevcd="' + n.t + '"></div></div>' : '<div class="kd-next"><div class="kd-nl"><span>Next key event</span><b>None in the next 14 days</b></div></div>';
    return '<section class="dk-q dk-sec dk-kev" aria-label="Key events"><header><h3>Key events <small>ET</small></h3><button type="button" class="dk-l u-no" data-kevall>All events ↗</button></header>' + nx +
      '<div class="kd-tabs" role="tablist">' + WIN.map(function (x) { return '<button type="button" role="tab" data-kdw="' + x[0] + '" aria-selected="' + (x[0] === DW) + '">' + x[1].replace("Next ", "") + " <small>" + cnt(x) + "</small></button>"; }).join("") + "</div>" +
      '<ul class="kd-l">' + (li || '<li class="kd-e">No key events in this window.</li>') + "</ul>" + (rows.length > MAX ? '<button type="button" class="kd-more" data-kdmore>+' + (rows.length - MAX) + " more in this window</button>" : "") + "</section>";
  }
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
    var dw = t.closest("[data-kdw]"); if (dw) { DW = dw.getAttribute("data-kdw"); try { root.dispatchEvent(new Event("kev:change")); } catch (x) {} return; }
    if (t.closest("[data-kdmore]")) { W = DW; KO = true; OPEN = true; btn(); panel(); return; }
    if (t.closest(".dk-kev [data-kevall]")) { if (root.DESK_NAV) DESK_NAV.go("events"); return; }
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
    ".kev-tabs{display:flex;gap:4px;padding:4px 12px}.kev-tabs button{flex:1;background:#162132;border:1px solid #2a3647;color:#b9c5d6;border-radius:8px;padding:6px 4px;font:600 12px inherit;cursor:pointer}.kev-tabs button small{opacity:.7;font-weight:500}" +
    ".kev-tabs button[aria-selected=true]{background:rgba(232,185,61,.16);border-color:#d9b46a;color:#f3d27a}.kev-ko{display:flex;gap:6px;align-items:center;padding:8px 14px;font-size:12px;color:#cfd8e3}.kev-ko small{color:#8f9db3}" +
    ".kev-l{list-style:none;margin:0;padding:0 8px 8px;overflow:auto}.kev-d{padding:10px 6px 4px;font:700 11px 'IBM Plex Sans',sans-serif;letter-spacing:.06em;text-transform:uppercase;color:#e8b93d;border-bottom:1px solid #223045}" +
    ".kev-r{display:grid;grid-template-columns:86px 1fr auto;gap:10px;align-items:baseline;padding:7px 6px;border-bottom:1px solid #1b2738}.kev-r time{font:12px 'IBM Plex Mono',monospace;color:#8f9db3}.kev-r b{font:600 12px 'IBM Plex Mono',monospace;color:#e8b93d;white-space:nowrap}" +
    ".kev-r.key span{color:#f1f5f9;font-weight:600}.kev-r.past{opacity:.55}.kev-r.past b{color:#8f9db3}.kev-tag{font-style:normal;display:inline-block;margin-right:6px;padding:0 6px;border-radius:4px;background:rgba(232,185,61,.16);color:#f3d27a;font:700 10.5px 'IBM Plex Sans',sans-serif}" +
    ".kev-tag.oaba{background:rgba(63,185,127,.16);color:#5fd39a}.kev-e{padding:16px;color:#8f9db3}.kev-all{margin:0 12px 12px;background:none;border:1px solid #2a3647;border-radius:8px;color:#9fd0ff;padding:7px;font:600 12px inherit;cursor:pointer}";
  css.textContent += ".dk-kev .kd-next{display:flex;align-items:center;gap:12px;padding:10px 12px;margin:6px 0 8px;border-radius:10px;border:1px solid rgba(233,185,73,.38);background:linear-gradient(120deg,rgba(233,185,73,.12),rgba(233,185,73,.02));box-shadow:0 0 18px -6px rgba(233,185,73,.4)}" +
    ".dk-kev .kd-nl{flex:1;min-width:0}.dk-kev .kd-nl span{display:block;font-size:11px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:#e9b949}.dk-kev .kd-nl b{display:block;font-size:14px;color:#f3f7fc;margin:2px 0;line-height:1.3}.dk-kev .kd-nl small{color:#aab8cb;font-size:12px}" +
    ".dk-kev .kd-cd{font:700 24px/1 'IBM Plex Sans',sans-serif;color:#f6d27a;font-variant-numeric:tabular-nums;white-space:nowrap;text-shadow:0 0 12px rgba(233,185,73,.35)}" +
    ".dk-kev .kd-tabs{display:grid;grid-template-columns:repeat(4,1fr);gap:4px;margin-bottom:6px}.dk-kev .kd-tabs button{background:rgba(22,33,50,.7);border:1px solid rgba(130,170,230,.18);color:#b9c5d6;border-radius:8px;padding:5px 2px;font:600 12px 'IBM Plex Sans',sans-serif;cursor:pointer}" +
    ".dk-kev .kd-tabs button small{color:#8494aa;font-weight:500}.dk-kev .kd-tabs button[aria-selected=true]{background:rgba(47,123,255,.2);border-color:#2f7bff;color:#fff}.dk-kev .kd-tabs button[aria-selected=true] small{color:#cfe0ff}" +
    ".dk-kev .kd-l{list-style:none;margin:0;padding:0}.dk-kev .kd-d{padding:8px 2px 3px;font-size:11px;font-weight:700;letter-spacing:.05em;text-transform:uppercase;color:#e9b949}" +
    ".dk-kev .kd-r{display:grid;grid-template-columns:64px 1fr auto;gap:8px;align-items:baseline;padding:6px 2px;border-bottom:1px solid rgba(130,165,215,.1);font-size:12.5px}.dk-kev .kd-r time{color:#8f9db3}.dk-kev .kd-r span{color:#e6edf6}.dk-kev .kd-r b{color:#f3d27a;font-weight:600;font-variant-numeric:tabular-nums;white-space:nowrap}" +
    ".dk-kev .kd-r.past{opacity:.55}.dk-kev .kd-r.past b{color:#8f9db3}.dk-kev .kd-e{padding:10px 2px;color:#8f9db3;font-size:12.5px}.dk-kev .kd-more{margin-top:6px;background:none;border:0;color:#9fd0ff;font:600 12px 'IBM Plex Sans',sans-serif;cursor:pointer;padding:2px}";
  doc.head.appendChild(css);
  root.KEYEVENTS = { open: function () { OPEN = true; btn(); panel(); }, deskHTML: deskHTML, fill: fillCd };
})(window);

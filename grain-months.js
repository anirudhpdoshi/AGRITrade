/* grain-months.js — Grains › Overview › Option months (owner, Nov 30 2026).
   Compact: the current option month for Corn, Soybeans and Wheat. Expand: seven option months per commodity, one row each.
   Every number is the desk's own: price = the contract's delayed quote when one is on file (data.json grains.<k>.quotes),
   otherwise its settle (grains.<k>.curve); change = against the prior settle; option expiry and put/call open interest from the
   CME daily bulletin rows (grains.<k>.cme_months, dated). A month the bulletin does not list shows its futures price only. */
(function (root) {
  "use strict";
  var doc = root.document, GR = [["corn", "Corn", "ZC"], ["soybeans", "Soybeans", "ZS"], ["wheat", "Wheat", "ZW"]];
  var MON = { F: "Jan", G: "Feb", H: "Mar", J: "Apr", K: "May", M: "Jun", N: "Jul", Q: "Aug", U: "Sep", V: "Oct", X: "Nov", Z: "Dec" };
  var EXP = false; try { EXP = localStorage.getItem("desk.gm.exp") === "1"; } catch (e) {}
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function today() { return new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" }); }
  function mon(c) { var m = /([FGHJKMNQUVXZ])(\d\d)$/.exec(c || ""); return m ? MON[m[1]] + " ’" + m[2] : c; }
  function dshort(d) { return d ? new Date(d + "T12:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }) : ""; }
  function months(k) {
    var g = root.DATA && DATA.grains && DATA.grains[k]; if (!g) return [];
    var t = today(), Q = g.quotes || {}, B = (g.cme_months && g.cme_months.rows) || [], bd = g.cme_months && g.cme_months.date;
    var byC = {}; B.forEach(function (r) { byC[r.contract] = r; });
    var L = (g.curve || []).filter(function (r) { var b = byC[r.contract]; return !(b && b.expires && b.expires < t); }).slice(0, 7);
    return L.map(function (r) {
      var q = Q[r.contract], b = byC[r.contract], live = q && q.px != null && q.ts && new Date(q.ts).toLocaleDateString("en-CA", { timeZone: "America/Toronto" }) === t;
      var px = live ? +q.px : +r.settle, prev = live && root.GRAIN_BASE ? GRAIN_BASE.settleBase(g, r.contract, q.ts, null, null) : (r.prev != null ? +r.prev : null);   /* evening session: vs today's settle */
      return { c: r.contract, m: mon(r.contract), px: px, prev: prev, ch: prev != null && isFinite(px) ? (px - prev) * 100 : null, live: live, when: live ? q.label : "settle " + dshort(r.settle_date),
        exp: b && b.expires, dte: b && b.expires ? Math.max(0, Math.round((Date.parse(b.expires + "T12:00:00Z") - Date.parse(t + "T12:00:00Z")) / 864e5)) : null, pcr: b ? b.pcr : null, oi: b ? (b.calls_oi || 0) + (b.puts_oi || 0) : null, bd: bd };
    });
  }
  function cell(x, front) {
    return '<div class="gm-m' + (front ? " fr" : "") + '" title="' + esc(x.c + " futures · " + x.when + (x.exp ? " · options expire " + x.exp : "") + (x.pcr != null ? " · put/call OI " + x.pcr + " (CME bulletin " + x.bd + ")" : "")) + '">' +
      '<span class="gm-mo">' + esc(x.m) + " <small>" + esc(x.c) + "</small></span>" +
      '<b class="gm-px">$' + x.px.toFixed(4) + "</b>" +
      '<span class="gm-ch ' + (x.ch > 0 ? "up" : x.ch < 0 ? "dn" : "") + '">' + (x.ch == null ? "—" : (x.ch > 0 ? "▲ +" : x.ch < 0 ? "▼ −" : "") + Math.abs(x.ch).toFixed(2) + "¢") + '</span>' +
      '<span class="gm-ex">' + (x.exp ? "Opt exp " + esc(dshort(x.exp)) + " · " + x.dte + "d" : "expiry not in bulletin") + "</span>" +
      (x.pcr != null ? '<span class="gm-pc">P/C ' + x.pcr.toFixed(2) + "</span>" : "") + '<span class="gm-w">' + (x.live ? "delayed " : "") + esc(x.when.replace(/^settle /, "settle ")) + "</span></div>";
  }
  function html() {
    var rows = GR.map(function (g) { return { g: g, L: months(g[0]) }; }).filter(function (r) { return r.L.length; });
    if (!rows.length) return '<h2>Option months</h2><p class="note">No contract months on file yet.</p>';
    var bd = rows[0].L[0] && rows[0].L[0].bd;
    return '<div class="gm-hd"><h2>Option months <small>' + (EXP ? "next seven per commodity" : "current option month") + '</small></h2>' +
      '<label class="gm-tg"><input type="checkbox" data-gmexp' + (EXP ? " checked" : "") + '><span></span>Expand view</label></div>' +
      (EXP ? '<div class="gm-tw"><table class="gm-t no-tx no-nf"><tbody>' + rows.map(function (r) {
          return '<tr><th><button type="button" class="gm-n" data-gmgo="' + r.g[0] + '">' + r.g[1] + " <small>" + r.g[2] + "</small></button></th>" + r.L.map(function (x, i) { return "<td>" + cell(x, i === 0) + "</td>"; }).join("") + "</tr>"; }).join("") + "</tbody></table></div>"
        : '<div class="gm-cs">' + rows.map(function (r) { return '<div class="gm-c"><button type="button" class="gm-n" data-gmgo="' + r.g[0] + '">' + r.g[1] + " <small>" + r.g[2] + "</small></button>" + cell(r.L[0], true) + "</div>"; }).join("") + "</div>") +
      '<p class="gm-note">Price = the contract’s delayed quote today when the desk has one, otherwise its last settle; change vs the prior settle. Option expiry and put/call open interest: CME daily bulletin' + (bd ? " of " + esc(dshort(bd)) : "") + ". Click a commodity for its prices &amp; options chain.</p>";
  }
  function mount() {
    GR.forEach(function (g) {
      var S = doc.querySelector("#panel-" + g[0] + ' [data-subpanel="overview"]'); if (!S) return;
      var T = S.querySelector(".gm-tile");
      if (!T) { T = doc.createElement("div"); T.className = "tile wide gm-tile"; var nav = S.querySelector(":scope > .st-nav"); S.insertBefore(T, nav ? nav.nextSibling : S.firstChild); }
      var h = html(); if (T._h !== h) { T.innerHTML = h; T._h = h; }
    });
  }
  doc.addEventListener("change", function (e) { if (e.target.hasAttribute && e.target.hasAttribute("data-gmexp")) { EXP = e.target.checked; try { localStorage.setItem("desk.gm.exp", EXP ? "1" : "0"); } catch (x) {} mount(); } });
  doc.addEventListener("click", function (e) { var b = e.target.closest && e.target.closest("[data-gmgo]"); if (!b) return; var k = b.getAttribute("data-gmgo"); if (root.DESK_NAV) DESK_NAV.go(k, "prices", "grains"); });
  var t = 0; function soon() { clearTimeout(t); t = setTimeout(mount, 150); }
  GR.forEach(function (g) { var P = doc.getElementById("panel-" + g[0]); if (P && root.MutationObserver) new MutationObserver(function (m) { for (var i = 0; i < m.length; i++) if (!(m[i].target.closest && m[i].target.closest(".gm-tile"))) { soon(); return; } }).observe(P, { childList: true, subtree: true }); });
  setInterval(mount, 30000); setTimeout(mount, 800); root.addEventListener("load", soon);
  var css = doc.createElement("style");
  css.textContent = ".gm-hd{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:10px}.gm-hd h2{margin:0}.gm-hd h2 small{font:500 12px 'IBM Plex Sans',sans-serif;color:var(--muted);margin-left:8px}" +
    ".gm-tg{display:inline-flex;align-items:center;gap:8px;font:600 13px 'IBM Plex Sans',sans-serif;color:var(--ink);cursor:pointer;user-select:none}.gm-tg input{position:absolute;opacity:0;width:1px;height:1px}" +
    ".gm-tg span{width:36px;height:20px;border-radius:999px;background:#243244;position:relative;transition:background .15s}.gm-tg span::after{content:'';position:absolute;top:2px;left:2px;width:16px;height:16px;border-radius:50%;background:#cbd5e1;transition:transform .15s}" +
    ".gm-tg input:checked+span{background:#1f8f57}.gm-tg input:checked+span::after{transform:translateX(16px);background:#fff}.gm-tg input:focus-visible+span{outline:2px solid #6ed2eb;outline-offset:2px}" +
    ".gm-cs{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px}.gm-c{display:flex;flex-direction:column;gap:6px;border:1px solid var(--line);border-radius:10px;padding:10px 12px}" +
    ".gm-n{appearance:none;all:unset;cursor:pointer;font:700 13px 'IBM Plex Sans',sans-serif;letter-spacing:.04em;text-transform:uppercase;color:var(--ink)}.gm-n small{font:500 11px 'IBM Plex Mono',monospace;color:var(--muted);text-transform:none}.gm-n:hover{text-decoration:underline;text-underline-offset:3px}" +
    ".gm-m{display:flex;flex-direction:column;gap:2px;min-width:0}.gm-mo{font:600 12px 'IBM Plex Sans',sans-serif;color:#e8b93d}.gm-mo small{font:500 10.5px 'IBM Plex Mono',monospace;color:var(--muted)}" +
    ".gm-px{font:700 20px 'IBM Plex Sans',sans-serif;font-variant-numeric:tabular-nums;color:var(--ink);white-space:nowrap}.gm-c .gm-px{font-size:24px}" +
    ".gm-ch{font:600 12px 'IBM Plex Mono',monospace;color:var(--muted)}.gm-ch.up{color:#3fb97f}.gm-ch.dn{color:#e0655f}" +
    ".gm-ex,.gm-pc,.gm-w{font:500 11px 'IBM Plex Mono',monospace;color:var(--muted);white-space:nowrap}.gm-pc{color:#c9d4e2}" +
    ".gm-tw{overflow-x:auto}.gm-t{border-collapse:collapse;width:100%;min-width:900px}.gm-t th,.gm-t td{text-align:left!important;vertical-align:top;padding:8px 10px;border-bottom:1px solid var(--line);white-space:normal!important;font-family:inherit!important}" +
    ".gm-t th{position:sticky;left:0;background:var(--panel);min-width:110px;z-index:1}.gm-t td{border-left:1px solid var(--line)}.gm-t .gm-m.fr .gm-mo::after{content:' · current';color:#6ed2eb;font-size:10.5px}" +
    ".gm-note{font-size:11.5px;color:var(--muted);margin:10px 0 0;line-height:1.5}";
  doc.head.appendChild(css);
  root.GRAIN_MONTHS = { mount: mount, months: months };
})(window);
/* Grains › Grain Intelligence (owner brief, Dec 1 2026): the agri wire filtered to this grain, its USDA calendar, and where
   crop progress lives. Headlines come from the desk's feed (EVENTS feed via FEEDRAIL) — tagged by the feed's own grain tags. */
(function (root) {
  "use strict";
  var doc = root.document, NM = { corn: "Corn", soybeans: "Soybeans", wheat: "Wheat" };
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function hm(t) { return new Date(t).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }); }
  function cal(k) {
    var now = Date.now(), L = [];
    try { for (var d = 0; d < 30; d++) (EVENTS.on(now + d * 864e5) || []).forEach(function (e) { var lb = String(e.label || "").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
      if (e.t > now && /WASDE|USDA|Crop Progress|Export Sales|Export Inspections|Grain Stocks|Acreage|Crop Production|CFTC|Prospective|Plantings|StatCan|CONAB/i.test(lb) && !/refresh|desk/i.test(lb) && !L.some(function (x) { return x.lb === lb && x.t === e.t; })) L.push({ t: e.t, lb: lb }); }); } catch (e) {}
    return L.sort(function (a, b) { return a.t - b.t; }).slice(0, 8);
  }
  function html(k) {
    var FR = root.FEEDRAIL, F = FR && FR.feed ? FR.feed() : [];
    var W = F.filter(function (m) { var t = FR.tagsOf(m); return t[k] && m.t <= Date.now() + 6e4; }).map(function (m) { var it = FR.itemOf(m); return { t: m.t, src: it.src, url: it.url, txt: it.txt }; });
    if (FR && FR.intelRows) FR.intelRows(14).forEach(function (r) { if (r.crops.indexOf(NM[k]) >= 0) W.push({ t: r.t, src: r.src, url: r.url, txt: r.txt, v: r.verified }); });
    var sn = {}; W = W.filter(function (m) { var x = (m.txt || "").toLowerCase().slice(0, 60); if (!x || sn[x]) return false; sn[x] = 1; return true; }).sort(function (a, b) { return b.t - a.t; }).slice(0, 25);
    var C = cal(k);
    return '<h2>' + NM[k] + ' intelligence <small>wire filtered to ' + NM[k].toLowerCase() + " · USDA &amp; CFTC calendar</small></h2>" +
      '<div class="gi-g"><section><h3>Agri wire — ' + NM[k] + "</h3>" + (W.length ? '<ul class="gi-w">' + W.map(function (it) {
        return "<li><time>" + hm(it.t) + "</time><b>" + esc(it.src) + (it.v ? " ✓" : "") + "</b><span>" + (it.url ? '<a href="' + esc(it.url) + '" target="_blank" rel="noopener">' + esc(it.txt) + "</a>" : esc(it.txt)) + "</span></li>"; }).join("") + "</ul>" : '<p class="note">No ' + NM[k].toLowerCase() + "-tagged items in the feed yet.</p>") + "</section>" +
      '<section><h3>Coming up</h3>' + (C.length ? '<ul class="gi-c">' + C.map(function (e) { var K = DeskCore.keyReport(e); return "<li" + (K ? ' class="gi-k"' : "") + "><time>" + hm(e.t) + "</time><span>" + (K ? '<span class="key-pill">★ Key</span> ' : "") + esc(e.lb) + "</span></li>"; }).join("") + "</ul>" : '<p class="note">Nothing in the loaded calendar.</p>') +
      '<h3>Crop progress</h3><p class="note">USDA weekly condition, stage roller, yields and production for ' + NM[k].toLowerCase() + ' live in Intel.</p><button type="button" class="gi-b" data-gicrop="1">Open crop progress ↗</button>' +
      '<button type="button" class="gi-b" data-gisnap="1">Desk snapshot ↗</button></section></div>';
  }
  var PT = 0;   /* one repaint per burst of page changes, not one per mutation (owner Dec 2: commodity switch lag) */
  function paint() { [].forEach.call(doc.querySelectorAll(".tab-panel.active .gi-tile[data-gi]"), function (T) { if (!T.offsetParent) return; var h = html(T.getAttribute("data-gi")); if (T._h !== h) { T.innerHTML = h; T._h = h; } }); }
  doc.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("[data-gicrop],[data-gisnap]"); if (!b) return;
    var gb = doc.querySelector('#gnav .gnav-b[data-gnav="intel"]'); if (gb) gb.click();
    setTimeout(function () { var s = doc.querySelector(b.hasAttribute("data-gicrop") ? '[data-isub="crop"]' : '[data-isub="snap"]'); if (s) s.click(); }, 400);
  });
  setInterval(paint, 5000); root.addEventListener("load", function () { setTimeout(paint, 1500); });
  ["corn", "soybeans", "wheat"].forEach(function (k) { var P = doc.getElementById("panel-" + k); if (P && root.MutationObserver) new MutationObserver(function (m) { for (var i = 0; i < m.length; i++) if (!(m[i].target.closest && m[i].target.closest(".gi-tile"))) { clearTimeout(PT); PT = setTimeout(paint, 150); return; } }).observe(P, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] }); });
  var css = doc.createElement("style");
  css.textContent = ".gi-tile h2 small{font:500 12px 'IBM Plex Sans',sans-serif;color:var(--muted);margin-left:8px}.gi-g{display:grid;grid-template-columns:minmax(0,2fr) minmax(0,1fr);gap:16px}@media(max-width:900px){.gi-g{grid-template-columns:1fr}}" +
    ".gi-g h3{margin:4px 0 8px}.gi-w,.gi-c{list-style:none;margin:0 0 10px;padding:0}.gi-w li,.gi-c li{display:grid;grid-template-columns:110px minmax(0,auto) minmax(0,1fr);gap:4px 10px;padding:6px 0;border-bottom:1px solid var(--line);font-size:13px}" +
    ".gi-c li{grid-template-columns:110px minmax(0,1fr)}.gi-w time,.gi-c time{font:500 11.5px 'IBM Plex Mono',monospace;color:var(--muted)}.gi-w b{font-weight:600;white-space:nowrap}.gi-w a{color:inherit;text-decoration:none}.gi-w a:hover{text-decoration:underline}" +
    ".gi-b{appearance:none;font:600 12.5px 'IBM Plex Sans',sans-serif;color:var(--ink);background:transparent;border:1px solid var(--line);border-radius:8px;padding:6px 12px;cursor:pointer;margin:0 6px 6px 0}.gi-b:hover{border-color:#6ed2eb}";
  doc.head.appendChild(css);
})(window);

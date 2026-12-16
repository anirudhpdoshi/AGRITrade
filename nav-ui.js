/* nav-ui.js — G-01 task-based navigation. Seven groups on one row; the existing tab buttons become the contextual
   sub-row of the active group, so every page, badge, count and handler is kept exactly as before (nothing removed).
   Grains/Positioning keep the selected commodity and sub-tab; one click switches Corn/Wheat/Soybeans. */
(function (root) {
  var doc = root.document, tabs = doc.querySelector("nav.tabs");
  if (!tabs || doc.getElementById("gnav")) return;
  var GRAINS = ["corn", "wheat", "soybeans"];
  var G = [   /* id, label, child tab ids (first = default), hint — one button per page; a workspace shows its own (owner, Nov 29 2026) */
    ["desk", "Desk", ["desk"], "Live landing screen: US markets, grains, FX & rates, wire, breakouts and events"],
    ["grains", "Grains & Oilseeds", ["grains"], "Corn · Soybeans · Wheat — price tiles open each report"],
    ["fx", "USD/CAD", ["fx"], "Spot, forecast, forwards, yield spreads, rates, CFTC CAD, mineral exports"],
    ["macro", "Macro", ["macro"], "Macro table, CPI, US · Canada"],
    ["usx", "US Markets", ["usx"], "US indices: pulse, index radar, S&P 500 sectors, sector strength, fresh highs & lows"],
    ["usm", "Earnings", ["earnings"], "Search a company — its earnings and financial analysis"],
    ["world", "World Markets", ["world", "usmkt"], "Every venue: sessions, markets, alerts · US Markets: indexes, snapshot, sectors"],
    ["indices", "US Indices", ["indices"], "Weekly monitor, returns, volatility cones, Nifty correlation"],
    ["treasury", "Treasury", ["treasury"], "US government debt — borrowing, maturity & refinancing risk"],
    ["events", "Events", ["events"], "Today's and upcoming releases"],
    ["intel", "Global Intel", ["intel"], "SWOT brief, price cues, data releases, official indicators"],
    ["overview", "Briefing", ["briefing"], "US · CA briefing, markets pulse, catalyst calendar"],
    ["policy", "Policy", ["policy"], "Central banks: Fed, BoC and others — statements, minutes, votes, read-aloud"],
    ["india", "India Markets", ["india"], "NSE & BSE indices: pulse, index radar, sector strength, fresh highs & lows"],
    ["aidebt", "AI Debt", ["aidebt"], "AI-company debt raises, Jan 2021 – Nov 2026"],
    ["top6", "TOP 6", ["top6"], "Canada's six largest banks: forward guidance vs actuals, revisions, commentary, audit trail"],
    ["pmetals", "Precious Metals", ["pmetals"], "Gold, silver, platinum, palladium and copper — quotes, volatility cones & ranges, CFTC positioning"],
    ["oil", "Oil", ["oil"], "WTI, Brent, natural gas, gasoline and heating oil — quotes, Brent–WTI spread, CFTC WTI positioning"],
    ["breakouts", "Breakouts", ["breakouts"], "Live stream: day highs/lows, 52-week, moving-average breaks"],
    ["health", "System Health", ["health"], "Data, API and scheduler health"]
  ];
  /* terminal IA (owner brief, Nov 30 2026; Dec 2: Equities & Debt split into US Markets, Earnings, World, Treasury, AI Debt) — keys 1–9 */
  var WS = [["desk", "Desk", ["desk"], "Live landing screen — US markets, grains, FX & rates, wire and events"],
    ["grains", "Grains", ["grains"], "Corn · Soybeans · Wheat — overview, futures, options & roll, open interest & positioning, intelligence, fundamentals, input costs"],   /* one menu, no separate Positioning page (owner, Dec 15 2026) */
    ["pmetals", "Metals", ["pmetals"], "Precious metals — quotes, volatility cones & ranges, CFTC positioning"],
    ["oil", "Oil", ["oil"], "WTI, Brent, natural gas, gasoline and heating oil — quotes, Brent–WTI spread, CFTC WTI positioning"],   /* owner, Dec 15 2026 */
    ["fx", "FX & Rates", ["fx"], "USD/CAD spot, forwards, yield spreads, rates & policy, CAD positioning"],
    /* Equities & Debt broken into its own top menus (owner, Dec 2 2026) */
    ["usx", "US Markets", ["usx", "indices"], "US indices: pulse, index radar, sectors, breakouts · US indices weekly monitor"],
    ["earn", "Earnings", ["usm"], "Search a company — its earnings and financial analysis"],
    ["top6", "TOP 6", ["top6"], "Canada's six largest banks — forward guidance & management outlook, compared"],
    ["world", "World", ["world"], "World markets: every venue, sessions, markets, alerts"],
    ["treasury", "Treasury", ["treasury"], "US government debt — borrowing, maturity & refinancing risk"],
    ["aidebt", "AI Debt", ["aidebt"], "AI-company debt raises, Jan 2021 – Nov 2026"],
    ["macro", "Macro", ["macro"], "US + Canada indicators: dashboard, CPI, cycle & Fed, trade, releases"],
    ["india", "India", ["india"], "India Markets: NIFTY, BANKNIFTY, SENSEX, sector and thematic indices"],
    ["intel", "Intel", ["overview", "policy", "intel", "events"], "Briefing, central banks, crop progress & SWOT, events"],
    ["tools", "Tools", ["breakouts", "health"], "Breakout scanner and system health"]];
  function wsOf(g) { for (var i = 0; i < WS.length; i++) if (WS[i][2].indexOf(g) >= 0) return WS[i]; return WS[0]; }
  var LAST = {}; try { LAST = JSON.parse(localStorage.getItem("desk.gnav") || "{}") || {}; } catch (e) {}
  function save() { try { localStorage.setItem("desk.gnav", JSON.stringify(LAST)); } catch (e) {} }
  function btn(id) { return doc.getElementById("tabbtn-" + id); }
  function activePanel() { var a = doc.querySelector(".tab-panel.active"); return a ? a.id.replace("panel-", "") : ""; }
  function sub(p) { try { return (root.SUB || {})[p]; } catch (e) { return null; } }
  function groupOf(p) {
    if (GRAINS.indexOf(p) >= 0) return root.POSMODE && POSMODE.on ? "positioning" : "grains";   /* positioning-ui.js shows its reports on the grain page */
    for (var i = 0; i < G.length; i++) if (G[i][2].indexOf(p) >= 0) return G[i][0];
    return null;
  }
  function setGrainSub(k, s) { if (root.setSub && GRAINS.indexOf(k) >= 0) { try { setSub(k, s); } catch (e) {} } }

  /* the group bar */
  var bar = doc.createElement("div"); bar.id = "gnav"; bar.className = "gnav"; bar.setAttribute("role", "navigation"); bar.setAttribute("aria-label", "Desk sections");
  bar.innerHTML = '<div class="ws-btn ws-seg" id="ws-btn" role="group" aria-label="Workspace">' + WS.map(function (w) { return '<button type="button" class="ws-s" data-ws="' + w[0] + '" aria-pressed="false" title="' + w[3] + '">' + w[1] + "</button>"; }).join("") + '</div><span class="ws-sep"></span>' +
    G.map(function (g) { return '<button type="button" class="gnav-b" data-gnav="' + g[0] + '" title="' + g[3] + '">' + g[1] + "</button>"; }).join("") +
    '<div class="ws-pop" id="ws-pop" hidden role="menu">' + WS.map(function (w) { return '<button type="button" class="ws-o" role="menuitem" data-ws="' + w[0] + '"><b>' + w[1] + '</b><span>' + w[3] + "</span></button>"; }).join("") + "</div>";
  var wsBtn = bar.querySelector("#ws-btn"), wsPop = bar.querySelector("#ws-pop");
  doc.body.appendChild(wsPop);   /* outside the menu bar, which scrolls sideways and would clip it */
  function wsOpen(on) { if (on) { var r = wsBtn.getBoundingClientRect(); wsPop.style.left = Math.max(8, r.left) + "px"; wsPop.style.top = (r.bottom + 6) + "px"; } wsPop.hidden = !on; wsBtn.setAttribute("aria-expanded", on ? "true" : "false"); if (on) { var c = wsPop.querySelector(".ws-o.on") || wsPop.querySelector(".ws-o"); if (c) c.focus(); } }
  /* the three workspaces are always visible (owner Nov 30 2026) — one click, no dropdown */
  wsBtn.addEventListener("click", function (ev) { var s = ev.target.closest(".ws-s"); if (!s) return; ev.stopPropagation(); var w = WS.filter(function (x) { return x[0] === s.getAttribute("data-ws"); })[0];
    var g = WSL[w[0]] && w[2].indexOf(WSL[w[0]]) >= 0 ? WSL[w[0]] : w[2][0], gb = bar.querySelector('.gnav-b[data-gnav="' + g + '"]'); if (gb) gb.click(); });
  /* the selector picks a workspace only; its pages live in the row beside it (one entry point per page, owner Nov 29 2026) */
  var WSL = {}; try { WSL = JSON.parse(localStorage.getItem("desk.ws.last") || "{}"); } catch (e) {}
  wsPop.addEventListener("click", function (ev) {
    var b = ev.target.closest("[data-ws]"); if (!b) return; ev.stopPropagation(); wsOpen(false);
    var w = WS.filter(function (x) { return x[0] === b.getAttribute("data-ws"); })[0], g = WSL[w[0]] && w[2].indexOf(WSL[w[0]]) >= 0 ? WSL[w[0]] : w[2][0];
    var gb = bar.querySelector('.gnav-b[data-gnav="' + g + '"]'); if (gb) gb.click();
  });
  doc.addEventListener("click", function (ev) { if (!wsPop.hidden && !ev.target.closest("#ws-pop,#ws-btn")) wsOpen(false); });
  doc.addEventListener("keydown", function (ev) { if (ev.key === "Escape" && !wsPop.hidden) { wsOpen(false); wsBtn.focus(); } });
  tabs.parentNode.insertBefore(bar, tabs);
  tabs.classList.add("gnav-sub");
  /* the active page's own sections (Overview / Derivatives / Inputs / Fundamentals …) as one row of chips: one click each */
  var chips = doc.createElement("div"); chips.id = "gsub"; chips.className = "gsub"; chips.setAttribute("aria-label", "Sections of this page");
  tabs.parentNode.insertBefore(chips, tabs.nextSibling);
  function paintChips(p) {
    var X = root.GNAV_CHIPS && GNAV_CHIPS[p];
    if (X && !X.list().length) { chips.innerHTML = ""; chips.hidden = true; return; }   /* a page with one view has no section chips */
    if (X) { var XL = X.list(), xh = XL.map(function (x) { return '<button type="button" class="gsub-b" data-gx="' + p + "|" + x[0] + '" aria-pressed="' + !!x[2] + '">' + x[1] + "</button>"; }).join("");
      if (chips.innerHTML !== xh) chips.innerHTML = xh; chips.hidden = false; return; }
    var P = doc.getElementById("panel-" + p), seen = {}, L = [];
    if (P) [].forEach.call(P.querySelectorAll(".tn-h[data-sub]"), function (h) { var id = h.getAttribute("data-sub"); if (seen[id]) return; seen[id] = 1; L.push([id, h.getAttribute("data-name") || id, h.classList.contains("md-dot")]); });
    if (L.length < 2) { chips.innerHTML = ""; chips.hidden = true; return; }
    var cur = sub(p), h = L.map(function (x) { return '<button type="button" class="gsub-b' + (x[2] ? " md-dot" : "") + '" data-gsub="' + p + "|" + x[0] + '" aria-pressed="' + (x[0] === cur) + '">' + x[1].replace(/&/g, "&amp;").replace(/</g, "&lt;") + "</button>"; }).join("");
    if (chips.innerHTML !== h) chips.innerHTML = h; chips.hidden = false;
  }
  chips.addEventListener("click", function (ev) {
    var x = ev.target.closest("[data-gx]"); if (x) { var xq = x.getAttribute("data-gx").split("|"); if (root.GNAV_CHIPS && GNAV_CHIPS[xq[0]]) GNAV_CHIPS[xq[0]].go(xq[1]); setTimeout(paint, 40); return; }
    var b = ev.target.closest("[data-gsub]"); if (!b) return; var q = b.getAttribute("data-gsub").split("|"), P = doc.getElementById("panel-" + q[0]);
    var t = P && (P.querySelector('.subbtn[data-sub="' + q[1] + '"]') || P.querySelector('.tn-h[data-sub="' + q[1] + '"]'));
    if (t) t.click(); else if (root.setSub) setSub(q[0], q[1]);
    setTimeout(paint, 40);
  });
  /* each existing tab button is tagged with its group; only the active group's buttons show in the sub-row */
  (function () { var m = btn("macro"), f = btn("world"); if (m && f) tabs.insertBefore(m, f); })();   /* Macro first in its group */
  G.forEach(function (g) { g[2].forEach(function (id) { var b = btn(id); if (b) b.setAttribute("data-gnav-of", g[0]); }); });

  function paint() {
    var p = activePanel(), g = groupOf(p) || (p === "" ? null : null);
    if (!g) { var sel = doc.querySelector(".tab-btn[aria-selected=true][data-gnav-of]"); g = sel ? sel.getAttribute("data-gnav-of") : "grains"; }
    [].forEach.call(bar.querySelectorAll("[data-gnav]"), function (b) {
      var id = b.getAttribute("data-gnav"), on = id === g, kids = (G.filter(function (x) { return x[0] === id; })[0] || [0, 0, []])[2];
      b.setAttribute("aria-current", on ? "page" : "false");
      var any = function (c) { return kids.some(function (k) { var e = btn(k); return e && e.classList.contains(c); }); };
      b.classList.toggle("md-dot", (any("md-dot") || (id === "usm" && !!(root.ELOCK && ELOCK.hasFresh())))); b.classList.toggle("tab-today", any("tab-today"));
      var ttl = kids.map(function (k) { var e = btn(k); return e && e.title; }).filter(Boolean).join(" · "); b.title = ttl ? (G.filter(function (x) { return x[0] === id; })[0][3] + " — " + ttl) : G.filter(function (x) { return x[0] === id; })[0][3];
    });
    var W = wsOf(g); [].forEach.call(wsBtn.querySelectorAll(".ws-s"), function (s) { s.setAttribute("aria-pressed", s.getAttribute("data-ws") === W[0] ? "true" : "false"); });
    [].forEach.call(bar.querySelectorAll(".gnav-b[data-gnav]"), function (b) { b.classList.toggle("ws-off", W[2].indexOf(b.getAttribute("data-gnav")) < 0); });
    var TABBED = { top6: 1, metals: 1, pmetals: 1, oil: 1 };   /* pages whose report tabs live in the side menu (TOP 6, owner Dec 10 2026) keep it */
    var GM = root.GNAV_MAP || {};   /* a one-page menu needs no side rail — but a single group with sub-pages (FX & Rates: overview, derivatives, yield spreads, rates, forwards, minerals) keeps it */
    doc.body.classList.toggle("ws-one", W[2].length === 1 && W[0] !== "desk" && (GM[W[2][0]] || []).length <= 1 && !(root.SECTABS && SECTABS.has && SECTABS.has(W[2][0])) && !TABBED[W[2][0]]);   /* pages with section tabs (Treasury, AI Debt) keep the rail that lists them (owner, Dec 4) */
    var act = bar.querySelector('.gnav-b[data-gnav="' + g + '"]');   /* keep the active page visible in a narrow row */
    if (act && bar.scrollWidth > bar.clientWidth) { var br = bar.getBoundingClientRect(), ar = act.getBoundingClientRect(), padR = 12;
      if (ar.right > br.right - padR) bar.scrollLeft += ar.right - br.right + padR; else if (ar.left < br.left + wsBtn.offsetWidth + 24) bar.scrollLeft -= br.left + wsBtn.offsetWidth + 24 - ar.left; }
    [].forEach.call(wsPop.querySelectorAll("[data-ws]"), function (b) { b.classList.toggle("on", b.getAttribute("data-ws") === W[0]); });
    if (g && WSL[W[0]] !== g) { WSL[W[0]] = g; try { localStorage.setItem("desk.ws.last", JSON.stringify(WSL)); } catch (e) {} }
    var kidsOn = 0;
    [].forEach.call(tabs.querySelectorAll(".tab-btn"), function (b) { var of = b.getAttribute("data-gnav-of"), show = of === g && (g === "macro" || g === "intel"); b.classList.toggle("gnav-off", !show); if (show) kidsOn++; });
    tabs.classList.toggle("gnav-empty", kidsOn < 2);
    doc.body.setAttribute("data-gnav", g);
    paintChips(p);
    if (g && p) { LAST[g] = GRAINS.indexOf(p) >= 0 ? "grains" : p; save(); }
  }

  bar.addEventListener("click", function (ev) {
    if (ev.target.closest("#sn")) return;   /* the section menu (shell-nav.js) lives in this rail: its own clicks are not group clicks (owner Dec 2: Open Interest & Positioning snapped back to Overview) */
    var b = ev.target.closest("[data-gnav]"); if (!b) return;
    var g = b.getAttribute("data-gnav"), p = activePanel();
    if (g === "grains") {
      var gb = btn("grains"); if (GRAINS.indexOf(p) < 0 && gb) gb.click();
      var k = activePanel(); if (GRAINS.indexOf(k) < 0) k = "corn";
      if (sub(k) === "deriv") setGrainSub(k, LAST.grainSub && LAST.grainSub !== "deriv" ? LAST.grainSub : "overview");
    } else {
      var def = G.filter(function (x) { return x[0] === g; })[0][2], t = LAST[g] && def.indexOf(LAST[g]) >= 0 ? LAST[g] : def[0], tb = btn(t);
      if (tb) tb.click();
    }
    setTimeout(paint, 30);
  });

  /* one-click commodity switch keeps the sub-tab (overview / derivatives / inputs / fundamentals) */
  doc.addEventListener("click", function (ev) {
    var pick = ev.target.closest && ev.target.closest("[data-grain-pick]"); if (!pick) return;
    var from = activePanel(), s = GRAINS.indexOf(from) >= 0 ? sub(from) : null, to = pick.getAttribute("data-grain-pick");
    if (s) setTimeout(function () { if (sub(to) !== s) setGrainSub(to, s); paint(); }, 0);
  }, true);
  doc.addEventListener("click", function (ev) {
    var t = ev.target.closest && ev.target.closest(".tab-btn, [data-sub], [data-subp]"); if (!t) return;
    setTimeout(function () { var p = activePanel(); if (GRAINS.indexOf(p) >= 0 && sub(p) && sub(p) !== "deriv") { LAST.grainSub = sub(p); save(); } paint(); }, 40);
  });
  /* badges on the hidden buttons (red dot, "updated today") are mirrored on their group */
  try { new MutationObserver(function () { clearTimeout(paint._t); paint._t = setTimeout(paint, 80); }).observe(tabs, { subtree: true, attributes: true, attributeFilter: ["class", "aria-selected", "title"] }); } catch (e) {}
  /* cleaner header (owner, Nov 29 2026): zoom and Dark/Light move into the menu bar's right end; the empty top row goes */
  function dock() {
    var hb = doc.querySelector("header.topbar"); if (!hb) return;
    var rc = bar.querySelector(".rc-btn");
    ["dzSw", "themeSw"].forEach(function (id) { var e = doc.getElementById(id); if (e && !(e.closest && e.closest("#app-hd")) && (e.parentNode !== bar || (rc && e.compareDocumentPosition(rc) & 2))) { e.classList.add("gn-dock"); bar.insertBefore(e, rc || null); } });
    var left = [].filter.call(hb.children, function (c) { return getComputedStyle(c).display !== "none"; }).length;
    hb.classList.toggle("tb-empty", !left);
  }
  dock(); setTimeout(dock, 600);
  ["load", "desk:unlock"].forEach(function (e) { root.addEventListener(e, function () { setTimeout(paint, 200); setTimeout(dock, 250); }); });
  paint();

  var css = doc.createElement("style");
  css.textContent =
    ".gnav{display:flex;gap:4px;align-items:stretch;max-width:1888px;margin:8px auto 0;width:calc(100% - 32px);box-sizing:border-box;position:sticky;top:var(--strip-h,40px);z-index:41;padding:3px;border:1px solid var(--line2);border-radius:10px;background:var(--bg);overflow-x:auto;scrollbar-width:none}.gnav::-webkit-scrollbar{display:none}" +
    ".gnav-b{position:relative;flex:0 0 auto;appearance:none;border:0;background:transparent;color:var(--muted);font:700 13.5px 'IBM Plex Sans',sans-serif;padding:8px 14px;border-radius:7px;cursor:pointer;white-space:nowrap}" +
    ".gnav-b:hover{color:#fff;background:#14213a}.gnav-b[aria-current=page]{background:#1a2a42;color:#fff;box-shadow:inset 0 -2px 0 var(--cyan)}" +
    ".gnav-b:focus-visible{outline:2px solid var(--cyan);outline-offset:1px}" +
    ".gnav-b.tab-today{box-shadow:inset 0 -2px 0 #e8b93d}.gnav-b[aria-current=page].tab-today{box-shadow:inset 0 -2px 0 var(--cyan)}" +
    ".gnav-b.md-dot:after{content:'';position:absolute;top:5px;right:5px;width:6px;height:6px;border-radius:50%;background:var(--red)}" +
    ".gnav{align-items:center}.gnav-b.ws-off{display:none}" +
    ".ws-btn{flex:0 0 auto;display:inline-flex;align-items:center;gap:7px;appearance:none;border:1px solid rgba(110,210,235,.35);background:rgba(110,210,235,.07);color:#d6f1f8;font:600 11px 'IBM Plex Mono',monospace;letter-spacing:.12em;text-transform:uppercase;padding:7px 11px;border-radius:7px;cursor:pointer}" +
    "#gnav>.ws-btn{position:sticky;left:0;z-index:3;background:#0b1a21;box-shadow:8px 0 10px var(--bg,#070b11)}" +
    ".ws-btn i{font-style:normal;opacity:.7;font-size:10px}.ws-btn:hover,.ws-btn[aria-expanded=true]{background:rgba(110,210,235,.14);border-color:rgba(110,210,235,.6)}" +
    ".ws-seg{display:inline-flex;gap:2px;padding:2px!important;text-transform:none!important;letter-spacing:0!important;cursor:default!important}" +
    ".ws-s{appearance:none;border:0;background:transparent;color:var(--muted);font:600 13px 'IBM Plex Sans',sans-serif;padding:6px 13px;border-radius:6px;cursor:pointer;white-space:nowrap}" +
    ".ws-s:hover{color:var(--ink);background:rgba(110,210,235,.08)}.ws-s[aria-pressed=true]{color:#d6f1f8;background:rgba(110,210,235,.2);box-shadow:inset 0 0 0 1px rgba(110,210,235,.45)}" +
    ".ws-s:focus-visible{outline:2px solid var(--cyan);outline-offset:1px}" +
    ".ws-sep{flex:0 0 1px;align-self:stretch;margin:4px 6px;background:rgba(255,255,255,.08)}" +
    ".ws-pop{position:fixed;z-index:200;width:min(340px,calc(100vw - 24px));padding:6px;background:#0c121a;border:1px solid rgba(255,255,255,.09);border-radius:11px;box-shadow:0 18px 48px rgba(0,0,0,.55)}" +
    ".ws-o{display:block;width:100%;appearance:none;text-align:left;border:1px solid transparent;background:transparent;color:#dfe6ef;padding:9px 12px;border-radius:8px;cursor:pointer}" +
    ".ws-o b{display:block;font:600 11.5px 'IBM Plex Mono',monospace;letter-spacing:.12em;text-transform:uppercase;color:#cdb07a}.ws-o span{display:block;margin-top:3px;font:400 12px 'IBM Plex Sans',sans-serif;color:var(--faint,#8592a6);line-height:1.4}" +
    ".ws-o:hover,.ws-o:focus-visible{background:rgba(110,210,235,.08);outline:none}.ws-o.on{border-color:rgba(110,210,235,.45);background:rgba(110,210,235,.06)}.ws-o.on b{color:#d6f1f8}" +
    
    "#gnav .gn-dock{position:static!important;top:auto!important;right:auto!important;flex:0 0 auto;margin:0 0 0 6px!important;float:none!important;align-self:center;transform:none;zoom:.84}" +
    "#gnav>.gnav-b{padding-left:9px!important;padding-right:9px!important;font-size:13px!important}" +
    "header.topbar.tb-empty{display:none!important}" +
    "#gnav>.dz-sw.gn-dock{margin-left:auto!important}#gnav>.rc-btn{position:static!important;box-shadow:none!important;padding:4px 10px!important}#gnav>.gn-dock~.rc-btn{margin-left:8px!important}" +
    "nav.tabs.gnav-sub .tab-btn.gnav-off{display:none!important}nav.tabs.gnav-sub.gnav-empty{display:none}" +
    "nav.tabs.gnav-sub{margin-bottom:0;top:calc(var(--strip-h,40px) + 44px)}nav.tabs.gnav-sub .tab-btn{padding-top:5px;padding-bottom:5px;font-size:13px}" +
    ".gsub{display:flex;flex-wrap:wrap;gap:6px;max-width:1920px;margin:6px auto 12px;padding:0 16px;box-sizing:border-box}.gsub[hidden]{display:none}" +
    ".gsub-b{position:relative;appearance:none;border:1px solid var(--line2);background:transparent;color:var(--muted);font:600 12.5px 'IBM Plex Sans',sans-serif;padding:4px 13px;border-radius:999px;cursor:pointer}" +
    ".gsub-b:hover{color:#fff}.gsub-b[aria-pressed=true]{background:rgba(56,182,201,.16);color:#fff;border-color:rgba(56,182,201,.6)}.gsub-b.md-dot{padding-right:17px}.gsub-b.md-dot:after{content:'';position:absolute;top:50%;margin-top:-3px;right:6px;width:5px;height:5px;border-radius:50%;background:var(--red)}" +
    "nav.tabs.gnav-sub:not(.gnav-empty){padding-bottom:4px}" +
    "@media (max-width:760px){.gsub{flex-wrap:nowrap;overflow-x:auto}.gsub-b{flex:0 0 auto}.gnav-b{padding:7px 10px;font-size:12.5px}}";
  doc.head.appendChild(css);
  root.GNAV = { paint: paint, groupOf: groupOf };
})(window);

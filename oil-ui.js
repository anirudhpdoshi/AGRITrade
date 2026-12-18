/* oil-ui.js — Oil menu (owner, Dec 15 2026: "Add Oil as new menu" — the home for WTI crude CFTC positioning, which left the
   Grains › Positioning page). Two tabs, same pattern as the Metals menu:
   Overview — WTI, Brent, natural gas, RBOB gasoline and heating oil front-month futures from the World Markets feed (delayed),
   the Brent–WTI spread from those two quotes, and the latest CFTC managed-money net for WTI;
   CFTC positioning — WTI managed money, weekly, with the 10-week chart (cftc-more-ui.js, group "energy").
   Volatility & ranges (owner, Dec 18 2026: "create for energy also") — the 1σ / 2σ expected-range panel (sdrange.js) for each
   energy contract, from the quoted contract's own last 20 daily closes. */
(function (root) {
  "use strict";
  var doc = root.document, P = doc.getElementById("panel-oil"); if (!P) return;
  var TAB = "ov"; try { TAB = localStorage.getItem("desk.oil.tab") || "ov"; } catch (e) {}
  if (TAB !== "ov" && TAB !== "cftc" && TAB !== "vol") TAB = "ov";
  var VK = "wti"; try { VK = localStorage.getItem("desk.oil.vk") || "wti"; } catch (e) {}
  var M = [["wti", "WTI crude", "wti"], ["brent", "Brent crude", null], ["natgas", "Natural gas", null], ["rbob", "Gasoline (RBOB)", null], ["heatoil", "Heating oil (ULSD)", null]];
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function W(id) { try { var D = root.WORLD && WORLD._data(); return D && D.instruments.filter(function (x) { return x.id === id; })[0] || null; } catch (e) { return null; } }
  function f(v, d) { return v == null || v !== v ? "—" : (+v).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d }); }
  function ov() {
    var X = root.CFTCX && CFTCX.data();
    var rows = M.map(function (m) { var w = W(m[0]); if (!w || w.last == null) return "";
      var d = w.dec != null ? w.dec : 2, ch = w.prev_close ? w.last - w.prev_close : null, pc = w.prev_close ? (w.last / w.prev_close - 1) * 100 : null;
      var cx = m[2] && X && X.markets && X.markets[m[2]], cs = cx && cx.series[cx.series.length - 1];
      var ts = w.ts ? new Date(w.ts).toLocaleString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) + " ET" : "—";
      return "<tr><td><b>" + m[1] + "</b><small>" + esc(w.ex || "") + "</small></td><td class=\"n\"><b>" + f(w.last, d) + "</b><small>" + esc(w.ccy || "") + '</small></td><td class="n ' + (ch > 0 ? "up" : ch < 0 ? "dn" : "") + '">' + (ch == null ? "—" : (ch > 0 ? "▲ +" : ch < 0 ? "▼ −" : "") + f(Math.abs(ch), d)) +
        '</td><td class="n ' + (pc > 0 ? "up" : pc < 0 ? "dn" : "") + '">' + (pc == null ? "—" : (pc > 0 ? "+" : pc < 0 ? "−" : "") + f(Math.abs(pc), 2) + "%") + '</td><td class="n">' + (w.low != null && w.high != null ? f(w.low, d) + " – " + f(w.high, d) : "—") + "</td>" +
        '<td class="n ' + (cs ? (cs.net >= 0 ? "up" : "dn") : "") + '">' + (cs ? (cs.net > 0 ? "+" : "−") + Math.abs(cs.net).toLocaleString("en-US") + "<small>" + esc(cx.date) + "</small>" : m[2] ? '<span class="pm-na">pending</span>' : '<span class="pm-na">—</span>') + '</td><td class="n">' + esc(ts) + "</td></tr>"; }).join("");
    if (!rows) return '<div class="tile wide pm-ov"><h2>Oil &amp; energy</h2><p class="pm-na">The World Markets feed has not loaded yet.</p></div>';
    var b = W("brent"), t = W("wti"), sp = b && t && b.last != null && t.last != null ? b.last - t.last : null, sp0 = b && t && b.prev_close && t.prev_close ? b.prev_close - t.prev_close : null;
    return '<div class="tile wide pm-ov"><h2>Oil &amp; energy <span class="h2note">— NYMEX / ICE front-month futures from the World Markets feed (delayed) · CFTC managed money for WTI</span></h2>' +
      '<div class="tbl-scroll"><table class="pm-t"><thead><tr><th>Market</th><th>Last</th><th>Change</th><th>%</th><th>Day low – high</th><th>CFTC managed money</th><th>Quote time</th></tr></thead><tbody>' + rows + "</tbody></table></div>" +
      (sp != null ? '<div class="pm-ratio"><b>Brent – WTI spread</b> $' + f(sp, 2) + "/bbl" + (sp0 != null ? ' <span class="' + (sp > sp0 ? "up" : "dn") + '">(' + (sp > sp0 ? "▲ +" : "▼ −") + f(Math.abs(sp - sp0), 2) + " vs prior close)</span>" : "") + " <small>from the two futures quotes</small></div>" : "") +
      '<p class="pm-note">Why it matters to the desk: crude sets ethanol and soybean-oil demand and moves the Canadian dollar (USD/CAD usually falls when oil rises). <b>CFTC positioning</b> tab — weekly WTI managed-money net with the 10-week chart.</p></div>';
  }
  function render() {
    if (!P.classList.contains("active")) return;
    var tabs = '<div class="pm-tabs" role="tablist">' + [["ov", "Overview"], ["vol", "Volatility &amp; ranges"], ["cftc", "CFTC positioning"]].map(function (t) { return '<button type="button" role="tab" data-oilt="' + t[0] + '" aria-selected="' + (TAB === t[0]) + '">' + t[1] + "</button>"; }).join("") + "</div>";
    if (!P.querySelector(".pm-wrap")) P.innerHTML = '<div class="pm-wrap"><div class="pm-hd"><h1>Oil</h1>' + tabs + '</div><div class="pm-body"></div></div>';
    else P.querySelector(".pm-tabs").outerHTML = tabs;
    var B = P.querySelector(".pm-body");
    if (TAB === "cftc") { if (!B.querySelector(".cx-mount-oil")) { B.innerHTML = '<div class="cx-mount-oil"></div>'; if (root.CFTCX) CFTCX.mount(B.firstChild, "energy"); } }
    else if (TAB === "vol") { if (!M.some(function (m) { return m[0] === VK; })) VK = "wti";
      var hv = '<div class="tile wide"><h2>Volatility &amp; ranges <span class="h2note">— 1σ / 2σ expected ranges from the last 20 daily returns of each contract</span></h2><div class="rg-chips" role="group" aria-label="Contract">' +
        M.map(function (m) { return '<button type="button" data-oilv="' + m[0] + '" aria-pressed="' + (m[0] === VK) + '">' + m[1] + "</button>"; }).join("") + '</div><div class="sdr-m" data-sdr-k="' + VK + '"></div></div>';
      if (B._h !== hv) { B.innerHTML = hv; B._h = hv; } }
    else { var h = ov(); if (B._h !== h) { B.innerHTML = h; B._h = h; } }
  }
  P.addEventListener("click", function (e) { var v = e.target.closest("[data-oilv]"); if (v) { VK = v.getAttribute("data-oilv"); try { localStorage.setItem("desk.oil.vk", VK); } catch (x) {} render(); return; }
    var b = e.target.closest("[data-oilt]"); if (!b) return; TAB = b.getAttribute("data-oilt"); try { localStorage.setItem("desk.oil.tab", TAB); } catch (x) {} var B = P.querySelector(".pm-body"); B.innerHTML = ""; B._h = ""; render(); });
  if (root.MutationObserver) new MutationObserver(render).observe(P, { attributes: true, attributeFilter: ["class"] });
  setInterval(function () { if (TAB === "ov") render(); }, 5000);
  root.OIL = { render: render };
})(window);

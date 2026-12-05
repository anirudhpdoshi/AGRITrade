/* pm-ui.js — Precious Metals menu (owner, Dec 4 2026: "precious metals as a new menu and volatility cone").
   Three tabs: Overview (gold, silver, platinum, palladium and copper quotes from the World Markets feed, the gold/silver ratio,
   today's 68 % daily range and the latest CFTC managed-money net for each), Volatility & ranges (range-ui.js, group "metals")
   and CFTC positioning (cftc-more-ui.js, group "metals"). Nothing is estimated here; each figure names its source. */
(function (root) {
  "use strict";
  var doc = root.document, P = doc.getElementById("panel-pmetals"); if (!P) return;
  var TAB = "ov"; try { TAB = localStorage.getItem("desk.pm.tab") || "ov"; } catch (e) {}
  var M = [["gold", "Gold", "GOLD"], ["silver", "Silver", "SILVER"], ["platinum", "Platinum", "PLATINUM"], ["palladium", "Palladium", "PALLADIUM"], ["copper", "Copper", null]];
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function W(id) { try { var D = root.WORLD && WORLD._data(); return D && D.instruments.filter(function (x) { return x.id === id; })[0] || null; } catch (e) { return null; } }
  function f(v, d) { return v == null || v !== v ? "—" : (+v).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d }); }
  function ov() {
    var R = root.RANGES && RANGES.data(), X = root.CFTCX && CFTCX.data();
    var rows = M.map(function (m) { var w = W(m[0]); if (!w || w.last == null) return '<tr><td>' + m[1] + '</td><td colspan="8" class="pm-na">No quote in the World Markets feed</td></tr>';
      var d = w.dec != null ? w.dec : 2, ch = w.prev_close ? w.last - w.prev_close : null, pc = w.prev_close ? (w.last / w.prev_close - 1) * 100 : null;
      var e = R && R.inst && m[2] && R.inst[m[2]], rg = e && e.ranges && e.ranges.d && e.ranges.d.bands["68"], cx = X && X.markets && X.markets[m[0]], cs = cx && cx.series[cx.series.length - 1];
      var ts = w.ts ? new Date(w.ts).toLocaleString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) + " ET" : "—";
      return "<tr><td><b>" + m[1] + '</b><small>' + esc(w.name) + "</small></td><td class=\"n\"><b>" + f(w.last, d) + '</b><small>' + esc(w.ccy || "") + '</small></td><td class="n ' + (ch > 0 ? "up" : ch < 0 ? "dn" : "") + '">' + (ch == null ? "—" : (ch > 0 ? "+" : ch < 0 ? "−" : "") + f(Math.abs(ch), d)) + '</td><td class="n ' + (pc > 0 ? "up" : pc < 0 ? "dn" : "") + '">' + (pc == null ? "—" : (pc > 0 ? "+" : "") + f(pc, 2) + "%") + '</td><td class="n">' + f(w.low, d) + " – " + f(w.high, d) + "</td>" +
        '<td class="n">' + (rg ? f(rg[0], d) + " – " + f(rg[1], d) + "<small>σ " + f(e.ranges.d.sigma_pct, 2) + "% · close " + esc(e.asof) + "</small>" : '<span class="pm-na">' + (m[2] ? "pending" : "not modelled") + "</span>") + "</td>" +
        '<td class="n">' + (e && e.regime ? esc(e.regime) + "<small>1M vol pct " + f(e.regime_rank, 0) + "</small>" : "—") + "</td>" +
        '<td class="n ' + (cs ? (cs.net >= 0 ? "up" : "dn") : "") + '">' + (cs ? (cs.net > 0 ? "+" : "−") + Math.abs(cs.net).toLocaleString("en-US") + "<small>" + esc(cx.date) + "</small>" : '<span class="pm-na">pending</span>') + '</td><td class="n">' + esc(ts) + "</td></tr>"; }).join("");
    var g = W("gold"), s = W("silver"), gsr = g && s && g.last && s.last ? g.last / s.last : null;
    var gp = g && s && g.prev_close && s.prev_close ? g.prev_close / s.prev_close : null;
    return '<div class="tile wide pm-ov"><h2>Precious metals <span class="h2note">— COMEX / NYMEX front-month futures from the World Markets feed (delayed) · daily range from the range engine · CFTC managed money</span></h2>' +
      '<div class="tbl-scroll"><table class="pm-t"><thead><tr><th>Metal</th><th>Last</th><th>Change</th><th>%</th><th>Day low – high</th><th>Next-session 68 % range</th><th>Vol regime</th><th>CFTC managed money</th><th>Quote time</th></tr></thead><tbody>' + rows + "</tbody></table></div>" +
      (gsr ? '<div class="pm-ratio"><b>Gold / silver ratio</b> ' + f(gsr, 2) + (gp ? ' <span class="' + (gsr > gp ? "up" : "dn") + '">(' + (gsr > gp ? "+" : "−") + f(Math.abs(gsr - gp), 2) + " vs prior close)</span>" : "") + " <small>ounces of silver per ounce of gold, from the two futures quotes</small></div>" : "") +
      '<p class="pm-note">Tabs: <b>Volatility &amp; ranges</b> — volatility cone, realised-vol windows, GVZ for gold, next session / week / month 68–95–99.92 % ranges with their historical hit rate · <b>CFTC positioning</b> — weekly managed-money nets with the 10-week chart.</p></div>';
  }
  function render() {
    if (!P.classList.contains("active")) return;
    var tabs = '<div class="pm-tabs" role="tablist">' + [["ov", "Overview"], ["vol", "Volatility &amp; ranges"], ["cftc", "CFTC positioning"]].map(function (t) { return '<button type="button" role="tab" data-pmt="' + t[0] + '" aria-selected="' + (TAB === t[0]) + '">' + t[1] + "</button>"; }).join("") + "</div>";
    if (!P.querySelector(".pm-wrap")) P.innerHTML = '<div class="pm-wrap"><div class="pm-hd"><h1>Precious Metals</h1>' + tabs + '</div><div class="pm-body"></div></div>';
    else P.querySelector(".pm-tabs").outerHTML = tabs;
    var B = P.querySelector(".pm-body");
    if (TAB === "vol") { if (!B.querySelector(".rg-mount-pm")) { B.innerHTML = '<div class="rg-mount-pm"></div>'; RANGES.mount(B.firstChild, "metals"); } }
    else if (TAB === "cftc") { if (!B.querySelector(".cx-mount-pm")) { B.innerHTML = '<div class="cx-mount-pm"></div>'; CFTCX.mount(B.firstChild, "metals"); } }
    else { var h = ov(); if (B._h !== h) { B.innerHTML = h; B._h = h; } }
  }
  P.addEventListener("click", function (e) { var b = e.target.closest("[data-pmt]"); if (!b) return; TAB = b.getAttribute("data-pmt"); try { localStorage.setItem("desk.pm.tab", TAB); } catch (x) {} P.querySelector(".pm-body").innerHTML = ""; P.querySelector(".pm-body")._h = ""; render(); });
  if (root.MutationObserver) new MutationObserver(render).observe(P, { attributes: true, attributeFilter: ["class"] });
  setInterval(function () { if (TAB === "ov") render(); }, 5000);
  var css = doc.createElement("style");
  css.textContent = ".pm-wrap{padding:4px 0 24px}.pm-hd{display:flex;align-items:center;gap:16px;flex-wrap:wrap;margin-bottom:12px}.pm-hd h1{margin:0;font-size:20px}.pm-tabs{display:flex;gap:4px;border-bottom:1px solid var(--line)}" +
    ".pm-tabs button{background:none;border:0;border-bottom:2px solid transparent;color:var(--muted);padding:8px 12px;font:600 13px 'IBM Plex Sans',sans-serif;cursor:pointer}.pm-tabs button[aria-selected=true]{color:var(--ink);border-bottom-color:var(--amber)}" +
    ".pm-t{width:100%;border-collapse:collapse;font-size:13px}.pm-t th{color:var(--faint);font-weight:700;text-align:left;padding:7px 8px;border-bottom:1px solid var(--line2);white-space:nowrap}.pm-t td{padding:8px;border-bottom:1px solid var(--line);vertical-align:top}" +
    ".pm-t td.n{text-align:right;font-family:'IBM Plex Mono',monospace;white-space:nowrap}.pm-t th:not(:first-child){text-align:right}.pm-t small{display:block;color:var(--faint);font:11px 'IBM Plex Sans',sans-serif}.pm-t .up,.pm-ratio .up{color:var(--green)}.pm-t .dn,.pm-ratio .dn{color:var(--red)}.pm-na{color:var(--faint)}" +
    ".pm-ratio{margin:10px 0;font-size:13px}.pm-ratio small{color:var(--faint)}.pm-note{font-size:12px;color:var(--faint)}";
  doc.head.appendChild(css);
  root.PMETALS = { render: render };
})(window);

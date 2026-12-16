/* fx-cross-ui.js — FX cross-rate matrix on the Desk, above Prediction markets (owner, Dec 15 2026, Bloomberg "FX Cross Rates"
   reference). Each cell = the price of one COLUMN currency in ROW-currency units (row USD × column EUR = EUR/USD), so a row
   reads "what the column currencies cost in my currency". Colour = that cross's move against the previous close: green it
   rose, red it fell, deeper for bigger moves (full colour at ±0.5%), grey unchanged.
   Data: the World Markets feed (Yahoo FX pairs, delayed, each with its own quote time). Crosses are built from the USD legs:
   value of 1 unit in USD, u(c) = EURUSD, 1/USDJPY, … ; cell = u(col) / u(row); its previous value uses each leg's previous close.
   A currency without a quote is left out — nothing is estimated. */
(function (root) {
  "use strict";
  var doc = root.document, SEC = null, SECH = "", OBS = null;
  /* id of the World pair, and whether it is quoted as CCY/USD (true) or USD/CCY (false) */
  var LEG = { EUR: ["eurusd", 1], GBP: ["gbpusd", 1], AUD: ["audusd", 1], NZD: ["nzdusd", 1], JPY: ["usdjpy", 0], CHF: ["usdchf", 0], CAD: ["usdcad", 0], HKD: ["usdhkd", 0], NOK: ["usdnok", 0], SEK: ["usdsek", 0] };
  var COLS = ["USD", "EUR", "JPY", "GBP", "CHF"], ROWS1 = ["USD", "EUR", "JPY", "GBP", "CHF", "CAD"], ROWS2 = ["AUD", "NZD", "HKD", "NOK", "SEK"];
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function W() { try { return root.WORLD && WORLD._data ? WORLD._data() : null; } catch (e) { return null; } }
  function legs() {
    var D = W(), out = { USD: { u: 1, u0: 1, ts: null } }; if (!D || !D.instruments) return null;
    var by = {}; D.instruments.forEach(function (x) { by[x.id] = x; });
    Object.keys(LEG).forEach(function (c) { var x = by[LEG[c][0]], dir = LEG[c][1];
      if (!x || !(x.last > 0)) return; var p0 = x.prev_close > 0 ? +x.prev_close : null;
      out[c] = { u: dir ? +x.last : 1 / x.last, u0: p0 ? (dir ? p0 : 1 / p0) : null, ts: x.ts || null, q: x.quality || "" }; });
    return out;
  }
  function fmt(v) { return v >= 100 ? v.toFixed(2) : v >= 10 ? v.toFixed(3) : v.toFixed(4); }
  function bg(p) {
    if (p == null || !isFinite(p)) return "";
    var a = Math.min(1, Math.abs(p) / 0.5), k = Math.abs(p) < 0.005 ? "n" : p > 0 ? "u" : "d";
    return k === "n" ? ' class="n"' : ' class="' + k + '" style="--a:' + (0.18 + 0.72 * a).toFixed(2) + '"';
  }
  function block(L, rows) {
    var head = "<tr><th></th>" + COLS.map(function (c) { return "<th>" + c + "</th>"; }).join("") + "</tr>";
    var body = rows.filter(function (r) { return L[r]; }).map(function (r) {
      return "<tr><th>" + r + "</th>" + COLS.map(function (c) {
        if (r === c) return '<td class="x"></td>';
        if (!L[c]) return "<td>—</td>";
        var v = L[c].u / L[r].u, v0 = L[c].u0 && L[r].u0 ? L[c].u0 / L[r].u0 : null, p = v0 ? (v / v0 - 1) * 100 : null;
        return "<td" + bg(p) + ' title="1 ' + c + " = " + fmt(v) + " " + r + (p != null ? " · " + (p > 0 ? "+" : p < 0 ? "−" : "") + Math.abs(p).toFixed(2) + "% vs previous close" : "") + '">' + fmt(v) + "</td>"; }).join("") + "</tr>"; }).join("");
    return body ? "<table>" + head + body + "</table>" : "";
  }
  function html() {
    var L = legs(); if (!L || Object.keys(L).length < 4) return "";
    var ts = Object.keys(L).map(function (c) { return L[c].ts ? Date.parse(L[c].ts) : NaN; }).filter(isFinite), lo = ts.length ? Math.min.apply(null, ts) : null, hi = ts.length ? Math.max.apply(null, ts) : null;
    var tm = function (t) { return new Date(t).toLocaleTimeString("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "2-digit" }); };
    var miss = Object.keys(LEG).filter(function (c) { return !L[c]; });
    return '<div class="kr-hd"><b>FX cross rates</b><small>' + (hi ? (lo !== hi ? tm(lo) + "–" + tm(hi) : tm(hi)) + " ET · delayed" : "delayed") + "</small></div>" +
      '<div class="fxx-t">' + block(L, ROWS1) + block(L, ROWS2) + "</div>" +
      '<p class="fxx-n">Cell = 1 column currency in row-currency units · green rose / red fell vs previous close' + (miss.length ? " · no quote: " + miss.join(", ") : "") + "</p>";
  }
  function onDesk() { var P = doc.getElementById("panel-desk"); return !!(P && P.classList.contains("active")); }
  function paint() {
    var P = doc.getElementById("panel-desk"), side = P && P.querySelector(".dk-side"); if (!side) return;
    if (!SEC) { SEC = doc.createElement("section"); SEC.id = "fxx-rail"; SEC.className = "kev-rail fxx-rail no-nf"; SEC.setAttribute("aria-label", "FX cross rates"); }
    var h = onDesk() ? html() : ""; SEC.hidden = !h;
    if (h !== SECH) { SEC.innerHTML = h; SECH = h; }
    if (side.firstChild !== SEC) side.insertBefore(SEC, side.firstChild);
    if (root.MutationObserver && !OBS) { OBS = new MutationObserver(function () { var sd = P.querySelector(".dk-side"); if (sd && sd.firstChild !== SEC) paint(); }); OBS.observe(P, { childList: true }); }
  }
  var css = doc.createElement("style");
  css.textContent = "#panel-desk .dk-side .fxx-rail{margin:0 0 8px}" +
    ".fxx-t table{width:100%;border-collapse:separate;border-spacing:1px;table-layout:fixed;font:600 11px 'IBM Plex Mono',monospace;font-variant-numeric:tabular-nums}" +
    ".fxx-t table+table{margin-top:6px}" +
    ".fxx-t th{font:700 10.5px 'IBM Plex Sans',sans-serif;color:#c9d4e3;padding:2px 3px;text-align:center}.fxx-t tr>th:first-child{text-align:left;width:34px}" +
    ".fxx-t td{padding:3px 2px;text-align:center;color:#e8edf3;background:rgba(120,135,155,.16);border-radius:2px;white-space:nowrap;overflow:hidden;text-overflow:clip}" +
    ".fxx-t td.u{background:rgba(46,184,92,var(--a));color:#fff}.fxx-t td.d{background:rgba(214,58,58,var(--a));color:#fff}.fxx-t td.n{background:rgba(120,135,155,.28)}.fxx-t td.x{background:transparent}" +
    ".fxx-n{margin:5px 0 0;font-size:10.5px;color:#8494aa;line-height:1.35}";
  doc.head.appendChild(css);
  setInterval(paint, 5000);
  doc.addEventListener("click", function () { setTimeout(paint, 150); }, true);
  if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", function () { setTimeout(paint, 300); }); else setTimeout(paint, 300);
  root.FXCROSS = { paint: paint, html: html };
})(window);

/* ma-core.js — one moving-average standard for every grain chart (owner, Nov 29 2026).
   EMA by default (the desk's Overview read, tiles and sigma fan already use EMAs), SMA on request; 20 / 50 / 100 / 200
   sessions; the same colours and labels everywhere. The choice is a per-viewer convenience, remembered in this browser.
   EMA(n) is seeded with the simple average of the first n closes, then E = E + 2/(n+1)·(close − E). */
(function (root) {
  var KEY = "desk.ma.type", T = "ema";
  try { var v = localStorage.getItem(KEY); if (v === "sma" || v === "ema") T = v; } catch (e) {}
  var COL = { 20: "#e3c14d", 50: "#38b6c9", 100: "#b98bf0", 200: "#ff8a5c" };
  function series(c, n, type) {
    var o = new Array(c.length).fill(null), t = type || T;
    if (c.length < n) return o;
    if (t === "sma") { var s = 0; for (var i = 0; i < c.length; i++) { s += c[i]; if (i >= n) s -= c[i - n]; if (i >= n - 1) o[i] = s / n; } return o; }
    var k = 2 / (n + 1), e = 0, j;
    for (j = 0; j < n; j++) e += c[j];
    e /= n; o[n - 1] = e;
    for (j = n; j < c.length; j++) { e += k * (c[j] - e); o[j] = e; }
    return o;
  }
  function label(n, t) { return ((t || T) === "ema" ? "EMA" : "MA") + n; }
  function toggleHTML() {
    return '<span class="ma-tg" role="group" aria-label="Average type">' + [["ema", "EMA"], ["sma", "SMA"]].map(function (x) {
      return '<button type="button" data-ma-type="' + x[0] + '" aria-pressed="' + (x[0] === T) + '" title="' + (x[0] === "ema" ? "Exponential moving average (weights recent sessions more)" : "Simple moving average (equal weight)") + '">' + x[1] + "</button>"; }).join("") + "</span>";
  }
  function set(t) { if (t !== "ema" && t !== "sma") return; T = t; try { localStorage.setItem(KEY, t); } catch (e) {} try { root.dispatchEvent(new CustomEvent("ma:type", { detail: t })); } catch (e) {} }
  root.document && root.document.addEventListener("click", function (ev) { var b = ev.target.closest && ev.target.closest("[data-ma-type]"); if (b) { ev.preventDefault(); set(b.getAttribute("data-ma-type")); } });
  if (root.document) { var css = root.document.createElement("style");
    css.textContent = ".ma-tg{display:inline-flex;gap:2px;padding:2px;border:1px solid rgba(255,255,255,.08);border-radius:7px;vertical-align:middle}" +
      ".ma-tg button{appearance:none;border:0;background:transparent;color:var(--faint,#8592a6);font:600 10.5px 'IBM Plex Mono',monospace;letter-spacing:.06em;padding:3px 8px;border-radius:5px;cursor:pointer}" +
      ".ma-tg button[aria-pressed=true]{background:rgba(110,210,235,.12);color:#d6f1f8}";
    (root.document.head || root.document.documentElement).appendChild(css); }
  root.MACORE = { type: function () { return T; }, set: set, series: series, label: label, color: function (n) { return COL[n]; }, toggleHTML: toggleHTML, NS: [20, 50, 100, 200] };
  if (typeof module !== "undefined") module.exports = root.MACORE;
})(typeof window !== "undefined" ? window : globalThis);

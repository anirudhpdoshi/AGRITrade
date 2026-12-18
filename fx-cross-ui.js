/* fx-cross-ui.js — FX cross-rate matrix on the Desk, above Prediction markets (owner, Dec 15 2026, Bloomberg "FX Cross Rates"
   reference; same evening: "rates must be refreshed live like the live wire" and "zoom does not work").
   Each cell = the price of one COLUMN currency in ROW-currency units (row USD × column EUR = EUR/USD). Colour = that cross's
   move against the previous close: green rose, red fell, deeper for bigger moves (full colour at ±0.5%), grey unchanged.
   Prices:
   - LIVE while the FX market is open: USD reference rates for every currency polled every 30 s in the browser (the same
     keyless reference-rate source the USD/CAD tile uses when its stream is quiet); a rate more than 3% from the World feed
     is rejected as a bad print and that currency falls back to the feed;
   - otherwise, or when the poll fails: the World Markets feed (Yahoo FX pairs, delayed, each with its own quote time).
   Previous close = each USD leg's previous close in the World feed. Crosses: u(c) = value of 1 unit in USD; cell = u(col)/u(row).
   The table is built once and its cells are updated in place (with a short flash on a change), so hover tools such as the
   ⤢ Zoom viewer keep working; the header also has its own Zoom button. A currency without any quote is left out. */
(function (root) {
  "use strict";
  var doc = root.document, tried = 0, SEC = null, OBS = null, BUILT = "", LIVE = null, liveAt = 0, liveFail = 0, polling = false;
  var LEG = { EUR: ["eurusd", 1], GBP: ["gbpusd", 1], AUD: ["audusd", 1], NZD: ["nzdusd", 1], JPY: ["usdjpy", 0], CHF: ["usdchf", 0], CAD: ["usdcad", 0], HKD: ["usdhkd", 0], NOK: ["usdnok", 0], SEK: ["usdsek", 0] };
  var COLS = ["USD", "EUR", "JPY", "GBP", "CHF"], ROWS1 = ["USD", "EUR", "JPY", "GBP", "CHF", "CAD"], ROWS2 = ["AUD", "NZD", "HKD", "NOK", "SEK"];
  function W() { try { return root.WORLD && WORLD._data ? WORLD._data() : null; } catch (e) { return null; } }
  function fxOpen() { try { return root.MKT && MKT.fx ? !!MKT.fx() : true; } catch (e) { return true; } }
  function feedLegs() {
    var D = W(), out = { USD: { u: 1, u0: 1, ts: null, src: "" } }; if (!D || !D.instruments) return null;
    var by = {}; D.instruments.forEach(function (x) { by[x.id] = x; });
    Object.keys(LEG).forEach(function (c) { var x = by[LEG[c][0]], dir = LEG[c][1];
      if (!x || !(x.last > 0)) return; var p0 = x.prev_close > 0 ? +x.prev_close : null;
      out[c] = { u: dir ? +x.last : 1 / x.last, u0: p0 ? (dir ? p0 : 1 / p0) : null, ts: x.ts ? Date.parse(x.ts) : null, src: "feed" }; });
    return out;
  }
  /* live reference rates layered over the feed (previous close always from the feed) */
  /* tick-by-tick legs from the browser stream (OANDA via Finnhub), newer than the 30 s reference poll (Dec 17 2026) */
  var TK = { EUR: ["OANDA:EUR_USD", 1], GBP: ["OANDA:GBP_USD", 1], AUD: ["OANDA:AUD_USD", 1], NZD: ["OANDA:NZD_USD", 1], JPY: ["OANDA:USD_JPY", 0], CHF: ["OANDA:USD_CHF", 0],
    CAD: ["OANDA:USD_CAD", 0], HKD: ["OANDA:USD_HKD", 0], NOK: ["OANDA:USD_NOK", 0], SEK: ["OANDA:USD_SEK", 0] }, tickAt = 0;
  function legs() {
    var L = feedLegs(); if (!L) return null;
    var T = root.DESK_TICKS || {};
    if (fxOpen()) Object.keys(TK).forEach(function (c) { var o = T[TK[c][0]], f = L[c]; if (!o || !(o.p > 0) || Date.now() - o.at > 120000) return;
      var u = TK[c][1] ? o.p : 1 / o.p; if (f && Math.abs(u / f.u - 1) > 0.03) return;
      L[c] = { u: u, u0: f ? f.u0 : null, ts: o.at, src: "tick" }; });
    if (LIVE && fxOpen() && Date.now() - liveAt < 120000) Object.keys(LEG).forEach(function (c) {
      var r = LIVE[c]; if (!(r > 0)) return; var u = 1 / r, f = L[c];
      if (f && Math.abs(u / f.u - 1) > 0.03) return;   /* bad print */
      if (f && f.src === "tick") return;   /* a stream tick is newer */
      L[c] = { u: u, u0: f ? f.u0 : null, ts: liveAt, src: "live" }; });
    return L;
  }
  function poll() {
    if (polling || doc.hidden || root.DESK_LOCKED || !onDesk() || !fxOpen()) return;
    polling = true;
    fetch("https://api.coinbase.com/v2/exchange-rates?currency=USD", { cache: "no-store" }).then(function (r) { if (!r.ok) throw r.status; return r.json(); })
      .then(function (j) { var R = j && j.data && j.data.rates; if (!R) throw 0; var o = {}; Object.keys(LEG).forEach(function (c) { var v = +R[c]; if (v > 0) o[c] = v; });
        if (Object.keys(o).length >= 5) { LIVE = o; liveAt = Date.now(); liveFail = 0; } })
      .catch(function () { liveFail++; }).then(function () { polling = false; paint(); });
  }
  /* country flags beside each currency code (owner, Dec 15 2026); the app's own SVG flag set, same on every OS */
  var CC = { USD: "us", EUR: "eu", JPY: "jp", GBP: "gb", CHF: "ch", CAD: "ca", AUD: "au", NZD: "nz", HKD: "hk", NOK: "no", SEK: "se" };
  var NM = { USD: "US dollar", EUR: "Euro", JPY: "Japanese yen", GBP: "British pound", CHF: "Swiss franc", CAD: "Canadian dollar", AUD: "Australian dollar", NZD: "New Zealand dollar", HKD: "Hong Kong dollar", NOK: "Norwegian krone", SEK: "Swedish krona" };
  function fl(c) { try { var f = root.WORLD && WORLD.flag ? WORLD.flag(CC[c], 10) : ""; return f ? '<span class="fxx-f no-invert">' + f + "</span>" : ""; } catch (e) { return ""; } }
  function fmt(v) { return v >= 100 ? v.toFixed(3) : v >= 1 ? v.toFixed(5) : v.toPrecision(5); }   /* 5 decimals so every tick shows (owner, Dec 18 2026); yen-scale crosses 3 (pipette) */
  function cellState(L, r, c) {
    if (!L[r] || !L[c]) return null;
    var v = L[c].u / L[r].u, v0 = L[c].u0 && L[r].u0 ? L[c].u0 / L[r].u0 : null, p = v0 ? (v / v0 - 1) * 100 : null;
    return { v: v, p: p };
  }
  /* structure: one table (both blocks) so Zoom copies the whole matrix */
  function skeleton(rows) {
    var head = function () { return '<tr class="fxx-h"><th></th>' + COLS.map(function (c) { return '<th title="' + NM[c] + '">' + fl(c) + c + "</th>"; }).join("") + "</tr>"; };
    var tr = function (r) { return '<tr><th title="' + NM[r] + '">' + fl(r) + r + "</th>" + COLS.map(function (c) { return r === c ? '<td class="x"></td>' : '<td data-fx="' + r + c + '"></td>'; }).join("") + "</tr>"; };
    return '<div class="kr-hd"><b>FX cross rates</b><small class="fxx-st"></small><button type="button" class="fxx-z u-no" title="Open the table in the zoom viewer">⤢ Zoom</button></div>' +
      '<div class="fxx-t"><table>' + head() + rows[0].map(tr).join("") + (rows[1].length ? '<tr class="fxx-gap"><td colspan="6"></td></tr>' + head() + rows[1].map(tr).join("") : "") + "</table></div>" +
      '<p class="fxx-n"></p>';
  }
  function fill(L) {
    var any = false, live = false, tsL = [];
    [].forEach.call(SEC.querySelectorAll("td[data-fx]"), function (td) {
      var k = td.getAttribute("data-fx"), r = k.slice(0, 3), c = k.slice(3), s = cellState(L, r, c);
      if (!s) { if (td.textContent !== "—") { td.textContent = "—"; td.className = ""; td.removeAttribute("style"); } return; }
      any = true; var txt = fmt(s.v), cls = s.p == null || Math.abs(s.p) < 0.005 ? "n" : s.p > 0 ? "u" : "d", a = s.p == null ? 0 : (0.18 + 0.72 * Math.min(1, Math.abs(s.p) / 0.5)).toFixed(2);
      var old = td.textContent;
      if (old !== txt) { td.textContent = txt; if (old && old !== "—") { var up = parseFloat(txt) > parseFloat(old); td.classList.remove("fl-u", "fl-d"); void td.offsetWidth; td.classList.add(up ? "fl-u" : "fl-d"); } }
      var want = cls + (td.classList.contains("fl-u") ? " fl-u" : td.classList.contains("fl-d") ? " fl-d" : "");
      if (td.className !== want) td.className = want;
      if (td.style.getPropertyValue("--a") !== String(a)) td.style.setProperty("--a", a);
      td.title = "1 " + c + " = " + txt + " " + r + (s.p != null ? " · " + (s.p > 0 ? "+" : s.p < 0 ? "−" : "") + Math.abs(s.p).toFixed(2) + "% vs previous close" : "");
    });
    var tick = false; Object.keys(L).forEach(function (c) { if (L[c].src === "live") live = true; if (L[c].src === "tick") tick = true; if (L[c].ts) tsL.push(L[c].ts); });
    var tm = function (t, sec) { return new Date(t).toLocaleTimeString("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "2-digit", second: sec ? "2-digit" : undefined }); };
    var st = SEC.querySelector(".fxx-st"), lab;
    if (!fxOpen()) lab = '<i class="cl">CLOSED</i> last quotes' + (tsL.length ? " · " + tm(Math.max.apply(null, tsL)) + " ET" : "");
    else if (tick) lab = '<i class="lv">LIVE</i> ticks · ' + tm(Math.max.apply(null, tsL), true).replace(/\s?[AP]M$/, "");
    else if (live) lab = '<i class="lv">LIVE</i> ' + tm(liveAt, true) + " ET · every 30 s";
    else lab = '<i class="dl">DELAYED</i>' + (tsL.length ? " " + tm(Math.min.apply(null, tsL)) + "–" + tm(Math.max.apply(null, tsL)) + " ET" : "") + (liveFail ? " · live rates unavailable" : "");
    if (st.innerHTML !== lab) st.innerHTML = lab;
    var miss = Object.keys(LEG).filter(function (c) { return !L[c]; }), n = SEC.querySelector(".fxx-n");
    var note = "Cell = 1 column currency in row-currency units · green rose / red fell vs previous close" + (live ? " · live = USD reference rates; previous close from the World feed" : "") + (miss.length ? " · no quote: " + miss.join(", ") : "");
    if (n.textContent !== note) n.textContent = note;
    return any;
  }
  function onDesk() { var P = doc.getElementById("panel-desk"); return !!(P && P.classList.contains("active")); }
  /* home (owner, Dec 17 2026: "this FX needs to go up and be next to the events tab"): in the Feed rail right under Key events,
     on every page, whenever the Feed is open; with the Feed closed it falls back to the top of the Desk's right column */
  /* home (owner, Dec 17 2026: "FX has to be here, not under events — side by side"): top of the Desk's right column, lifted
     level with the header so it sits beside Key events at the top of the page (see lift() below) */
  function kevRail() { return null; }
  /* the Feed redraws its body; Key events re-inserts itself at once and calls this so the FX table follows in the same frame */
  root.FXX_PLACE = function () { var kr = kevRail(); if (SEC && kr && kr.nextSibling !== SEC) kr.parentNode.insertBefore(SEC, kr.nextSibling); };
  function paint() {
    var P = doc.getElementById("panel-desk"), side = P && P.querySelector(".dk-side"), kr = kevRail(); if (!side && !kr) return;
    if (!SEC) { SEC = doc.createElement("section"); SEC.id = "fxx-rail"; SEC.className = "kev-rail fxx-rail no-nf zm-no"; SEC.setAttribute("aria-label", "FX cross rates"); }
    var show = onDesk();
    if (show && !LIVE && Date.now() - tried > 30000) { tried = Date.now(); poll(); }   /* first live read as soon as it is on screen */
    var L = show ? legs() : null;
    if (!L || Object.keys(L).length < 4) { SEC.hidden = true; }
    else {
      var rows = [ROWS1.filter(function (r) { return L[r]; }), ROWS2.filter(function (r) { return L[r]; })], sig = rows[0].join() + "|" + rows[1].join() + (root.WORLD && WORLD.flag ? "|f" : "");
      if (sig !== BUILT) { SEC.innerHTML = skeleton(rows); BUILT = sig; }
      SEC.hidden = !fill(L);
    }
    if (side && side.firstChild !== SEC) side.insertBefore(SEC, side.firstChild);
    if (root.MutationObserver && !OBS) { OBS = new MutationObserver(function () { var sd = P.querySelector(".dk-side"); if (!kevRail() && sd && sd.firstChild !== SEC) paint(); }); OBS.observe(P, { childList: true }); }
  }
  /* lift: on a wide Desk the right column (FX on top) starts level with the header; the header and the WHY strip give up that
     width. Measured, not guessed: the column's natural top is its top minus the lift already applied; re-checked every second
     so a header that wraps taller, the Feed opening or a resize all re-align it */
  var LW = "", LM = "";
  function lift() {
    var body = doc.body, P = doc.getElementById("panel-desk"), side = P && P.classList.contains("active") && P.querySelector(".dk-v2 > .dk-side"), hd = doc.getElementById("app-hd");
    var off = function () { if (body.classList.contains("dk-lift")) { body.classList.remove("dk-lift"); body.style.removeProperty("--dkl-w"); } if (side && side.style.marginTop) side.style.marginTop = ""; LW = LM = ""; };
    if (!side || !hd || innerWidth < 1100) return off();
    var main = side.parentNode.getBoundingClientRect(), sr = side.getBoundingClientRect(), hr = hd.getBoundingClientRect();
    if (sr.left - main.left < 420 || (!body.classList.contains("dk-lift") && hr.right <= sr.left)) return off();   /* single column: nothing to lift */
    var w = Math.round(hr.right - sr.left + parseFloat(getComputedStyle(hd).marginRight || 0) + 12) + "px";
    if (w !== LW && !body.classList.contains("dk-lift")) { LW = w; body.style.setProperty("--dkl-w", w); body.classList.add("dk-lift"); return; }
    if (body.classList.contains("dk-lift") && Math.abs(hr.right - (sr.left - 12)) > 6 && scrollY <= 4) { LW = ""; body.classList.remove("dk-lift"); return; }   /* layout changed (Feed, zoom): re-measure */
    if (scrollY > 4) return;   /* measure at the top of the page only */
    var cur = parseFloat(side.style.marginTop) || 0, nat = sr.top - cur, m = Math.min(0, Math.round(hr.top - nat)) + "px";
    if (m !== LM) { LM = m; side.style.marginTop = m; }
  }
  setInterval(lift, 1000); var rzT = 0; root.addEventListener("resize", function () { clearTimeout(rzT); rzT = setTimeout(lift, 200); });   /* the width check inside lift() decides whether to re-measure */
  doc.addEventListener("click", function () { setTimeout(lift, 120); }, true);
  doc.addEventListener("click", function (e) {
    var z = e.target.closest && e.target.closest(".fxx-z"); if (!z) return;
    var t = SEC && SEC.querySelector(".fxx-t table"); if (t && root.DESK_ZOOM) DESK_ZOOM.open(t);
  });
  var css = doc.createElement("style");
  css.textContent = "#panel-desk .dk-side .fxx-rail{margin:0 0 8px}.fxx-rail .kr-hd b{white-space:nowrap}" +
    ".fxx-rail .kr-hd{align-items:center}.fxx-st{display:inline-flex;align-items:center;gap:5px}.fxx-st i{font-style:normal;font:700 9px 'IBM Plex Mono',monospace;letter-spacing:.05em;padding:1px 5px;border-radius:999px;border:1px solid}" +
    ".fxx-st i.lv{color:#34d27b;border-color:rgba(52,210,123,.5)}.fxx-st i.dl{color:#e8b93d;border-color:rgba(232,185,61,.45)}.fxx-st i.cl{color:#8494aa;border-color:rgba(132,148,170,.4)}" +
    ".fxx-z{margin-left:auto;appearance:none;border:1px solid rgba(130,170,230,.22);background:rgba(22,33,50,.7);color:#c9d4e3;border-radius:6px;padding:2px 7px;font:600 10.5px 'IBM Plex Sans',sans-serif;cursor:pointer}.fxx-z:hover{border-color:#2f7bff;color:#fff}" +
    ".fxx-t table{width:100%;border-collapse:separate;border-spacing:1px;table-layout:fixed;font:600 11px 'IBM Plex Mono',monospace;font-variant-numeric:tabular-nums}" +
    ".fxx-t th{font:700 10.5px 'IBM Plex Sans',sans-serif;color:#c9d4e3;padding:2px 3px;text-align:center}.fxx-t tr>th:first-child{text-align:left;width:50px;white-space:nowrap}.fxx-f{display:inline-block;vertical-align:-1px;margin-right:4px;line-height:0}.fxx-f svg{border-radius:1px;box-shadow:0 0 0 1px rgba(255,255,255,.12)}.fxx-h th .fxx-f{display:block;margin:0 auto 2px;width:max-content}" +
    ".fxx-t td{padding:3px 2px;text-align:center;color:#e8edf3;background:rgba(120,135,155,.16);border-radius:2px;white-space:nowrap;overflow:hidden;text-overflow:clip}" +
    ".fxx-t td.u{background:rgba(46,184,92,var(--a));color:#fff}.fxx-t td.d{background:rgba(214,58,58,var(--a));color:#fff}.fxx-t td.n{background:rgba(120,135,155,.28)}.fxx-t td.x,.fxx-t tr.fxx-gap td{background:transparent}.fxx-t tr.fxx-gap td{height:4px;padding:0}" +
    ".fxx-t td.fl-u{animation:fxxU 1s ease-out}.fxx-t td.fl-d{animation:fxxD 1s ease-out}@keyframes fxxU{0%{background:#22c55e;color:#fff;box-shadow:inset 0 0 0 1px #9dffc4}}@keyframes fxxD{0%{background:#ef4444;color:#fff;box-shadow:inset 0 0 0 1px #ffb0b0}}" +
    ".fxx-n{margin:5px 0 0;font-size:10.5px;color:#8494aa;line-height:1.35}" +
    "@media (prefers-reduced-motion:reduce){.fxx-t td.fl-u,.fxx-t td.fl-d{animation:none}}";
  doc.head.appendChild(css);
  setInterval(paint, 5000);
  var tq = 0; root.addEventListener("desk:tick", function (e) { if (!/^OANDA:(USD_|EUR_USD|GBP_USD|AUD_USD|NZD_USD)/.test(e.detail.s) || tq) return;
    tq = requestAnimationFrame(function () { tq = 0; if (SEC && SEC.isConnected) { var L = legs(); if (L) fill(L); } }); });
  setInterval(poll, 30000);
  doc.addEventListener("click", function () { setTimeout(paint, 150); }, true);
  doc.addEventListener("visibilitychange", function () { if (!doc.hidden) { poll(); paint(); } });
  root.addEventListener("desk:unlock", function () { setTimeout(function () { poll(); paint(); }, 800); });
  function boot() { setTimeout(function () { paint(); poll(); }, 300); }
  if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", boot); else boot();
  root.FXCROSS = { paint: paint, poll: poll, state: function () { return { live: !!LIVE, liveAt: liveAt, fails: liveFail }; } };
})(window);

/* levels-ui.js — price cone with EMAs and option walls (owner, Dec 6 2026: "EMA 9, 50, 100, 200 on Indian and US markets and
   stocks; for indices the call wall and put wall clearly marked — e.g. highest-OI call 1000 strike at a $3 premium: mark 1003
   on the cone, where the money starts to bleed; same for all commodities; focus on OI value = premium paid").
   Drawn inside each Ranges & volatility card (range-ui.js) for the instrument shown:
     - the next-session / week / month 68 % and 95 % close ranges from the range engine, fanning out from the last close;
     - EMA 9 / 50 / 100 / 200 of the daily close (range engine);
     - call wall = most call open interest at or above spot, put wall = most put OI at or below spot, each with its
       premium and breakeven (call: strike + premium — call writers lose above it; put: strike − premium — put writers lose
       below it), and the strikes holding the most premium paid (OI × premium × multiplier).
   Option data: US — Yahoo chains of the Cboe index options (ixchain branch, premium = bid/ask midpoint, else last; Dow via
   DIA × 100); India — NSE / BSE end-of-day bhavcopy (india_eod branch, premium = closing price, OI in contracts × lot);
   grains — the IBKR chain in data.json (OI and midpoint IV; premium = Black-76 at that IV — modelled, and labelled so; the
   cone is drawn around that option's own futures contract). Metals and the rest: EMAs only (no options data here). */
(function (root) {
  "use strict";
  var doc = root.document, REPO = "anirudhpdoshi/AGRITrade", IX = null, IN = null, busy = {}, CB = [];
  var SRC = { SPX: ["ix", "SPX"], NDX: ["ix", "NDX"], DJI: ["ix", "DJX"], NIFTY: ["in", "NIFTY"], BANKNIFTY: ["in", "BANKNIFTY"], SENSEX: ["in", "SENSEX"], CORN: ["gr", "corn"], WHEAT: ["gr", "wheat"], SOYBEANS: ["gr", "soybeans"] };
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function f(v, d) { return v == null || v !== v ? "—" : (+v).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d }); }
  function big(v, cur) { if (v == null) return "—"; var a = Math.abs(v), s = a >= 1e9 ? f(a / 1e9, 2) + "B" : a >= 1e6 ? f(a / 1e6, 1) + "M" : a >= 1e3 ? f(a / 1e3, 0) + "K" : f(a, 0); return cur + s; }
  function get(kind) {
    if (busy[kind]) return; busy[kind] = 1;
    var u = kind === "ix" ? "https://raw.githubusercontent.com/" + REPO + "/ixchain/ixchain.json" : "https://raw.githubusercontent.com/" + REPO + "/indiaeod/india_eod.json";
    fetch(u + "?t=" + Math.floor(Date.now() / 9e5), { cache: "no-store" }).then(function (r) { return r.json(); }).then(function (j) { if (kind === "ix") IX = j; else IN = j; CB.forEach(function (fn) { try { fn(); } catch (e) {} }); }).catch(function () { busy[kind] = 0; });
  }
  function todayET() { return new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" }); }
  function dte(d) { return Math.round((Date.parse(d + "T12:00:00Z") - Date.parse(todayET() + "T12:00:00Z")) / 864e5); }
  /* ---------- option levels ---------- */
  function prem(x) { if (!x) return null; var b = x[1], a = x[2]; if (b > 0 && a > 0) return (a + b) / 2; return x[0] > 0 ? x[0] : null; }
  function fromChain(I, cur, valMult) {   /* I: an index block (rows [K, call[last,bid,ask,chg,vol,oi,iv,ts], put[...]]) */
    var E = (I.expiries || []).map(function (e) { return { e: e.e, kind: e.kind, d: dte(e.e), rows: e.rows }; }).filter(function (e) { return e.d >= 1; });
    var ex = E.filter(function (e) { return e.kind === "monthly" && e.d >= 2; })[0] || E[0]; if (!ex) return null;
    var S = I.spot, sc = I.scale || 1, cw = null, pw = null, cv = null, pv = null, tc = 0, tp = 0;
    ex.rows.forEach(function (r) { var K = r[0], c = r[1], p = r[2];
      var cp = prem(c), pp = prem(p), co = c ? c[5] || 0 : 0, po = p ? p[5] || 0 : 0;
      if (cp != null && co) { var vc = co * cp * valMult; tc += vc; if (K >= S && (!cw || co > cw.oi)) cw = { k: K, oi: co, pr: cp * sc, v: vc }; if (K >= S && (!cv || vc > cv.v)) cv = { k: K, oi: co, pr: cp * sc, v: vc }; }
      if (pp != null && po) { var vp = po * pp * valMult; tp += vp; if (K <= S && (!pw || po > pw.oi)) pw = { k: K, oi: po, pr: pp * sc, v: vp }; if (K <= S && (!pv || vp > pv.v)) pv = { k: K, oi: po, pr: pp * sc, v: vp }; } });
    return { exp: ex.e, kind: ex.kind, d: ex.d, spot: S, cw: cw, pw: pw, cv: cv, pv: pv, tc: tc, tp: tp, cur: cur };
  }
  function N(x) { var t = 1 / (1 + 0.2316419 * Math.abs(x)), d = 0.3989423 * Math.exp(-x * x / 2), p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return x > 0 ? 1 - p : p; }
  function b76(F, K, T, s, call) { if (!(F > 0 && K > 0 && T > 0 && s > 0)) return null; var v = s * Math.sqrt(T), d1 = (Math.log(F / K) + v * v / 2) / v, d2 = d1 - v, df = Math.exp(-0.04 * T);
    return call ? df * (F * N(d1) - K * N(d2)) : df * (K * N(-d2) - F * N(-d1)); }
  function fromGrain(g) {
    var n = root.DATA && DATA.grains && DATA.grains[g] && DATA.grains[g].near; if (!n || !n.rows || !n.underlying) return null;
    var F = n.underlying, T = (Date.parse(n.expires + "T19:00:00Z") - Date.now()) / (365.25 * 864e5); if (!(T > 0)) return null;
    var cw = null, pw = null, cv = null, pv = null, tc = 0, tp = 0;
    n.rows.forEach(function (r) { var K = r[0], co = r[1] || 0, po = r[2] || 0;
      var cp = r[3] != null ? b76(F, K, T, r[3] / 100, true) : null, pp = r[4] != null ? b76(F, K, T, r[4] / 100, false) : null;
      if (cp != null && co) { var vc = co * cp * 5000; tc += vc; if (K >= F && (!cw || co > cw.oi)) cw = { k: K * 100, oi: co, pr: cp * 100, v: vc }; if (K >= F && (!cv || vc > cv.v)) cv = { k: K * 100, oi: co, pr: cp * 100, v: vc }; }
      if (pp != null && po) { var vp = po * pp * 5000; tp += vp; if (K <= F && (!pw || po > pw.oi)) pw = { k: K * 100, oi: po, pr: pp * 100, v: vp }; if (K <= F && (!pv || vp > pv.v)) pv = { k: K * 100, oi: po, pr: pp * 100, v: vp }; } });
    return { exp: n.expires, kind: n.chain || "monthly", d: dte(n.expires), spot: F * 100, cw: cw, pw: pw, cv: cv, pv: pv, tc: tc, tp: tp, cur: "$", contract: n.contract, oi_label: n.oi_label, modelled: true };
  }
  function levels(key) {
    var s = SRC[key]; if (!s) return null;
    if (s[0] === "ix") { if (!IX) { get("ix"); return "loading"; } var I = IX.indices && IX.indices[s[1]]; return I ? Object.assign(fromChain(I, "$", 100) || {}, { src: "Yahoo · Cboe index options, delayed · " + new Date(IX.updated_at).toLocaleString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) + " ET" + (s[1] === "DJX" ? " · Dow via DIA options × 100" : "") }) : null; }
    if (s[0] === "in") { if (!IN) { get("in"); return "loading"; } var J = IN.chains && IN.chains[s[1]]; return J ? Object.assign(fromChain(J, "₹", J.lot || 1) || {}, { src: (J.exchange || "NSE") + " end-of-day bhavcopy · closing premiums · OI in contracts × lot " + (J.lot || "") }) : null; }
    var g = fromGrain(s[1]); return g ? Object.assign(g, { src: "IBKR chain " + (g.contract || "") + " · " + (g.oi_label || "") + " · premium modelled (Black-76 at IB midpoint IV)" }) : null;
  }
  /* ---------- price cone ---------- */
  function cone(e, L, dp) {
    var R = e.ranges || {}; if (!R.d || !R.w || !R.m) return "";
    var last = e.last, adj = 1, unit = e.unit;
    if (L && L.modelled && L.spot) { adj = L.spot / last; last = L.spot; }   /* grains: the options' own contract */
    var pts = [["Now", 0, [last, last], [last, last]]].concat([["Next session", 1, "d"], ["1 week", 5, "w"], ["1 month", 21, "m"]].map(function (x) { var b = R[x[2]].bands; return [x[0], x[1], [b["68"][0] * adj, b["68"][1] * adj], [b["95"][0] * adj, b["95"][1] * adj]]; }));
    var lv = [];
    var EM = e.ema || {}, EC = { "9": "#5cc8ff", "50": "#a78bfa", "100": "#f5a524", "200": "#f472b6" };
    if (!(L && L.modelled)) ["9", "50", "100", "200"].forEach(function (k) { if (EM[k] != null) lv.push({ p: EM[k], lab: "EMA " + k, c: EC[k], dash: "5 4", w: 1.3 }); });
    if (L && L.cw) { lv.push({ p: L.cw.k, lab: "Call wall " + f(L.cw.k, 0) + " · " + big(L.cw.v, L.cur), c: "#2ee59d", w: 2 }); lv.push({ p: L.cw.k + L.cw.pr, lab: "Call BE " + f(L.cw.k + L.cw.pr, dp) + " — writers bleed above", c: "#2ee59d", dash: "2 3", w: 1.4 }); }
    if (L && L.pw) { lv.push({ p: L.pw.k, lab: "Put wall " + f(L.pw.k, 0) + " · " + big(L.pw.v, L.cur), c: "#ff4d6d", w: 2 }); lv.push({ p: L.pw.k - L.pw.pr, lab: "Put BE " + f(L.pw.k - L.pw.pr, dp) + " — writers bleed below", c: "#ff4d6d", dash: "2 3", w: 1.4 }); }
    if (L && L.cv && (!L.cw || L.cv.k !== L.cw.k)) lv.push({ p: L.cv.k, lab: "Most call premium " + f(L.cv.k, 0) + " · " + big(L.cv.v, L.cur), c: "#7ff0c0", dash: "8 3 2 3", w: 1.2 });
    if (L && L.pv && (!L.pw || L.pv.k !== L.pw.k)) lv.push({ p: L.pv.k, lab: "Most put premium " + f(L.pv.k, 0) + " · " + big(L.pv.v, L.cur), c: "#ff9aac", dash: "8 3 2 3", w: 1.2 });
    var lo = pts[3][3][0], hi = pts[3][3][1], span = hi - lo, ymin = lo - span * 0.06, ymax = hi + span * 0.06;
    lv.forEach(function (l) { if (l.p > ymin - span * 0.25 && l.p < ymin) ymin = l.p - span * 0.03; if (l.p < ymax + span * 0.25 && l.p > ymax) ymax = l.p + span * 0.03; });
    var W = 760, H = 330, X0 = 62, X1 = 470, T = 14, B = H - 30, xs = function (d) { return X0 + (X1 - X0) * Math.sqrt(d / 21); }, ys = function (v) { return T + (ymax - Math.min(ymax, Math.max(ymin, v))) / (ymax - ymin) * (B - T); };
    var poly = function (i) { var up = pts.map(function (p) { return xs(p[1]).toFixed(1) + "," + ys(p[i][1]).toFixed(1); }), dn = pts.slice().reverse().map(function (p) { return xs(p[1]).toFixed(1) + "," + ys(p[i][0]).toFixed(1); }); return up.concat(dn).join(" "); };
    var g = "", ticks = 5; for (var i = 0; i <= ticks; i++) { var v = ymin + (ymax - ymin) * i / ticks, y = ys(v); g += '<line class="lv-g" x1="' + X0 + '" x2="' + X1 + '" y1="' + y.toFixed(1) + '" y2="' + y.toFixed(1) + '"/><text class="lv-ax" x="' + (X0 - 6) + '" y="' + (y + 3.5).toFixed(1) + '" text-anchor="end">' + f(v, dp > 2 ? 2 : dp) + "</text>"; }
    pts.forEach(function (p) { g += '<line class="lv-g" x1="' + xs(p[1]).toFixed(1) + '" x2="' + xs(p[1]).toFixed(1) + '" y1="' + T + '" y2="' + B + '"/><text class="lv-ax" x="' + xs(p[1]).toFixed(1) + '" y="' + (B + 16) + '" text-anchor="middle">' + p[0] + "</text>"; });
    g += '<polygon class="lv-f95" points="' + poly(3) + '"/><polygon class="lv-f68" points="' + poly(2) + '"/>';
    pts.slice(1).forEach(function (p) { [p[2][0], p[2][1]].forEach(function (v) { g += '<text class="lv-bv" x="' + (xs(p[1]) + 3).toFixed(1) + '" y="' + (ys(v) + (v > last ? -3 : 10)).toFixed(1) + '">' + f(v, dp) + "</text>"; }); });
    /* level lines + right-side labels without overlap */
    var lab = lv.map(function (l) { return { l: l, y: ys(l.p), off: l.p > ymax || l.p < ymin }; }).sort(function (a, b) { return a.y - b.y; });
    for (var k = 1; k < lab.length; k++) if (lab[k].y - lab[k - 1].y < 13) lab[k].y = lab[k - 1].y + 13;
    var over = lab.length ? lab[lab.length - 1].y - (B + 4) : 0; if (over > 0) lab.forEach(function (o) { o.y -= over; });
    lab.forEach(function (o) { var l = o.l, y = ys(l.p);
      if (!o.off) g += '<line x1="' + X0 + '" x2="' + X1 + '" y1="' + y.toFixed(1) + '" y2="' + y.toFixed(1) + '" stroke="' + l.c + '" stroke-width="' + l.w + '"' + (l.dash ? ' stroke-dasharray="' + l.dash + '"' : "") + ' opacity=".9"/>';
      g += '<path d="M' + X1 + " " + y.toFixed(1) + " L" + (X1 + 14) + " " + o.y.toFixed(1) + " L" + (X1 + 20) + " " + o.y.toFixed(1) + '" stroke="' + l.c + '" fill="none" opacity=".6"/><text class="lv-lb" x="' + (X1 + 24) + '" y="' + (o.y + 3.5).toFixed(1) + '" fill="' + l.c + '">' + esc(l.lab) + (l.lab.indexOf("EMA") === 0 ? " " + f(l.p, dp) : "") + (o.off ? (l.p > ymax ? " ↑ off scale" : " ↓ off scale") : "") + "</text>"; });
    g += '<circle cx="' + xs(0) + '" cy="' + ys(last).toFixed(1) + '" r="4.5" class="lv-now"/><text class="lv-nowt" x="' + (xs(0) + 8) + '" y="' + (ys(last) - 7).toFixed(1) + '">' + f(last, dp) + "</text>";
    return '<svg class="lv-svg rl-off" viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="Price cone with EMAs and option walls">' + g + "</svg>";
  }
  function emaRow(e, dp) {
    var EM = e.ema || {}, ks = ["9", "50", "100", "200"].filter(function (k) { return EM[k] != null; }); if (!ks.length) return "";
    return '<div class="lv-ema">' + ks.map(function (k) { var d = (e.last / EM[k] - 1) * 100; return '<span><i>EMA ' + k + "</i><b>" + f(EM[k], dp) + '</b><em class="' + (d >= 0 ? "up" : "dn") + '">' + (d >= 0 ? "+" : "−") + f(Math.abs(d), 2) + "%</em></span>"; }).join("") + '<small>price vs each EMA of the daily close' + (e.ema && e.ema["200"] != null && e.ema["50"] != null ? " · 50 " + (e.ema["50"] > e.ema["200"] ? "above" : "below") + " 200" : "") + "</small></div>";
  }
  function table(L, dp) {
    if (!L || !L.cw && !L.pw) return "";
    var row = function (lab, x, call, cls) { if (!x) return ""; var be = call ? x.k + x.pr : x.k - x.pr;
      return '<tr class="' + cls + '"><th>' + lab + "</th><td>" + f(x.k, dp > 2 ? 2 : 0) + "</td><td>" + x.oi.toLocaleString("en-US") + "</td><td>" + f(x.pr, dp > 2 ? 2 : 2) + "</td><td><b>" + f(be, dp > 2 ? 2 : 2) + "</b></td><td>" + big(x.v, L.cur) + "</td></tr>"; };
    var exp = new Date(L.exp + "T12:00:00Z").toLocaleDateString("en-US", { timeZone: "UTC", month: "short", day: "numeric", year: "numeric" });
    return '<table class="lv-t"><thead><tr><th>' + exp + " · " + esc(L.kind) + " · " + L.d + 'd</th><th>Strike</th><th>OI</th><th>Premium</th><th>Breakeven</th><th>Premium value</th></tr></thead><tbody>' +
      row("Call wall <small>most call OI ≥ spot</small>", L.cw, true, "c") + row("Put wall <small>most put OI ≤ spot</small>", L.pw, false, "p") +
      row("Most call premium paid <small>out of the money, ≥ spot</small>", L.cv, true, "c v") + row("Most put premium paid <small>out of the money, ≤ spot</small>", L.pv, false, "p v") + "</tbody></table>" +
      '<p class="rg-note">Premium value = open interest × premium × contract size: the money paid for options still open at that strike. Breakeven: call strike + premium (call writers start losing above it), put strike − premium (put writers start losing below it). Total premium open, this expiry: calls ' + big(L.tc, L.cur) + ", puts " + big(L.tp, L.cur) + (L.tc && L.tp ? " (put / call " + f(L.tp / L.tc, 2) + ")" : "") + ". " + esc(L.src) + ".</p>";
  }
  function block(key, e, dp) {
    var L = levels(key), ld = L === "loading"; if (ld) L = null;
    var note = SRC[key] ? (ld ? "Loading the option chain…" : !L ? "Option chain not available for this market right now." : "") : "No options data for this market here — EMAs and ranges only.";
    return '<div class="rg-h4">Price cone — 68 % / 95 % close ranges' + (L && L.modelled ? " around " + esc(L.contract || "the options' futures") : "") + ' <span>EMAs · option walls with breakevens' + (L && L.modelled ? " · EMAs omitted: they belong to the front-month series, a different contract" : "") + "</span></div>" +
      (L && L.modelled ? "" : emaRow(e, dp)) + cone(e, L, dp) + (note ? '<p class="rg-na">' + note + "</p>" : "") + table(L, dp);
  }
  var css = doc.createElement("style"); css.id = "lv-css";
  css.textContent = ".lv-svg{width:100%;height:auto;display:block;margin:4px 0}.lv-g{stroke:var(--line);stroke-width:1}.lv-ax{fill:var(--faint);font-size:11px}.lv-f95{fill:rgba(92,200,255,.10);stroke:rgba(92,200,255,.35);stroke-width:1}.lv-f68{fill:rgba(92,200,255,.20);stroke:rgba(92,200,255,.55);stroke-width:1}" +
    ".lv-bv{fill:#9fd0ff;font-size:10.5px}.lv-lb{font-size:11.5px;font-weight:600}.lv-now{fill:#e9b949;stroke:#fff;stroke-width:1.2}.lv-nowt{fill:#f6d27a;font-size:12px;font-weight:700}" +
    ".lv-ema{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:4px 0 2px}.lv-ema span{display:inline-flex;gap:6px;align-items:baseline;border:1px solid var(--line2);border-radius:8px;padding:4px 9px;font-size:12.5px}.lv-ema i{font-style:normal;color:var(--faint);font-weight:600}.lv-ema b{color:var(--ink)}.lv-ema em{font-style:normal;font-weight:600}.lv-ema small{color:var(--faint);font-size:11.5px}" +
    ".lv-t{width:100%;border-collapse:collapse;font-size:12.5px;margin-top:6px}.lv-t th,.lv-t td{padding:6px 8px;border-bottom:1px solid var(--line);text-align:right;white-space:nowrap}.lv-t th:first-child{text-align:left}.lv-t tbody th small{display:block;color:var(--faint);font-weight:400;font-size:11px}" +
    ".lv-t tr.c th:first-child{color:#2ee59d}.lv-t tr.p th:first-child{color:#ff4d6d}.lv-t tr.v th:first-child{opacity:.85}";
  doc.head.appendChild(css);
  root.LEVELS = { block: block, levels: levels, onload: function (fn) { CB.push(fn); }, emaRow: emaRow };
})(window);

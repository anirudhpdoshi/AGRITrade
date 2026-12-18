/* sdrange.js — STD cone dashboard (owner, Dec 18 2026): an interactive standard-deviation volatility chart inside every
   volatility-cone card for commodities, indexes, energy and USD/CAD (Ranges & volatility cone cards, Oil › Volatility &
   ranges, the USD/CAD expected-move card, the US index cone). Mount: <div class="sdr-m" data-sdr-k="corn"> (or "r:CORN").
   Math, exactly as specified:
     1. close-to-close returns (C_t − C_t−1) / C_t−1 over the last 20 sessions, ending at the current price
     2. sample standard deviation (N − 1) = 1-day σ; annualised = σ × √252
     3. period σ = 1-day σ × √T — Daily (T = 1), Weekly (T = 5), Monthly (T = 21); options expiry T = exact trading days
     4. 1σ and 2σ dollar ranges = price × (1 ± kσ_T)
   Chart: the 20-day closing-price line, ±1σ / ±2σ cones from the latest price over the tab's horizon (σ√t, so the cone
   flares), dashed target lines into colour-coded right-edge price tags (+2σ, +1σ, current, −1σ, −2σ), EMA 9/20/50/100/200
   toggles, and the CFTC managed-money (or CAD futures) net on a second axis where the desk has a CFTC series.
   The price box and σ slider change the inputs live (e.g. to enter the close after the market shuts); Reset restores data.
   Data: stdcone.json (60 dated closes of the quoted contract + EMAs, daily), world.json (live price), data.json / cftc_more.json
   (CFTC). Nothing is estimated: missing data hides that part and says so. */
(function (root) {
  "use strict";
  var doc = root.document, N = 20, SC = null, SCL = null, CX = null, CXL = null, ST = {}, OV = {}, SG = {}, MODEL = {};
  try { ST = JSON.parse(localStorage.getItem("desk.sdr2") || "{}") || {}; } catch (e) { ST = {}; }
  if (!ST.exp) ST.exp = {}; if (!ST.tab) ST.tab = "1"; if (!ST.ema) ST.ema = { "20": 1, "50": 1 }; if (ST.cftc == null) ST.cftc = 0;
  try { var old = JSON.parse(localStorage.getItem("desk.sdr") || "{}"); Object.keys(old).forEach(function (k) { if (!ST.exp[k]) ST.exp[k] = old[k]; }); } catch (e) {}
  function save() { try { localStorage.setItem("desk.sdr2", JSON.stringify(ST)); } catch (e) {} }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function nf(v, d) { return v == null || !isFinite(v) ? "—" : (+v).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d }); }
  function pc(v, d) { return v == null || !isFinite(v) ? "—" : (v * 100).toFixed(d == null ? 2 : d) + "%"; }
  function dpOf(p) { return p >= 10 ? 2 : p >= 1 ? 4 : 5; }
  function knum(v) { var a = Math.abs(v); return (v < 0 ? "−" : v > 0 ? "+" : "") + (a >= 1e6 ? (a / 1e6).toFixed(2) + "M" : a >= 1e3 ? (a / 1e3).toFixed(1) + "K" : String(Math.round(a))); }
  var DF = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "short", day: "numeric" });
  function md(d) { return DF.format(new Date(d + "T12:00:00Z")); }
  function shift(d, n) { var x = new Date(d + "T12:00:00Z"); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); }
  function wd(d) { return new Date(d + "T12:00:00Z").getUTCDay(); }

  /* instrument → exchange calendar, options-expiry rule, CFTC source */
  var IN = {
    spx: { cal: "us", exp: "us3f" }, ndx: { cal: "us", exp: "us3f" }, dji: { cal: "us", exp: "us3f" }, rut: { cal: "us", exp: "us3f" },
    nifty: { cal: "nse", exp: "nseTue" }, banknifty: { cal: "nse", exp: "nseTue", name: "BANK NIFTY" }, sensex: { cal: "nse", exp: "bseThu", name: "SENSEX" },
    gold: { cal: "fut", cx: "m:gold" }, silver: { cal: "fut", cx: "m:silver" }, platinum: { cal: "fut", cx: "m:platinum" }, palladium: { cal: "fut", cx: "m:palladium" }, copper: { cal: "fut", cx: "m:copper" },
    corn: { cal: "grain", exp: "g:corn", cx: "g:corn" }, wheat: { cal: "grain", exp: "g:wheat", cx: "g:wheat" }, soy: { cal: "grain", exp: "g:soybeans", cx: "g:soybeans" },
    kcwheat: { cal: "grain", name: "KC HRW wheat" }, soyoil: { cal: "grain" }, soymeal: { cal: "grain" },
    wti: { cal: "fut", cx: "m:wti" }, brent: { cal: "fut" }, natgas: { cal: "fut" }, rbob: { cal: "fut" }, heatoil: { cal: "fut" },
    usdcad: { cal: "fx", cx: "fx:cad", dp: 5 }
  };
  var RK = { SPX: "spx", NDX: "ndx", DJI: "dji", RUT: "rut", NIFTY: "nifty", BANKNIFTY: "banknifty", SENSEX: "sensex", GOLD: "gold", SILVER: "silver", PLATINUM: "platinum", PALLADIUM: "palladium",
    CORN: "corn", WHEAT: "wheat", KCWHEAT: "kcwheat", SOYBEANS: "soy", SOYOIL: "soyoil", SOYMEAL: "soymeal" };
  function idOf(key) { return key.indexOf("r:") === 0 ? RK[key.slice(2)] || null : key; }
  var EMA_C = { "9": "#f5c542", "20": "#4fc3f7", "50": "#b388ff", "100": "#ff8a65", "200": "#e0e0e0" }, EMAS = ["9", "20", "50", "100", "200"];
  var C2 = "#f26b21", C1 = "#1fc1c1", CN = "#9fd0ff", CXC = "#d46cff";

  /* exchange calendars (market-hours.js holiday table) */
  function trading(d, cal) {
    var w = wd(d); if (w === 0 || w === 6) return false;
    if (cal === "nse") return !(root.MKT && MKT.NSEH && MKT.NSEH[d]);
    var h = root.MKT && MKT.H && MKT.H[d], r = h && h[cal]; return !(r === "X" || r === "N");
  }
  function tdays(from, to, cal) { var n = 0, d = from; if (to <= from) return 0; while (d < to) { d = shift(d, 1); if (trading(d, cal)) n++; } return n; }
  function nextTD(d, n, cal) { var out = []; while (out.length < n) { d = shift(d, 1); if (trading(d, cal)) out.push(d); } return out; }
  function prevTrading(d, cal) { while (!trading(d, cal)) d = shift(d, -1); return d; }
  function nthWd(y, m, w, n) { var d = new Date(Date.UTC(y, m, 1, 12)); while (d.getUTCDay() !== w) d.setUTCDate(d.getUTCDate() + 1); d.setUTCDate(d.getUTCDate() + 7 * (n - 1)); return d.toISOString().slice(0, 10); }
  function lastWd(y, m, w) { var d = new Date(Date.UTC(y, m + 1, 0, 12)); while (d.getUTCDay() !== w) d.setUTCDate(d.getUTCDate() - 1); return d.toISOString().slice(0, 10); }
  function defExpiry(rule, base, cal) {
    if (!rule) return null;
    if (rule.indexOf("g:") === 0) { var G = root.DATA && DATA.grains && DATA.grains[rule.slice(2)], nr = G && G.near; if (!nr || !nr.expires || nr.expires <= base) return null;
      return { d: nr.expires, lab: (nr.chain || nr.contract || "near") + " options", src: "the desk's option chain" }; }
    var y = +base.slice(0, 4), m = +base.slice(5, 7) - 1;
    for (var i = 0; i < 3; i++) {
      var yy = y + Math.floor((m + i) / 12), mm = (m + i) % 12, d = rule === "us3f" ? nthWd(yy, mm, 5, 3) : rule === "nseTue" ? lastWd(yy, mm, 2) : lastWd(yy, mm, 4);
      d = prevTrading(d, cal);
      if (d > base) return { d: d, lab: rule === "us3f" ? "monthly index options" : rule === "nseTue" ? "NSE monthly options" : "BSE monthly options",
        src: rule === "us3f" ? "third Friday (the trading day before, if a holiday)" : rule === "nseTue" ? "last Tuesday of the month (the trading day before, if a holiday)" : "last Thursday of the month (the trading day before, if a holiday)" };
    }
    return null;
  }

  /* ---------- data ---------- */
  function load() {
    if (!SC && !SCL) SCL = fetch("stdcone.json?t=" + Math.floor(Date.now() / 6e5), { cache: "no-store" }).then(function (r) { return r.json(); }).then(function (j) { SC = j; reset(); }).catch(function () { SC = { inst: {} }; reset(); });
    if (!CX && !CXL) CXL = fetch("cftc_more.json?t=" + Math.floor(Date.now() / 36e5), { cache: "no-store" }).then(function (r) { return r.json(); }).then(function (j) { CX = j; reset(); }).catch(function () { CX = { markets: {} }; });
  }
  function reset() { [].forEach.call(doc.querySelectorAll(".sdr-m"), function (m) { m._h = null; }); paint(); }
  function wInst(id) { var W = root.WORLD && WORLD._data ? WORLD._data() : null; return W && (W.instruments || []).filter(function (x) { return x.id === id; })[0] || null; }
  function emaNext(prev, n, c) { return prev == null ? null : prev + 2 / (+n + 1) * (c - prev); }
  /* dated closes + EMAs ending at the current price (or the price typed into the box) */
  function series(key) {
    var id = idOf(key); if (!id) return null;
    var S = SC && SC.inst && SC.inst[id], w = wInst(id), W = root.WORLD && WORLD._data ? WORLD._data() : null, pts, ema = {}, src, contract = null, cont = false;
    if (S && S.closes && S.closes.length > N) {
      pts = S.closes.map(function (x) { return [x[0], +x[1]]; }); EMAS.forEach(function (n) { ema[n] = (S.ema && S.ema[n] || []).slice(); });
      contract = S.contract; cont = !!S.continuous; src = "Yahoo Finance daily closes of " + (contract || S.sym);
    } else {
      var cc = W && W.contract_closes && W.contract_closes[id];
      if (cc && cc.closes && cc.closes.length > N) { pts = cc.closes.map(function (x) { return [x[0], +x[1]]; }); contract = cc.contract; src = "Yahoo Finance daily closes of " + cc.contract; }
      else if (w && w.spark && w.spark_d && w.spark.length === w.spark_d.length) { pts = w.spark_d.map(function (d, i) { return [d, +w.spark[i]]; }); cont = /=F$/.test(w.sym || ""); src = "world.json daily closes"; }
      else return S || w ? { short: true } : null;
      EMAS.forEach(function (n) { ema[n] = pts.map(function () { return null; }); });
    }
    var lastD = pts[pts.length - 1][0], live = null;
    if (w && w.last > 0 && w.session_date && Math.abs(w.last / pts[pts.length - 1][1] - 1) < 0.08) live = { d: w.session_date, p: +w.last, ts: w.ts };
    if (OV[key] > 0) live = { d: live ? live.d : lastD, p: OV[key], typed: true };
    if (live) {
      if (live.d > lastD) { pts.push([live.d, live.p]); EMAS.forEach(function (n) { var a = ema[n]; a.push(emaNext(a[a.length - 1], n, live.p)); }); }
      else if (live.d === lastD) { pts[pts.length - 1] = [lastD, live.p]; EMAS.forEach(function (n) { var a = ema[n]; if (a.length > 1) a[a.length - 1] = emaNext(a[a.length - 2], n, live.p); }); }
    }
    var meta = IN[id] || {};
    return { id: id, pts: pts, ema: ema, contract: contract, cont: cont, src: src, live: live, unit: w && w.ccy, name: meta.name || (w && w.name) || id.toUpperCase(), meta: meta };
  }
  /* CFTC weekly net: managed money (grains, metals, WTI) or the CAD futures series (USD/CAD) */
  function cftc(id) {
    var c = (IN[id] || {}).cx; if (!c) return null;
    var s = null, lab = "";
    if (c.indexOf("g:") === 0) { var G = root.DATA && DATA.grains && DATA.grains[c.slice(2)]; s = G && G.cftc; lab = "CFTC managed-money net"; }
    else if (c.indexOf("m:") === 0) { var m = CX && CX.markets && CX.markets[c.slice(2)]; s = m && m.series; lab = "CFTC " + (m && m.trader ? m.trader.toLowerCase() : "managed money") + " net"; }
    else if (c === "fx:cad") { var P = root.DATA && DATA.fx && DATA.fx.pos; s = P && P.series; lab = "CFTC CAD futures net (CAD-long +)"; }
    if (!s || !s.length) return null;
    return { pts: s.filter(function (x) { return x && x.date && isFinite(x.net); }).map(function (x) { return [x.date, +x.net]; }), lab: lab };
  }

  function stats(pts) {
    var p = pts.slice(-(N + 1)); if (p.length < N + 1) return null;
    var r = []; for (var i = 1; i < p.length; i++) r.push({ d: p[i][0], v: (p[i][1] - p[i - 1][1]) / p[i - 1][1] });
    var mu = r.reduce(function (a, b) { return a + b.v; }, 0) / r.length;
    var sd = Math.sqrt(r.reduce(function (a, b) { return a + (b.v - mu) * (b.v - mu); }, 0) / (r.length - 1));
    return { r: r, sd: sd, base: p[p.length - 1][0], from: p[0][0], px: p[p.length - 1][1], win: p };
  }

  /* ---------- chart ---------- */
  function niceTicks(lo, hi, n) {
    var span = hi - lo, step = Math.pow(10, Math.floor(Math.log10(span / n))), err = span / n / step;
    step *= err >= 7.5 ? 10 : err >= 3.5 ? 5 : err >= 1.5 ? 2 : 1;
    var out = []; for (var v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) out.push(v); return { t: out, step: step };
  }
  function chart(M, Wd) {
    var H = 360, L = 58, R = 136, T = 16, B = 30, pw = Wd - L - R, ph = H - T - B, T_ = M.T, win = M.win, n = win.length, sd = M.sd, px = M.px, dp = M.dp;
    var hf = T_ === 1 ? 0.82 : T_ === 5 ? 0.7 : 0.55, hx = pw * hf, slot = hx / Math.max(1, n - 1), x0 = L, xc = L + hx, xe = L + pw;
    function xh(i) { return x0 + i * slot; }
    function xp(t) { return xc + (xe - xc) * t / T_; }
    var m1 = sd * Math.sqrt(T_), lv = { p2: px * (1 + 2 * m1), p1: px * (1 + m1), m1: px * (1 - m1), m2: px * (1 - 2 * m1) };
    var vals = win.map(function (p) { return p[1]; }).concat([lv.p2, lv.m2]);
    M.emaOn.forEach(function (k) { M.ema[k].forEach(function (v) { if (v != null) vals.push(v); }); });
    var lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals), pad = (hi - lo) * 0.07 || px * 0.01; lo -= pad; hi += pad;
    function y(v) { return T + ph * (1 - (v - lo) / (hi - lo)); }
    var g = "", tk = niceTicks(lo, hi, 5), tdp = Math.max(0, Math.min(5, -Math.floor(Math.log10(tk.step))));
    tk.t.forEach(function (v) { g += '<line x1="' + L + '" x2="' + xe + '" y1="' + y(v).toFixed(1) + '" y2="' + y(v).toFixed(1) + '" class="sdc-g"/><text x="' + (L - 8) + '" y="' + (y(v) + 4).toFixed(1) + '" class="sdc-ax" text-anchor="end">' + (M.usd ? "$" : "") + nf(v, tdp) + "</text>"; });
    /* full-width dashed guides at each target */
    [["p2", C2], ["p1", C1], ["m1", C1], ["m2", C2]].forEach(function (q) { g += '<line x1="' + L + '" x2="' + xe + '" y1="' + y(lv[q[0]]).toFixed(1) + '" y2="' + y(lv[q[0]]).toFixed(1) + '" stroke="' + q[1] + '" stroke-opacity=".55" stroke-dasharray="5 5"/>'; });
    g += '<line x1="' + L + '" x2="' + xe + '" y1="' + y(px).toFixed(1) + '" y2="' + y(px).toFixed(1) + '" stroke="' + CN + '" stroke-opacity=".8" stroke-dasharray="2 4" stroke-width="1.6"/>';
    g += '<line x1="' + xc + '" x2="' + xc + '" y1="' + T + '" y2="' + (T + ph) + '" class="sdc-g" stroke-dasharray="4 4"/>';
    /* cones: σ√t, sampled */
    var K = Math.max(28, T_ * 3), up2 = [], up1 = [], dn1 = [], dn2 = [];
    for (var j = 0; j <= K; j++) { var t = T_ * j / K, s = sd * Math.sqrt(t), x = xp(t).toFixed(1);
      up2.push(x + "," + y(px * (1 + 2 * s)).toFixed(1)); up1.push(x + "," + y(px * (1 + s)).toFixed(1)); dn1.push(x + "," + y(px * (1 - s)).toFixed(1)); dn2.push(x + "," + y(px * (1 - 2 * s)).toFixed(1)); }
    g += '<polygon points="' + up2.concat(dn2.slice().reverse()).join(" ") + '" fill="' + C2 + '" fill-opacity=".13"/>';
    g += '<polygon points="' + up1.concat(dn1.slice().reverse()).join(" ") + '" fill="' + C1 + '" fill-opacity=".2"/>';
    [[up2, C2], [dn2, C2]].forEach(function (q) { g += '<polyline points="' + q[0].join(" ") + '" fill="none" stroke="' + q[1] + '" stroke-width="1.6" stroke-dasharray="6 4"/>'; });
    [[up1, C1], [dn1, C1]].forEach(function (q) { g += '<polyline points="' + q[0].join(" ") + '" fill="none" stroke="' + q[1] + '" stroke-width="1.8"/>'; });
    /* EMAs */
    M.emaOn.forEach(function (k) { var a = M.ema[k], d = ""; a.forEach(function (v, i) { if (v == null) return; d += (d ? " L" : "M") + xh(i).toFixed(1) + "," + y(v).toFixed(1); });
      if (d) g += '<path d="' + d + '" fill="none" stroke="' + EMA_C[k] + '" stroke-width="1.4" stroke-opacity=".9"/>'; });
    /* price line (smooth) */
    var P = win.map(function (p, i) { return [xh(i), y(p[1])]; }), dpath = "M" + P[0][0].toFixed(1) + "," + P[0][1].toFixed(1);
    for (var i = 1; i < P.length; i++) { var a0 = P[i - 2] || P[i - 1], a1 = P[i - 1], a2 = P[i], a3 = P[i + 1] || a2;
      dpath += " C" + (a1[0] + (a2[0] - a0[0]) / 6).toFixed(1) + "," + (a1[1] + (a2[1] - a0[1]) / 6).toFixed(1) + " " + (a2[0] - (a3[0] - a1[0]) / 6).toFixed(1) + "," + (a2[1] - (a3[1] - a1[1]) / 6).toFixed(1) + " " + a2[0].toFixed(1) + "," + a2[1].toFixed(1); }
    g += '<path d="' + dpath + '" fill="none" stroke="' + CN + '" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/>';
    g += '<circle cx="' + xc.toFixed(1) + '" cy="' + y(px).toFixed(1) + '" r="5" fill="' + CN + '" stroke="#fff" stroke-width="1.5"/>';
    /* CFTC on a second axis (labels at the plot's right edge) */
    M.cxIn = null;
    if (M.cx && M.cx.pts.length) {
      var dates = win.map(function (p) { return p[0]; }), cp = M.cx.pts.filter(function (q) { return q[0] >= shift(dates[0], -7) && q[0] <= dates[dates.length - 1]; });
      if (cp.length) {
        var cv = cp.map(function (q) { return q[1]; }), clo = Math.min.apply(null, cv), chi = Math.max.apply(null, cv), cpad = (chi - clo) * 0.25 || Math.abs(chi) * 0.1 || 1; clo -= cpad; chi += cpad;
        var yc = function (v) { return T + ph * (1 - (v - clo) / (chi - clo)); };
        var xd = function (d) { if (d <= dates[0]) return x0; for (var k = 0; k < dates.length; k++) if (dates[k] >= d) return xh(k); return xh(dates.length - 1); };
        var cpts = cp.map(function (q) { return [xd(q[0]), yc(q[1]), q]; });
        g += '<polyline points="' + cpts.map(function (q) { return q[0].toFixed(1) + "," + q[1].toFixed(1); }).join(" ") + '" fill="none" stroke="' + CXC + '" stroke-width="2"/>';
        cpts.forEach(function (q) { g += '<circle cx="' + q[0].toFixed(1) + '" cy="' + q[1].toFixed(1) + '" r="3.6" fill="' + CXC + '"/>'; });
        niceTicks(clo, chi, 4).t.forEach(function (v) { g += '<text x="' + (x0 + 4) + '" y="' + (yc(v) - 3).toFixed(1) + '" class="sdc-ax" text-anchor="start" style="fill:' + CXC + ';opacity:.85">' + knum(v) + "</text>"; });
        M.cxIn = cp;
      }
    }
    /* x labels */
    var every = Math.max(1, Math.ceil(64 / slot));   /* at least ~64 px between date labels */
    for (var q = 0; q < n - 1 && xh(q) < xc - 50; q += every) g += '<text x="' + xh(q).toFixed(1) + '" y="' + (H - 9) + '" class="sdc-ax" text-anchor="' + (q === 0 ? "start" : "middle") + '">' + md(win[q][0]) + "</text>";
    g += '<text x="' + xe.toFixed(1) + '" y="' + (H - 9) + '" class="sdc-ax" text-anchor="end">' + (T_ === 1 ? "Next day" : "+" + T_ + " days · " + md(M.endD)) + "</text>";
    /* right-edge tags: spread so they never overlap, with a connector from the cone end */
    var tags = [["+2 STD", lv.p2, C2, "#fff"], ["+1 STD", lv.p1, C1, "#03201f"], ["Current", px, CN, "#06213a"], ["−1 STD", lv.m1, C1, "#03201f"], ["−2 STD", lv.m2, C2, "#fff"]]
      .map(function (t) { return { l: t[0], v: t[1], c: t[2], tc: t[3], y0: y(t[1]), y: y(t[1]) }; });
    var hh = 24, gap = 4; for (var it = 0; it < 40; it++) { var moved = false; for (var z = 1; z < tags.length; z++) { var dy = tags[z].y - tags[z - 1].y; if (dy < hh + gap) { var sh = (hh + gap - dy) / 2; tags[z - 1].y -= sh; tags[z].y += sh; moved = true; } } if (!moved) break; }
    var top = T + hh / 2, bot = T + ph - hh / 2; if (tags[0].y < top) { var d0 = top - tags[0].y; tags.forEach(function (t) { t.y += d0; }); } if (tags[4].y > bot) { var d1 = tags[4].y - bot; tags.forEach(function (t) { t.y -= d1; }); }
    var bx = xe + 10;
    tags.forEach(function (t) {
      g += '<path d="M' + xe.toFixed(1) + "," + t.y0.toFixed(1) + " L" + (bx - 2).toFixed(1) + "," + t.y.toFixed(1) + '" stroke="' + t.c + '" stroke-dasharray="3 3" fill="none"/>';
      g += '<rect x="' + bx + '" y="' + (t.y - hh / 2).toFixed(1) + '" width="' + (R - 14) + '" height="' + hh + '" rx="5" fill="' + t.c + '"/>' +
        '<text x="' + (bx + 7) + '" y="' + (t.y + 4.5).toFixed(1) + '" class="sdc-tg" style="fill:' + t.tc + '">' + t.l + "</text>" +
        '<text x="' + (bx + R - 21) + '" y="' + (t.y + 4.5).toFixed(1) + '" class="sdc-tv" text-anchor="end" style="fill:' + t.tc + '">' + (M.usd ? "$" : "") + nf(t.v, dp) + "</text>";
    });
    g += '<rect class="sdc-hit" x="' + x0 + '" y="' + T + '" width="' + hx.toFixed(1) + '" height="' + ph + '" fill="transparent"/><line class="sdc-cross" x1="0" x2="0" y1="' + T + '" y2="' + (T + ph) + '" visibility="hidden"/>';
    M.geo = { x0: x0, slot: slot, n: n, Wd: Wd };
    return '<svg class="sdc-svg" viewBox="0 0 ' + Wd + " " + H + '" width="' + Wd + '" height="' + H + '" role="img" aria-label="' + esc(M.name) + ' price with 1 and 2 standard-deviation cones">' + g + "</svg>";
  }

  /* ---------- panel ---------- */
  function html(key, Wd, opt) {
    opt = opt || {}; load();
    var S = series(key), hdr = '<div class="sdc-hd"><b>STD volatility cone</b>';
    if (!S) return '<div class="sdc">' + hdr + '</div><p class="sdc-na">' + (SC ? "No daily closes for this instrument on the desk." : "Loading closes…") + "</p></div>";
    if (S.short) return '<div class="sdc">' + hdr + '</div><p class="sdc-na">Waiting for the next daily-close run (needs ' + (N + 1) + " dated closes).</p></div>";
    var C = stats(S.pts); if (!C) return '<div class="sdc">' + hdr + '</div><p class="sdc-na">Only ' + S.pts.length + " closes on file — " + (N + 1) + " are needed.</p></div>";
    var id = S.id, meta = S.meta, cal = meta.cal || "us", sdData = C.sd, sd = SG[key] > 0 ? SG[key] : sdData, px = C.px, dp = opt.dp != null ? opt.dp : meta.dp != null ? meta.dp : dpOf(px);
    var usd = /^USD/.test(S.unit || "") && !/USc/.test(S.unit) && !/^(us|nse|fx)$/.test(cal), unit = /^(us|nse)$/.test(cal) ? "index points" : S.unit && !/^(USD|%)$/.test(S.unit) ? S.unit : "";   /* $ only for dollar-priced futures; indices are points, USD/CAD is a rate */
    var Tn = +ST.tab || 1, endD = nextTD(C.base, Tn, cal).pop();
    var cx = cftc(id), emaOn = EMAS.filter(function (k) { return ST.ema[k] && S.ema[k] && S.ema[k].some(function (v) { return v != null; }); });
    var widx = S.pts.length - C.win.length, M = { name: S.name, T: Tn, win: C.win, sd: sd, px: px, dp: dp, usd: usd, endD: endD, emaOn: emaOn, cx: ST.cftc && cx ? cx : null, ema: {} };
    EMAS.forEach(function (k) { M.ema[k] = (S.ema[k] || []).slice(widx); });
    var svg = chart(M, Wd); MODEL[key] = M;
    var cur = usd ? "$" : "";
    function rng(k, T) { var m = sd * Math.sqrt(T); return cur + nf(px * (1 - k * m), dp) + " – " + cur + nf(px * (1 + k * m), dp); }
    var top = '<div class="sdc-cards"><div class="sdc-cd c1"><small>Next-day 1 STD range (T+1) · ~68%</small><b>' + rng(1, 1) + '</b><span>±' + pc(sd) + " / ±" + cur + nf(px * sd, dp) + "</span></div>" +
      '<div class="sdc-cd c2"><small>Next-day 2 STD range (T+1) · ~95%</small><b>' + rng(2, 1) + '</b><span>±' + pc(2 * sd) + " / ±" + cur + nf(2 * px * sd, dp) + "</span></div>" +
      '<div class="sdc-cd"><small>Daily 1 STD · annualised (×√252)</small><b>' + pc(sd) + '</b><span>' + pc(sd * Math.sqrt(252), 1) + " annualised" + (SG[key] ? " · your σ (data " + pc(sdData) + ")" : "") + "</span></div></div>";
    var ctl = '<div class="sdc-ctl"><label class="sdc-px"><small>' + esc(S.name) + " price" + (unit && unit !== "index points" ? " (" + esc(unit) + ")" : usd ? " ($)" : "") + '</small><span><button type="button" data-sdc-step="-1" data-k="' + esc(key) + '" aria-label="Lower price">−</button>' +
      '<input type="number" inputmode="decimal" step="any" data-sdc-px="' + esc(key) + '" value="' + px.toFixed(dp) + '" aria-label="Current price"><button type="button" data-sdc-step="1" data-k="' + esc(key) + '" aria-label="Raise price">+</button></span></label>' +
      '<label class="sdc-sl"><small>Daily 1 STD (' + pc(sd * Math.sqrt(252), 1) + ' ann.)</small><span><input type="range" min="' + (sdData * 0.25).toFixed(6) + '" max="' + (sdData * 3).toFixed(6) + '" step="' + (sdData / 200).toFixed(7) + '" value="' + sd.toFixed(6) + '" data-sdc-sd="' + esc(key) + '" aria-label="Daily standard deviation"><b>' + pc(sd) + "</b></span></label>" +
      (OV[key] || SG[key] ? '<button type="button" class="sdc-rs" data-sdc-reset="' + esc(key) + '">Reset to data</button>' : "") + "</div>";
    var tabs = '<div class="sdc-tabs" role="tablist">' + [["1", "Daily (1D)"], ["5", "Weekly (5D)"], ["21", "Monthly (21D)"]].map(function (t) { return '<button type="button" role="tab" data-sdc-tab="' + t[0] + '" aria-selected="' + (ST.tab === t[0]) + '">' + t[1] + "</button>"; }).join("") + "</div>";
    var tg = '<div class="sdc-tog"><span>EMA</span>' + EMAS.map(function (k) { var ok = S.ema[k] && S.ema[k].some(function (v) { return v != null; });
        return '<button type="button" data-sdc-ema="' + k + '" aria-pressed="' + !!(ST.ema[k] && ok) + '"' + (ok ? "" : ' disabled title="Not enough history for EMA ' + k + '"') + ' style="--ec:' + EMA_C[k] + '"><i></i>' + k + "</button>"; }).join("") +
      '<button type="button" class="sdc-cx" data-sdc-cftc="1" aria-pressed="' + !!(ST.cftc && cx) + '"' + (cx ? "" : ' disabled title="No CFTC series on the desk for this market"') + '><i></i>CFTC</button></div>';
    var lg = '<div class="sdc-lg"><span><i style="background:' + CN + '"></i>' + esc(S.name) + " " + cur + nf(px, dp) + '</span><span><i style="background:' + C1 + '"></i>1 STD (68%) ' + rng(1, Tn) + '</span><span><i style="background:' + C2 + '"></i>2 STD (95%) ' + rng(2, Tn) + "</span>" +
      emaOn.map(function (k) { var a = M.ema[k], v = a[a.length - 1]; return '<span><i style="background:' + EMA_C[k] + '"></i>EMA ' + k + " " + cur + nf(v, dp) + "</span>"; }).join("") +
      (M.cx && M.cxIn ? '<span><i style="background:' + CXC + '"></i>' + esc(M.cx.lab) + " " + knum(M.cxIn[M.cxIn.length - 1][1]) + " (" + md(M.cxIn[M.cxIn.length - 1][0]) + ", right-hand scale)</span>" : ST.cftc && cx ? '<span class="sdc-mu">No CFTC report inside this window</span>' : "") + "</div>";
    var mT = sd * Math.sqrt(Tn);
    var tbl = '<div class="sdc-ts"><table class="sdc-t"><thead><tr><th>' + ({ 1: "Daily (T = 1)", 5: "Weekly (T = 5)", 21: "Monthly (T = 21)" }[Tn]) + '</th><th class="n">Start price</th><th class="n">STD %</th><th class="n">Dollar move (±' + (usd ? "$" : "") + ')</th><th class="n">Lower target</th><th class="n">Upper target</th></tr></thead><tbody>' +
      [[1, "1 STD · ~68%", C1], [2, "2 STD · ~95%", C2]].map(function (r) { var m = r[0] * mT; return '<tr><td><i class="sdc-dot" style="background:' + r[2] + '"></i>' + r[1] + '</td><td class="n">' + cur + nf(px, dp) + '</td><td class="n">±' + pc(m) + '</td><td class="n">±' + cur + nf(px * m, dp) + '</td><td class="n">' + cur + nf(px * (1 - m), dp) + '</td><td class="n">' + cur + nf(px * (1 + m), dp) + "</td></tr>"; }).join("") + "</tbody></table></div>";
    /* every horizon + options expiry, breaches */
    var user = ST.exp[key], de = defExpiry(meta.exp, C.base, cal), ex = user && user > C.base ? { d: user, lab: "chosen expiry", src: "your date" } : de;
    var rows = [["Next trading day", 1], ["Week", 5], ["Month", 21]]; if (ex) rows.push(["Options expiry · " + md(ex.d) + " " + ex.d.slice(0, 4) + " · " + ex.lab, tdays(C.base, ex.d, cal)]);
    var all = '<details class="sdc-more"' + (ST.more ? " open" : "") + ' data-sdc-more="1"><summary>All horizons, options expiry &amp; outlier days</summary><div class="sdc-ex"><label><small>Options expiry</small><input type="date" data-sdr-exp="' + esc(key) + '" min="' + shift(C.base, 1) + '" value="' + esc(ex ? ex.d : "") + '"></label>' +
      (user ? '<button type="button" class="sdc-rs" data-sdr-reset="' + esc(key) + '">Reset expiry</button>' : "") + (ex ? "" : '<span class="sdc-mu">No listed expiry rule for this market on the desk — pick a date to add the row.</span>') + "</div>" +
      '<div class="sdc-ts"><table class="sdc-t"><thead><tr><th>Timeframe</th><th class="n">Trading days (T)</th><th class="n">1 STD move</th><th class="n">1 STD range · ~68%</th><th class="n">2 STD range · ~95%</th></tr></thead><tbody>' +
      rows.map(function (x) { var m = sd * Math.sqrt(x[1]); return "<tr><td>" + esc(x[0]) + '</td><td class="n">' + x[1] + '</td><td class="n">±' + pc(m) + '</td><td class="n">' + rng(1, x[1]) + '</td><td class="n">' + rng(2, x[1]) + "</td></tr>"; }).join("") + "</tbody></table></div>";
    var out = C.r.filter(function (x) { return Math.abs(x.v) > sdData; }).sort(function (a, b) { return b.d < a.d ? -1 : 1; });
    all += '<p class="sdc-o">' + (out.length ? "Sessions that breached the 1-day STD band (±" + pc(sdData) + "): " + out.map(function (x) { var z = Math.abs(x.v) / sdData;
      return (z >= 2 ? "<b>" : "") + md(x.d) + " " + (x.v > 0 ? "+" : "−") + pc(Math.abs(x.v)) + " (" + z.toFixed(1) + "σ)" + (z >= 2 ? "</b>" : ""); }).join(", ") + ". " + out.length + " of " + C.r.length + " (a normal distribution puts about 6.3 outside ±1σ)" + (out.some(function (x) { return Math.abs(x.v) >= 2 * sdData; }) ? "; bold = beyond 2σ." : ".")
      : "No session in the window moved more than the 1-day STD band (±" + pc(sdData) + ").") + "</p></details>";
    var foot = '<p class="sdc-s">' + md(C.from) + " → " + md(C.base) + " · " + N + " daily returns (C<sub>t</sub> − C<sub>t−1</sub>) / C<sub>t−1</sub>, sample σ (N − 1); period σ = σ × √T; cone width at day t = σ × √t; targets = price × (1 ± kσ<sub>T</sub>). T counts trading days on the " +
      ({ us: "NYSE", grain: "CBOT", fut: "CME Globex", fx: "spot FX", nse: "NSE" }[cal] || "exchange") + " holiday calendar" + (ex && ex.src ? "; expiry from " + esc(ex.src) : "") + ". " +
      (S.contract ? "Closes of " + esc(S.contract) + " (the contract quoted now), so a roll never shows as a move. " : S.cont ? "Continuous front-month closes — a roll day in the window can add an artificial move. " : "") +
      "EMAs: k = 2/(n+1) on ~15 months of the same closes. Source: " + esc(S.src) + (S.live && !S.live.typed ? "; latest price from the desk's delayed feed" : S.live && S.live.typed ? "; latest price typed in" : "") + ". Ranges the recent σ implies, not forecasts.</p>";
    return '<div class="sdc no-nf rl-off" data-sdc-k="' + esc(key) + '">' + hdr + ' <span>' + esc(S.name) + (S.contract ? " · " + esc(S.contract.replace(/\.[A-Z]+$/, "")) : "") + (unit ? " · " + esc(unit) : "") + "</span></div>" +
      top + ctl + tabs + tg + lg + '<div class="sdc-ch">' + svg + '<div class="sdc-tip" hidden></div></div>' + tbl + all + foot + "</div>";
  }

  /* ---------- mounts ---------- */
  function width(m) { var w = m.clientWidth || (m.parentElement && m.parentElement.clientWidth) || 860; return Math.max(320, Math.min(1400, Math.round(w - 34))); }
  function paint(scope) {
    [].forEach.call((scope || doc).querySelectorAll(".sdr-m[data-sdr-k]"), function (m) {
      var a = doc.activeElement; if (a && m.contains(a) && a.tagName === "INPUT") return;
      if (!m.offsetParent && m._h) return;
      var h = html(m.getAttribute("data-sdr-k"), width(m), { dp: m.hasAttribute("data-sdr-dp") ? +m.getAttribute("data-sdr-dp") : null });
      if (m._h !== h) { m.innerHTML = h; m._h = h; m._w = width(m); }
    });
  }
  var q = 0; function soon() { if (!q) q = setTimeout(function () { q = 0; paint(); }, 0); }
  new MutationObserver(function (ms) { for (var i = 0; i < ms.length; i++) for (var j = 0; j < ms[i].addedNodes.length; j++) { var n = ms[i].addedNodes[j];
    if (n.nodeType === 1 && (n.matches(".sdr-m") || n.querySelector(".sdr-m"))) { [].forEach.call(n.matches(".sdr-m") ? [n] : n.querySelectorAll(".sdr-m"), function (m) { m._h = null; }); soon(); return; } } })
    .observe(doc.documentElement, { childList: true, subtree: true });
  setInterval(function () { if (!doc.hidden) paint(); }, 30000);
  root.addEventListener("desk:world", soon);
  var rz = 0; root.addEventListener("resize", function () { clearTimeout(rz); rz = setTimeout(reset, 200); });
  /* re-measure when a hidden card is first shown (tabs, section chips) */
  setInterval(function () { [].forEach.call(doc.querySelectorAll(".sdr-m[data-sdr-k]"), function (m) { if (m.offsetParent && m._w !== width(m)) { m._h = null; paint(m.parentElement); } }); }, 1500);
  function keyOf(el) { var s = el.closest("[data-sdc-k]"); return s && s.getAttribute("data-sdc-k"); }
  function repaint(el) { var m = el.closest(".sdr-m"); if (m) { m._h = null; paint(m.parentElement); } else paint(); }
  doc.addEventListener("click", function (e) {
    var t = e.target.closest && e.target.closest("[data-sdc-tab],[data-sdc-ema],[data-sdc-cftc],[data-sdc-step],[data-sdc-reset],[data-sdr-reset]"); if (!t) return;
    if (t.hasAttribute("data-sdc-tab")) { ST.tab = t.getAttribute("data-sdc-tab"); save(); reset(); return; }
    if (t.hasAttribute("data-sdc-ema")) { var k = t.getAttribute("data-sdc-ema"); if (ST.ema[k]) delete ST.ema[k]; else ST.ema[k] = 1; save(); reset(); return; }
    if (t.hasAttribute("data-sdc-cftc")) { ST.cftc = ST.cftc ? 0 : 1; save(); reset(); return; }
    if (t.hasAttribute("data-sdc-step")) { var key = t.getAttribute("data-k"), M = MODEL[key]; if (!M) return; var st = M.px >= 1000 ? 1 : M.px >= 100 ? 0.25 : M.px >= 10 ? 0.05 : M.px >= 1 ? 0.0025 : 0.0001;
      OV[key] = Math.max(st, +(M.px + (+t.getAttribute("data-sdc-step")) * st).toFixed(6)); repaint(t); return; }
    if (t.hasAttribute("data-sdc-reset")) { var k2 = t.getAttribute("data-sdc-reset"); delete OV[k2]; delete SG[k2]; repaint(t); return; }
    if (t.hasAttribute("data-sdr-reset")) { delete ST.exp[t.getAttribute("data-sdr-reset")]; save(); repaint(t); }
  });
  doc.addEventListener("toggle", function (e) { var d = e.target; if (d.matches && d.matches("[data-sdc-more]")) { ST.more = d.open ? 1 : 0; save(); } }, true);
  doc.addEventListener("change", function (e) { var t = e.target; if (!t.matches) return;
    if (t.matches("[data-sdr-exp]")) { var k = t.getAttribute("data-sdr-exp"); if (/^\d{4}-\d{2}-\d{2}$/.test(t.value)) ST.exp[k] = t.value; else delete ST.exp[k]; save(); t.blur(); repaint(t); }
    else if (t.matches("[data-sdc-px]")) { var v = parseFloat(t.value), k3 = t.getAttribute("data-sdc-px"); if (v > 0) OV[k3] = v; else delete OV[k3]; t.blur(); repaint(t); }
    else if (t.matches("[data-sdc-sd]")) { SG[t.getAttribute("data-sdc-sd")] = parseFloat(t.value); t.blur(); repaint(t); } });
  doc.addEventListener("keydown", function (e) { if (e.key === "Enter" && e.target.matches && e.target.matches("[data-sdc-px]")) e.target.blur(); });
  doc.addEventListener("input", function (e) { var t = e.target; if (t.matches && t.matches("[data-sdc-sd]")) { var b = t.parentElement.querySelector("b"); if (b) b.textContent = pc(+t.value); } });
  /* hover: date, close, day move, EMAs and the CFTC net at that date */
  doc.addEventListener("mousemove", function (e) {
    var ch = e.target.closest && e.target.closest(".sdc-ch"); if (!ch) return;
    var hit = e.target.closest(".sdc-hit"), tip = ch.querySelector(".sdc-tip"), cross = ch.querySelector(".sdc-cross");
    if (!hit) { if (tip) tip.hidden = true; if (cross) cross.setAttribute("visibility", "hidden"); return; }
    var key = keyOf(ch), M = MODEL[key]; if (!M || !M.geo) return;
    var svg = ch.querySelector("svg"), r = svg.getBoundingClientRect(), sx = M.geo.Wd / r.width, x = (e.clientX - r.left) * sx, i = Math.max(0, Math.min(M.geo.n - 1, Math.round((x - M.geo.x0) / M.geo.slot)));
    var p = M.win[i], xx = M.geo.x0 + i * M.geo.slot, cur = M.usd ? "$" : "";
    cross.setAttribute("x1", xx); cross.setAttribute("x2", xx); cross.setAttribute("visibility", "visible");
    var h = "<b>" + md(p[0]) + "</b><div>Close <span>" + cur + nf(p[1], M.dp) + "</span></div>" + (i > 0 ? "<div>Day <span>" + (p[1] >= M.win[i - 1][1] ? "+" : "") + pc(p[1] / M.win[i - 1][1] - 1) + "</span></div>" : "");
    M.emaOn.forEach(function (k) { var v = M.ema[k][i]; if (v != null) h += '<div><i style="background:' + EMA_C[k] + '"></i>EMA ' + k + " <span>" + cur + nf(v, M.dp) + "</span></div>"; });
    if (M.cx) { var c = null; M.cx.pts.forEach(function (q2) { if (q2[0] <= p[0]) c = q2; }); if (c) h += '<div><i style="background:' + CXC + '"></i>CFTC ' + md(c[0]) + " <span>" + knum(c[1]) + "</span></div>"; }
    tip.innerHTML = h; tip.hidden = false; var left = xx / sx + 14; if (left + 190 > r.width) left = xx / sx - 200; tip.style.left = left + "px"; tip.style.top = "40px";
  });
  doc.addEventListener("mouseleave", function (e) { if (e.target.closest && e.target.closest(".sdc-ch")) { var ch = e.target.closest(".sdc-ch"), tip = ch.querySelector(".sdc-tip"); if (tip) tip.hidden = true; } }, true);

  var css = doc.createElement("style"); css.id = "sdc-css";
  css.textContent = ".sdc{margin:14px 0 4px;padding:14px 16px;border:1px solid var(--line2);border-radius:12px;background:#22262e;color:#e6ebf2;position:relative}html[data-theme=light] .sdc{background:#fff;color:#1b2430}" +
    ".sdc-hd{font:600 12px 'IBM Plex Sans',sans-serif;margin-bottom:10px}.sdc-hd b{font-size:13px;letter-spacing:.02em}.sdc-hd span{color:var(--faint);margin-left:6px}" +
    ".sdc-cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:10px;margin-bottom:12px}.sdc-cd{border:1px solid var(--line2);border-radius:10px;padding:10px 12px;background:rgba(255,255,255,.03)}" +
    ".sdc-cd small{display:block;font-size:11px;color:var(--faint);margin-bottom:4px}.sdc-cd b{display:block;font:700 22px 'IBM Plex Mono',monospace;letter-spacing:-.01em}.sdc-cd span{font-size:12px;color:var(--muted)}" +
    ".sdc-cd.c1{border-color:rgba(31,193,193,.55);box-shadow:inset 3px 0 0 #1fc1c1}.sdc-cd.c2{border-color:rgba(242,107,33,.55);box-shadow:inset 3px 0 0 #f26b21}" +
    ".sdc-ctl{display:flex;flex-wrap:wrap;gap:10px 24px;align-items:flex-end;padding:10px 0;border-top:1px solid var(--line);border-bottom:1px solid var(--line);margin-bottom:10px}" +
    ".sdc-ctl small{display:block;font-size:11px;color:var(--faint);margin-bottom:5px}.sdc-px span{display:flex;align-items:center;background:rgba(255,255,255,.05);border:1px solid var(--line2);border-radius:8px;overflow:hidden}" +
    ".sdc-px button{background:none;border:0;color:var(--muted);font:600 15px sans-serif;width:30px;height:32px;cursor:pointer}.sdc-px input{width:130px;background:none;border:0;color:inherit;font:700 14px 'IBM Plex Mono',monospace;text-align:right;padding:0 6px;-moz-appearance:textfield}" +
    ".sdc-px input::-webkit-inner-spin-button{display:none}.sdc-sl{flex:1;min-width:240px}.sdc-sl span{display:flex;align-items:center;gap:12px}.sdc-sl input{flex:1;accent-color:#9fd0ff}.sdc-sl b{font:700 13px 'IBM Plex Mono',monospace;min-width:56px;text-align:right}" +
    ".sdc-rs{background:none;border:1px solid var(--line2);border-radius:7px;color:var(--muted);font:600 11.5px 'IBM Plex Sans',sans-serif;padding:6px 10px;cursor:pointer}" +
    ".sdc-tabs{display:flex;gap:4px;margin:4px 0 8px}.sdc-tabs button{background:none;border:1px solid var(--line2);border-radius:8px;color:var(--muted);font:600 12.5px 'IBM Plex Sans',sans-serif;padding:6px 14px;cursor:pointer}" +
    "html body .sdc-tabs button[aria-selected=true]{background:#9fd0ff!important;border-color:#9fd0ff;color:#06213a!important;box-shadow:none!important}" +
    ".sdc-tog{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-bottom:6px;font-size:11.5px;color:var(--faint)}.sdc-tog>span{margin-right:2px;font-weight:700}.sdc-tog button{display:inline-flex;align-items:center;gap:5px;background:none;border:1px solid var(--line2);border-radius:999px;color:var(--muted);font:600 11.5px 'IBM Plex Sans',sans-serif;padding:3px 10px;cursor:pointer}" +
    ".sdc-tog button i{width:10px;height:3px;border-radius:2px;background:var(--ec,#d46cff)}.sdc-tog .sdc-cx{margin-left:10px}.sdc-tog button[aria-pressed=true]{color:#fff;border-color:var(--ec,#d46cff);background:rgba(255,255,255,.06)}.sdc-tog button:disabled{opacity:.35;cursor:not-allowed}" +
    "html[data-theme=light] .sdc-tog button[aria-pressed=true]{color:#111}.sdc-lg{display:flex;flex-wrap:wrap;gap:4px 16px;font-size:11.5px;color:var(--muted);margin:4px 0 2px}.sdc-lg i,.sdc-tip i,.sdc-dot{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:5px}.sdc-mu{color:var(--faint);font-size:11.5px}" +
    ".sdc-ch{position:relative;margin:4px 0 8px}.sdc-svg{display:block;max-width:100%;height:auto}.sdc-svg .sdc-g{stroke:rgba(255,255,255,.08)}html[data-theme=light] .sdc-svg .sdc-g{stroke:rgba(0,0,0,.08)}" +
    ".sdc-svg .sdc-ax{font:500 11px 'IBM Plex Sans',sans-serif;fill:#8d97a6}.sdc-svg .sdc-tg{font:700 11.5px 'IBM Plex Sans',sans-serif}.sdc-svg .sdc-tv{font:700 12px 'IBM Plex Mono',monospace}.sdc-svg .sdc-cross{stroke:rgba(159,208,255,.5)}" +
    ".sdc-tip{position:absolute;min-width:170px;background:rgba(14,18,24,.96);border:1px solid var(--line2);border-radius:8px;padding:8px 10px;font-size:11.5px;color:#dfe6ef;pointer-events:none;z-index:3}.sdc-tip div{display:flex;justify-content:space-between;gap:12px;align-items:center}.sdc-tip span{font-family:'IBM Plex Mono',monospace;margin-left:auto}" +
    ".sdc-ts{overflow-x:auto;-webkit-overflow-scrolling:touch}.sdc-t{width:100%;border-collapse:collapse;font-size:12.5px;margin-top:4px}.sdc-t th,.sdc-t td{padding:6px 8px;border-bottom:1px solid var(--line);text-align:left}.sdc-t thead th{color:var(--faint);font-weight:700;font-size:11.5px}.sdc-t .n{text-align:right;font-family:'IBM Plex Mono',monospace;white-space:nowrap}" +
    ".sdc-more{margin-top:10px}.sdc-more summary{cursor:pointer;font:600 12px 'IBM Plex Sans',sans-serif;color:var(--muted)}.sdc-ex{display:flex;flex-wrap:wrap;gap:10px;align-items:flex-end;margin:8px 0}.sdc-ex small{display:block;font-size:11px;color:var(--faint)}" +
    ".sdc-ex input{background:rgba(255,255,255,.05);color:inherit;border:1px solid var(--line2);border-radius:6px;padding:4px 6px;font:600 12px 'IBM Plex Mono',monospace;color-scheme:dark}.sdc-o{font-size:12px;color:var(--muted);margin:8px 0 4px}.sdc-o b{color:#e8a33d}.sdc-s{font-size:11px;color:var(--faint);margin:8px 0 0}.sdc-na{color:var(--muted);font-size:12px}" +
    "@media (max-width:640px){.sdc{padding:10px}.sdc-cd b{font-size:18px}html body .sdc-t{display:table!important;font-size:11px}html body .sdc-t thead{display:table-header-group!important}html body .sdc-t tbody{display:table-row-group!important}" +
    "html body .sdc-t tr{display:table-row!important}html body .sdc-t th,html body .sdc-t td{display:table-cell!important;padding:5px 4px}html body .sdc-t td::before{content:none!important}html body .sdc-t th:nth-child(2),html body .sdc-t td:nth-child(2){display:none!important}}";
  doc.head.appendChild(css);
  root.SDR = { html: html, paint: paint, stats: stats, tdays: tdays, defExpiry: defExpiry, series: series };
})(window);

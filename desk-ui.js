/* desk-ui.js — DESK, the landing screen (owner terminal brief, Nov 30 2026; category sections of glass tiles, Dec 1 2026).
   Four quadrants + a secondary strip, every number read from data already on the desk — nothing estimated:
   A US markets & volatility · S&P 500, Nasdaq, Dow, VIX — price/change from the Market pulse band, session high/low from
     World Markets (world.json), market state from the exchange session clock (MKT).
   B Grains · Corn, Soybeans, Wheat — the desk's front contract (pulse band), session high/low from World Markets only when it
     is the same contract, CFTC managed-money net (data.json cftc_stats), next USDA report from the events calendar.
   C FX & rates · USD/CAD (bid/ask only when the feed carries them), US–Canada 2Y gap, DXY / EUR/USD / USD/JPY / USD/INR,
     US and Government of Canada curves today vs about a month ago (data.json fx.ysm).
   D Wire, breakouts and the next high-impact releases.
   Card title → that market's page; card body → price · returns · averages (same as the market panels). */
(function (root) {
  "use strict";
  var doc = root.document, P = doc.getElementById("panel-desk"); if (!P) return;
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); };
  var V = { f: "all", mode: {} }; try { var sv = JSON.parse(localStorage.getItem("desk.dk") || "{}"); if (sv.f) V.f = sv.f; if (sv.mode) V.mode = sv.mode; } catch (e) {}
  function save() { try { localStorage.setItem("desk.dk", JSON.stringify({ f: V.f, mode: V.mode })); } catch (e) {} }
  function W0(id) { try { var D = root.WORLD && WORLD._data(); return D && D.instruments.filter(function (x) { return x.id === id; })[0] || null; } catch (e) { return null; } }
  /* the same contract's latest 1-minute bar from the 5-minute breakouts run (owner, Dec 17 2026: "get prices for frozen fields"):
     used when it is newer than the World Markets quote and within 3 % of it; change and range are re-worked against the same
     previous close, so the card stays one consistent series */
  var WQ = {};
  function W(id) { var w = W0(id); if (!w || w.last == null) return w;
    try { var Q = root.BREAKOUTS && BREAKOUTS.data && BREAKOUTS.data(), q = Q && Q.quotes && Q.quotes[id], qt = q && Date.parse(q.ts), wt = Date.parse(w.ts);
      if (!q || !(q.last > 0) || !isFinite(qt) || (isFinite(wt) && qt <= wt) || Date.now() - qt > 3 * 3600000 || Math.abs(q.last / w.last - 1) > 0.03) return w;
      var k = id + "|" + q.ts + "|" + w.ts; if (WQ[id] && WQ[id].k === k) return WQ[id].w;
      var o = {}; for (var f in w) o[f] = w[f]; o.last = q.last; o.ts = q.ts; o.quick = 1;
      if (w.prev_close > 0) { o.chg = q.last - w.prev_close; o.pct = (q.last / w.prev_close - 1) * 100; }
      if (w.high != null) o.high = Math.max(w.high, q.last); if (w.low != null) o.low = Math.min(w.low, q.last);
      o.provider = "Yahoo Finance 1-min bar (5-min refresh)";
      WQ[id] = { k: k, w: o }; return o; } catch (e) { return w; } }
  function T(k) { return doc.querySelector('#pulse-bar .pb-t[data-pc="' + k + '"]'); }
  function rd(t) {
    if (!t) return null; var nm = ((t.querySelector("span") || {}).textContent || "").trim();
    var mo = (nm.match(/[A-Z][a-z]{2} '\d\d/) || [""])[0];
    return { n: nm.replace(mo, "").trim(), mo: mo, v: ((t.querySelector("b") || {}).textContent || "").trim(), ab: ((t.querySelector("i") || {}).textContent || "").replace(/^[▲▼]\s*/, "").trim(),
      pc: ((t.querySelector(".pb-pc") || {}).textContent || "").trim(), up: t.classList.contains("up") ? 1 : t.classList.contains("dn") ? -1 : 0, old: t.classList.contains("pb-old"), tip: t.getAttribute("title") || "" };
  }
  function num(v) { return parseFloat(String(v).replace(/[^\d.\-−]/g, "").replace("−", "-")); }
  function nf(v, d) { return v == null || !isFinite(v) ? "—" : (+v).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d }); }
  function sg(v, d, u) { return v == null || !isFinite(v) ? "—" : (v > 0 ? "+" : v < 0 ? "−" : "") + nf(Math.abs(v), d) + (u || ""); }
  function cls(v) { return v > 0 ? "up" : v < 0 ? "dn" : ""; }
  function arrow(ab) { return /^[−-]/.test(ab) ? "▼ " : /^\+/.test(ab) ? "▲ " : ""; }
  function cd(t) { var s = Math.max(0, Math.round((t - Date.now()) / 1000)), d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60), x = s % 60;
    return (d ? d + "d " : "") + ("0" + h).slice(-2) + ":" + ("0" + m).slice(-2) + ":" + ("0" + x).slice(-2); }
  function hm(t) { return new Date(t).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }); }
  /* session range bar: where the last price sits between the session low and high */
  function range(lo, hi, last, d, unit) {
    if (!(hi > lo) || !isFinite(last)) return "";
    var p = Math.max(0, Math.min(100, (last - lo) / (hi - lo) * 100));
    return '<div class="dk-rg" title="Session range ' + nf(lo, d) + " – " + nf(hi, d) + (unit || "") + '"><span>L ' + nf(lo, d) + '</span><i><b style="width:' + p.toFixed(1) + '%"></b><em style="left:' + p.toFixed(1) + '%"></em></i><span>H ' + nf(hi, d) + "</span></div>";
  }
  function st(ty) { return ty ? '<span class="pp-st" data-ppst="' + ty + '"></span>' : ""; }
  /* body modes: price → returns → averages (pricechart history); a market without history stays on price */
  function modeBody(k, priceHTML) {
    var M = root.SHELL && SHELL.modes ? SHELL.modes(k) : { n: 1 }, m = (V.mode[k] || 0) % M.n;
    if (m === 1) return '<em class="pp-m">Returns</em><span class="dk-g">' + ["1W", "1M", "3M", "YTD"].map(function (p) { var v = M.S.r[p]; return "<span>" + p + '</span><i class="' + cls(v) + '">' + (v == null ? "—" : sg(v, M.S.unit === "bp" ? 1 : 2, M.S.unit === "bp" ? " bp" : "%")) + "</i>"; }).join("") + "</span>";
    if (m === 2) return '<em class="pp-m">' + M.S.mt + ' vs last</em><span class="dk-g">' + Object.keys(M.S.ma).map(function (n) { var v = M.S.ma[n], up = M.S.last >= v; return "<span>" + n + 'D</span><i class="' + (up ? "up" : "dn") + '">' + (up ? "▲ " : "▼ ") + nf(v, M.S.d) + "</i>"; }).join("") + "</span>";
    return priceHTML;
  }
  function mn(k) { return root.SHELL && SHELL.modes ? SHELL.modes(k).n : 1; }
  function mcur(k) { var n = mn(k); return n > 1 ? (V.mode[k] || 0) % n : 0; }
  /* the same three views for list rows (owner, Dec 1 2026): returns or averages replace the row's figures, in one line */
  function mrow(k) { return '<span class="dk-mi">' + modeBody(k, "").replace(/<span>([^<]*)<\/span>(<i[^>]*>[^<]*<\/i>)/g, '<u class="dk-pr"><span>$1</span>$2</u>') + "</span>"; }
  function dots(k) { var M = root.SHELL && SHELL.modes ? SHELL.modes(k) : { n: 1 }; if (M.n < 2) return ""; var m = (V.mode[k] || 0) % M.n;
    return '<span class="pp-dots">' + [0, 1, 2].slice(0, M.n).map(function (j) { return "<u" + (j === m ? ' class="on"' : "") + "></u>"; }).join("") + "</span>"; }

  var USM = [["spx", "spx", "S&P 500"], [null, "ndx", "Nasdaq 100"], ["dji", "dji", "Dow Jones"], [null, "rut", "Russell 2000"], ["vix", "vix", "VIX"]];
  /* ---------- B · Grains ---------- */
  var GR = [["corn", "corn", "Corn", "ZC"], ["soybeans", "soy", "Soybeans", "ZS"], ["wheat", "wheat", "Wheat", "ZW"]];
  function nextUSDA() {
    var now = Date.now(), best = null;
    try { for (var d = 0; d < 21 && !best; d++) (EVENTS.on(now + d * 864e5) || []).forEach(function (e) { var lb = String(e.label || "").replace(/<[^>]+>/g, "").trim();
      if (e.t > now && /WASDE|USDA|Crop Progress|Export Sales|Export Inspections|Grain Stocks|Acreage|Crop Production|Prospective Plantings/i.test(lb) && !/refresh|desk|server/i.test(lb) && (!best || e.t < best.t)) best = { t: e.t, lb: lb, hi: e.high || e.impact === "High" }; }); } catch (e) {}
    return best;
  }
  /* compact front-month strip; EXPAND 7M unfolds seven contract months per commodity, row by row (owner, Nov 30 2026) */
  var GX = false; try { GX = localStorage.getItem("desk.dk.g7") === "1"; } catch (e) {}
  function qB() {
    var D = root.DATA && DATA.grains || {}, nu = nextUSDA(), GM = root.GRAIN_MONTHS && GRAIN_MONTHS.months;
    var head = '<header><h3>Grains &amp; Oilseeds <small>' + (GX ? "seven contract months" : "front month") + "</small></h3>" +
      '<span class="dk-tg" role="group" aria-label="Grains view"><button type="button" class="u-no" data-dkg7="0" aria-pressed="' + !GX + '">Front only</button><button type="button" class="u-no" data-dkg7="1" aria-pressed="' + GX + '">Expand 7M ▾</button></span>' +
      (nu ? '<span class="dk-nx" title="' + esc(nu.lb) + '"><span class="key-pill">★ Key</span> Next USDA: <b>' + esc(nu.lb.replace(/^USDA\s*/i, "")) + '</b> <span data-dkcd="' + nu.t + '">' + cd(nu.t) + "</span></span>" : "") + "</header>";
    var rows = GR.map(function (q) {
      var x = rd(T(q[0])), w = W(q[1]), g = D[q[0]] || {}, L = GM ? GM(q[0]) : [], front = (g.roll && g.roll[0] && g.roll[0].contract) || (L[0] && L[0].c) || "";
      if (!x && !L.length) return "";
      var last = x ? num(x.v) : L[0].px, same = w && w.last != null && Math.abs(w.last / 100 - last) < 0.0026, hl = same && w.low != null ? [w.low / 100, w.high / 100] : null;
      var name = '<button type="button" class="dk-gn u-no" data-dkgo="' + q[0] + '" title="Open the ' + q[2] + ' page">' + q[2] + " ↗</button>";
      if (!GX && mcur(q[0])) return '<tr class="dk-gr dk-rm" data-dkm="' + q[0] + '" title="Click: price → returns → averages">' + "<th>" + name + "</th>" +
        '<td><button type="button" class="dk-cc u-no" data-dkct="' + q[0] + '" title="' + esc(front) + ' — prices &amp; options chain">' + esc(front) + (x && x.mo ? " <small>" + esc(x.mo) + "</small>" : "") + "</button></td>" +
        '<td colspan="3">' + mrow(q[0]) + dots(q[0]) + "</td></tr>";
      if (!GX) return '<tr class="dk-gr' + (mn(q[0]) > 1 ? ' dk-rm" data-dkm="' + q[0] + '" title="Click: price → returns → averages' : "") + '">' + "<th>" + name + "</th>" +
        '<td><button type="button" class="dk-cc u-no" data-dkct="' + q[0] + '" title="' + esc(front) + ' — prices &amp; options chain">' + esc(front) + (x && x.mo ? " <small>" + esc(x.mo) + "</small>" : "") + "</button>" + st("grain") + "</td>" +
        '<td class="r"><b class="dk-gp">' + (x ? esc(x.v) : "$" + last.toFixed(4)) + "</b></td>" +
        '<td class="r ' + (x ? cls(x.up) : "") + '">' + (x && x.ab ? arrow(x.ab) + esc(x.ab) : "—") + (x && x.pc ? "<br><small>" + esc(x.pc) + "</small>" : "") + "</td>" +
        '<td class="dk-ghl">' + (hl ? range(hl[0], hl[1], last, 4) : '<span class="dk-na" title="World Markets is not quoting this contract right now">session range n/a</span>') + "</td></tr>";
      /* expanded: the desk's front contract first (its live tile), then the next months on the curve */
      return '<tr class="dk-gr x"><th>' + name + "</th>" + L.slice(0, 7).map(function (m, i) {
        var isF = m.c === front, px = isF && x ? last : m.px, chg = isF && x ? x.ab : (m.ch == null ? "" : (m.ch > 0 ? "+" : m.ch < 0 ? "−" : "") + Math.abs(m.ch).toFixed(2) + "¢"), up = isF && x ? x.up : m.ch > 0 ? 1 : m.ch < 0 ? -1 : 0;
        var pc = isF && x && x.pc ? num(x.pc) : m.prev ? ((px / m.prev - 1) * 100) : null;
        return '<td class="dk-gm' + (isF ? " fr" : "") + '" title="' + esc(m.c + " · " + (isF && x ? "delayed tile price" : m.when) + (m.exp ? " · options expire " + m.exp : "")) + '"><button type="button" class="dk-cc u-no" data-dkct="' + q[0] + '">' + esc(m.c) + " <small>" + esc(m.m) + "</small></button>" +
          '<b class="dk-gp">$' + px.toFixed(4) + '</b><span class="' + cls(up) + '">' + (chg ? arrow(chg) + esc(chg) : "—") + (pc != null ? " <small>(" + sg(pc, 2, "%") + ")</small>" : "") + "</span>" +
          (isF && hl ? '<span class="dk-mh">L ' + nf(hl[0], 4) + " · H " + nf(hl[1], 4) + "</span>" : '<span class="dk-mh">' + esc(isF && x ? "front · live tile" : m.when) + "</span>") + "</td>"; }).join("") + "</tr>";
    }).join("");
    return '<section class="dk-q dk-b' + (GX ? " gx" : "") + '">' + head + '<div class="dk-gw"><table class="dk-gt no-tx no-nf"><tbody>' + rows + "</tbody></table></div>" +
      (GX ? '<p class="dk-gnote">Front = the desk’s delayed live quote; later months = today’s delayed quote where the desk has one, else the last settle. Session high/low is shown only where a feed quotes that exact contract.</p>' : "") + "</section>";
  }
  /* ---------- C · FX & rates ---------- */
  /* US and Canada yields by tenor with the US–Canada spread (owner, Dec 1 2026): official daily closes from the Spread monitor
     (US Treasury par curve, Bank of Canada benchmarks and T-bills); change = vs the previous official close. A tenor a country
     does not publish (no GoC 20-year benchmark) is left blank, never filled in. */
  var YT = ["1M", "3M", "1Y", "2Y", "3Y", "5Y", "10Y", "20Y", "30Y"], YL = { "1M": "1 month", "3M": "3 month", "1Y": "1 year", "2Y": "2 year", "3Y": "3 year", "5Y": "5 year", "10Y": "10 year", "20Y": "20 year", "30Y": "30 year" };
  /* US vs Canada yields (owner, Dec 2): tenors are the COLUMNS; United States, Canada and the spread are the ROWS, each with its
     change over 1 day, 7 days and 1 month (bp) beneath it; a labelled chart of both curves with the spread band between them */
  function ytab() {
    var Y = root.DATA && DATA.fx && DATA.fx.ysm, H0 = Y && Y.hist; if (!H0 || !H0.length) return "";
    var DAY = 864e5, tms = function (d) { return Date.parse(d + "T12:00:00Z"); };
    /* delayed live (owner, Dec 8 2026: "delayed live as per delayed feed received"): the fast lane's US yields (CBOE yield
       indexes via Yahoo; 2Y from 2-year note futures, 1Y / 20Y interpolated — marked ≈) become today's US point; Canada has
       no intraday source, so it keeps its official close and today's spread = live US − Canada's last close. */
    var YL = (DATA.fx && DATA.fx.yields_live) || {}, YC = (DATA.fx && DATA.fx.yields_live_ca) || {}, lastOff = H0[H0.length - 1], liveRow = null, liveTs = null, EST = {};
    Object.keys(YL).forEach(function (t) { var e = YL[t]; if (!e || e.stale || e.y == null || !e.ts) return;
      var d = new Date(e.ts).toLocaleDateString("en-CA", { timeZone: "America/New_York" }); if (d <= lastOff.d) return;
      if (!liveRow) liveRow = { d: d, us: {}, ca: {}, live: true };
      var off = lastOff.us && lastOff.us[t];   /* 3M: ^IRX is a discount-basis rate — carry its move onto the official (bond-equivalent) close */
      liveRow.us[t] = e.basis && e.basis !== "official close" && off != null && e.chg_bp != null ? Math.round((off + e.chg_bp / 100) * 1000) / 1000 : e.y; if (e.method && e.method !== "index") EST["us" + t] = 1; if (!liveTs || e.ts > liveTs) liveTs = e.ts; });
    Object.keys(YC).forEach(function (t) { var e = YC[t]; if (!liveRow || !e || e.stale || e.y == null || !e.ts) return;
      var d = new Date(e.ts).toLocaleDateString("en-CA", { timeZone: "America/New_York" }); if (d !== liveRow.d) return; liveRow.ca[t] = e.y; EST["ca" + t] = 1; });
    var H = liveRow ? H0.concat([liveRow]) : H0;
    /* Canada 20Y (owner, Dec 10 2026): the Bank of Canada publishes no 20-year benchmark and the sites quoting the Dec 2045 bond
       cannot be read automatically, so the desk shows an ESTIMATE — straight-line in maturity between the GoC 10Y and long (30Y)
       benchmarks — always marked ≈ and never presented as a quoted bond */
    function ca20(c) { return c && c["10Y"] != null && c["30Y"] != null ? Math.round((c["10Y"] + (c["30Y"] - c["10Y"]) * 0.5) * 1000) / 1000 : undefined; }
    function caOwn(e, t) { var c = e.ca || {}; return c[t] != null ? c[t] : t === "20Y" ? ca20(c) : undefined; }
    function caAt(e, t) { var v = caOwn(e, t); if (v != null) return v; return e.live ? caOwn(lastOff, t) : undefined; }
    function ser(t, k) { var o = []; H.forEach(function (e) { var u = e.us && e.us[t], c = k === "sp" ? caAt(e, t) : caOwn(e, t);
      var v = k === "us" ? u : k === "ca" ? c : (u != null && c != null ? (u - c) * 100 : null); if (v != null && isFinite(v)) o.push({ d: e.d, v: v }); }); return o; }
    function refBack(S, days) { if (S.length < 2) return null; var cut = tms(S[S.length - 1].d) - days * DAY; for (var i = S.length - 2; i >= 0; i--) if (tms(S[i].d) <= cut + 3600e3) return S[i]; return null; }
    function deltas(S, k) { if (!S.length) return null; var c = S[S.length - 1], m = k === "sp" ? 1 : 100, r1 = S.length > 1 ? S[S.length - 2] : null, r7 = refBack(S, 7), r30 = refBack(S, 30);
      return { v: c.v, d: c.d, d1: r1 ? (c.v - r1.v) * m : null, d7: r7 ? (c.v - r7.v) * m : null, d30: r30 ? (c.v - r30.v) * m : null, m30: r30 ? r30.v : null }; }
    var R = YT.map(function (t) { return { t: t, us: deltas(ser(t, "us"), "us"), ca: deltas(ser(t, "ca"), "ca"), sp: deltas(ser(t, "sp"), "sp") }; }).filter(function (r) { return r.us || r.ca; });
    if (!R.length) return "";
    var last = lastOff.d, bpS = function (x) { if (x == null || !isFinite(x)) return "—"; var r = Math.round(x); return (r > 0 ? "+" : r < 0 ? "−" : "") + Math.abs(r); };
    var mx = 1; R.forEach(function (r) { ["us", "ca", "sp"].forEach(function (k) { var z = r[k]; if (z) ["d1", "d7", "d30"].forEach(function (q) { if (z[q] != null) mx = Math.max(mx, Math.abs(z[q])); }); }); });
    function pill(x) { if (x == null || !isFinite(x)) return '<td class="yd na">—</td>'; var a = Math.min(1, Math.abs(x) / mx), c = x > 0.5 ? "52,210,123" : x < -0.5 ? "255,99,99" : "143,157,179";
      return '<td class="yd"><span style="background:rgba(' + c + "," + (0.1 + a * 0.42).toFixed(2) + ");color:rgb(" + c + ')">' + bpS(x) + "</span></td>"; }
    var G = [["us", "United States", "Treasury par yield", "#4fc3f7", function (z) { return nf(z.v, 2) + "%"; }],
             ["ca", "Canada", "BoC T-bill / GoC benchmark", "#ff6b6b", function (z) { return nf(z.v, 2) + "%"; }],
             ["sp", "Spread US − CA", "basis points (bp)", "#f5b041", function (z) { return bpS(z.v); }]];
    var body = G.map(function (g) {
      var main = '<tr class="ym" style="--gc:' + g[3] + '"><th scope="row"><span class="yn">' + g[1] + "</span><small>" + g[2] + "</small></th>" + R.map(function (r) { var z = r[g[0]], lv = z && liveRow && z.d === liveRow.d, es = (lv && (EST["us" + r.t] || (g[0] === "ca" && EST["ca" + r.t]))) || (r.t === "20Y" && g[0] !== "us");
        return '<td class="yv' + (lv ? " ylive" : "") + '"' + (r.t === "20Y" && g[0] !== "us" ? ' title="Estimate: midpoint of the GoC 10-year and long (30-year) benchmarks — the Bank of Canada publishes no 20-year benchmark; not a quoted bond"' : lv ? ' title="' + (es ? "Estimated from the delayed feed" : "Delayed live") + (g[0] === "sp" ? " · US live − Canada official close" : "") + '"' : "") + ">" + (es ? "≈" : "") + (z ? g[4](z) : "—") + "</td>"; }).join("") + "</tr>";
      return '<tbody class="yg" style="--gc:' + g[3] + '">' + main + [["d1", "1 day"], ["d7", "7 days"], ["d30", "1 month"]].map(function (q) {
        return '<tr class="ys"><th scope="row">Δ ' + q[1] + " <small>bp</small></th>" + R.map(function (r) { var z = r[g[0]]; return pill(z && z[q[0]]); }).join("") + "</tr>"; }).join("") + "</tbody>"; }).join("");
    var table = '<div class="ytw"><table class="ytx no-tx no-nf"><thead><tr><th class="yc">Tenor</th>' + R.map(function (r) { return "<th>" + r.t + "</th>"; }).join("") + "</tr></thead>" + body + "</table></div>";

    /* chart: both curves (today solid with value labels, a month ago dashed), the spread as a shaded band with its bp at every tenor */
    var W = 900, L = 60, Rr = 84, T = 26, B = 300, n = R.length, X = function (i) { return L + (n > 1 ? i * (W - L - Rr) / (n - 1) : 0); };
    var vals = []; R.forEach(function (r) { [r.us, r.ca].forEach(function (z) { if (z) { vals.push(z.v); if (z.m30 != null) vals.push(z.m30); } }); });
    var lo = Math.floor(Math.min.apply(null, vals) * 2) / 2 - 0.5, hi = Math.ceil(Math.max.apply(null, vals) * 2) / 2 + 0.25, Yv = function (v) { return T + (hi - v) / (hi - lo) * (B - T); };
    function pts(k, now) { var o = []; R.forEach(function (r, i) { var z = r[k], v = z ? (now ? z.v : z.m30) : null; if (v != null) o.push([X(i), Yv(v), v, i]); }); return o; }
    function path(P) { if (P.length < 2) return ""; var d = "M" + P[0][0].toFixed(1) + "," + P[0][1].toFixed(1);   /* gentle monotone-ish curve */
      for (var i = 1; i < P.length; i++) { var a = P[i - 1], b = P[i], cx = (a[0] + b[0]) / 2; d += " C" + cx.toFixed(1) + "," + a[1].toFixed(1) + " " + cx.toFixed(1) + "," + b[1].toFixed(1) + " " + b[0].toFixed(1) + "," + b[1].toFixed(1); } return d; }
    var U = pts("us", true), C = pts("ca", true), U0 = pts("us", false), C0 = pts("ca", false);
    var both = R.map(function (r, i) { return r.us && r.ca ? [X(i), Yv(r.us.v), Yv(r.ca.v), r.sp ? r.sp.v : null, r.t] : null; }).filter(Boolean);
    var band = both.length > 1 ? '<path d="' + path(both.map(function (p) { return [p[0], p[1]]; })) + " L" + both.slice().reverse().map(function (p) { return p[0].toFixed(1) + "," + p[2].toFixed(1); }).join(" L") + ' Z" fill="url(#ysBand)"/>' : "";
    var grid = "", step = (hi - lo) > 3 ? 1 : 0.5;
    for (var y = Math.ceil(lo / step) * step; y <= hi + 1e-9; y += step) grid += '<line x1="' + L + '" x2="' + (W - Rr) + '" y1="' + Yv(y).toFixed(1) + '" y2="' + Yv(y).toFixed(1) + '" class="ygl"/><text x="' + (L - 10) + '" y="' + (Yv(y) + 4).toFixed(1) + '" text-anchor="end" class="yax">' + y.toFixed(1) + "%</text>";
    var xt = R.map(function (r, i) { return '<line x1="' + X(i).toFixed(1) + '" x2="' + X(i).toFixed(1) + '" y1="' + T + '" y2="' + B + '" class="ygl v"/><text x="' + X(i).toFixed(1) + '" y="' + (B + 22) + '" text-anchor="middle" class="ytk">' + r.t + "</text>"; }).join("");
    var spl = both.map(function (p) { if (p[3] == null) return ""; var ym = (p[1] + p[2]) / 2;
      return '<g class="ysp"><rect x="' + (p[0] - 23).toFixed(1) + '" y="' + (ym - 11).toFixed(1) + '" width="46" height="22" rx="11"/><text x="' + p[0].toFixed(1) + '" y="' + (ym + 5).toFixed(1) + '" text-anchor="middle">' + (p[4] === "20Y" ? "≈" : "") + bpS(p[3]) + "</text></g>"; }).join("");
    function lbl(P, cl, above) { return P.map(function (p) { return '<circle cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) + '" r="4.5" fill="' + cl + '" class="ydot"/><text x="' + p[0].toFixed(1) + '" y="' + (p[1] + (above ? -13 : 24)).toFixed(1) + '" text-anchor="middle" class="yvl" fill="' + cl + '">' + (cl === "#ff6b6b" && R[p[3]] && R[p[3]].t === "20Y" ? "≈" : "") + nf(p[2], 2) + "</text>"; }).join(""); }
    function endTag(P, cl, name) { if (!P.length) return ""; var p = P[P.length - 1]; return '<text x="' + (W - Rr + 16) + '" y="' + (p[1] + 5).toFixed(1) + '" class="yend" fill="' + cl + '">' + name + "</text>"; }
    var svg = '<svg class="ysv rl-off" viewBox="0 0 ' + W + " " + (B + 52) + '" role="img" aria-label="US and Canada government yield curves, today and one month ago, with the US minus Canada spread in basis points">' +
      '<defs><linearGradient id="ysBand" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4fc3f7" stop-opacity=".22"/><stop offset="1" stop-color="#ff6b6b" stop-opacity=".22"/></linearGradient>' +
      '<filter id="ysGlow" x="-5%" y="-20%" width="110%" height="140%"><feGaussianBlur stdDeviation="3" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>' +
      grid + xt + band +
      '<path d="' + path(U0) + '" class="yl0" stroke="#4fc3f7"/><path d="' + path(C0) + '" class="yl0" stroke="#ff6b6b"/>' +
      '<path d="' + path(U) + '" class="yl1" stroke="#4fc3f7" filter="url(#ysGlow)"/><path d="' + path(C) + '" class="yl1" stroke="#ff6b6b" filter="url(#ysGlow)"/>' +
      spl + lbl(U, "#4fc3f7", true) + lbl(C, "#ff6b6b", false) + endTag(U, "#4fc3f7", "US") + endTag(C, "#ff6b6b", "Canada") +
      '<text x="14" y="' + ((T + B) / 2).toFixed(1) + '" class="yat" transform="rotate(-90 14 ' + ((T + B) / 2).toFixed(1) + ')" text-anchor="middle">Yield (%)</text>' +
      '<text x="' + ((L + W - Rr) / 2).toFixed(1) + '" y="' + (B + 46) + '" class="yat" text-anchor="middle">Tenor</text>' +
      "</svg>";
    return '<div class="dk-yt dk-yt3"><div class="yhd"><div><b>US vs Canada yields &amp; spread</b><span>' + (liveRow ? '<em class="ylv-tag">● Delayed live ' + esc(new Date(liveTs).toLocaleTimeString("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "2-digit" })) + " ET</em> US (≈ estimated tenors) · Canada and the rest: official close " + esc(last) : "Official close " + esc(last)) + " · yields in % · spread and changes in basis points · Δ 7 days and Δ 1 month compare with the last close on or before that date</span></div>" +
      '<div class="ylg"><span><i style="background:#4fc3f7"></i>United States</span><span><i style="background:#ff6b6b"></i>Canada</span><span><i class="b"></i>Spread US − CA (bp chips)</span><span><i class="d"></i>1 month ago</span></div></div>' +
      /* the Desk keeps the yields table and the curve chart (owner, Dec 16 2026); the curve spreads table lives on FX & Rates › Spread monitor */
      table + '<figure class="ych">' + svg + "</figure>" +
      '<p class="dk-gnote">US: Treasury par curve. Canada: Bank of Canada T-bills (1M–1Y) and GoC benchmarks (2Y–10Y; 30Y = long benchmark). Canada publishes no 20-year benchmark: the 20-year Canada yield and spread marked ≈ are an estimate (midpoint of the GoC 10-year and long benchmarks), not a quoted bond.</p></div>';
  }
  /* curve spreads (owner, Dec 10 2026): 2s5s, 2s10s and 2s30s for each country and the US − Canada differential, official
     closes, with the change over 1 day, 7 days and 1 month — same table style as the yields table, used on Desk and FX & Rates */
  function curveSpreadsHTML() {
    var Y = root.DATA && DATA.fx && DATA.fx.ysm, H = Y && Y.hist; if (!H || H.length < 2) return "";
    var P = [["5Y", "2s5s"], ["10Y", "2s10s"], ["30Y", "2s30s"]], DAY = 864e5, tms = function (d) { return Date.parse(d + "T12:00:00Z"); };
    function ser(c, far) { var o = []; H.forEach(function (e) { var a = c === "d" ? null : e[c]; if (c === "d") { var u = e.us || {}, k = e.ca || {}; if ([u["2Y"], u[far], k["2Y"], k[far]].every(function (v) { return v != null; })) o.push({ d: e.d, v: ((u[far] - u["2Y"]) - (k[far] - k["2Y"])) * 100 }); }
      else if (a && a["2Y"] != null && a[far] != null) o.push({ d: e.d, v: (a[far] - a["2Y"]) * 100 }); }); return o; }
    function back(S, days) { var cut = tms(S[S.length - 1].d) - days * DAY; for (var i = S.length - 2; i >= 0; i--) if (tms(S[i].d) <= cut + 3600e3) return S[i]; return null; }
    function dz(S) { if (!S.length) return null; var c = S[S.length - 1], r1 = S.length > 1 ? S[S.length - 2] : null, r7 = back(S, 7), r30 = back(S, 30);
      return { v: c.v, d: c.d, d1: r1 ? c.v - r1.v : null, d7: r7 ? c.v - r7.v : null, d30: r30 ? c.v - r30.v : null }; }
    var G = [["us", "United States", "Treasury par yield", "#4fc3f7"], ["ca", "Canada", "GoC benchmarks", "#ff6b6b"], ["d", "US − Canada", "slope differential", "#f5b041"]];
    var Z = {}, mx = 1, last = "";
    G.forEach(function (g) { Z[g[0]] = P.map(function (p) { var z = dz(ser(g[0], p[0])); if (z) { last = z.d > last ? z.d : last; ["d1", "d7", "d30"].forEach(function (q) { if (z[q] != null) mx = Math.max(mx, Math.abs(z[q])); }); } return z; }); });
    var bpS = function (x) { if (x == null || !isFinite(x)) return "—"; var r = Math.round(x); return (r > 0 ? "+" : r < 0 ? "−" : "") + Math.abs(r); };
    function pill(x) { if (x == null || !isFinite(x)) return '<td class="yd na">—</td>'; var a = Math.min(1, Math.abs(x) / mx), c = x > 0.5 ? "52,210,123" : x < -0.5 ? "255,99,99" : "143,157,179";
      return '<td class="yd"><span style="background:rgba(' + c + "," + (0.1 + a * 0.42).toFixed(2) + ");color:rgb(" + c + ')">' + bpS(x) + "</span></td>"; }
    var body = G.map(function (g) {
      return '<tbody class="yg" style="--gc:' + g[3] + '"><tr class="ym" style="--gc:' + g[3] + '"><th scope="row"><span class="yn">' + g[1] + "</span><small>" + g[2] + "</small></th>" +
        Z[g[0]].map(function (z) { return '<td class="yv">' + (z ? bpS(z.v) : "—") + "</td>"; }).join("") + "</tr>" +
        [["d1", "1 day"], ["d7", "7 days"], ["d30", "1 month"]].map(function (q) { return '<tr class="ys"><th scope="row">Δ ' + q[1] + " <small>bp</small></th>" + Z[g[0]].map(function (z) { return pill(z && z[q[0]]); }).join("") + "</tr>"; }).join("") + "</tbody>"; }).join("");
    return '<div class="yhd yhd2"><div><b>Curve spreads</b><span>basis points · long tenor − 2Y · official close ' + esc(last) + "</span></div></div>" +
      '<div class="ytw"><table class="ytx no-tx no-nf"><thead><tr><th class="yc">Spread</th>' + P.map(function (p) { return "<th>" + p[1] + "</th>"; }).join("") + "</tr></thead>" + body + "</table></div>";
  }
  root.curveSpreadsHTML = curveSpreadsHTML;
  /* session high/low from World Markets only when it quotes the same level as the desk */
  function hlw(id, last, tol) { var w = W(id); if (!w || w.low == null || w.high == null || !(w.high > w.low) || !isFinite(last) || Math.abs(w.last - last) > tol) return null; return [+w.low, +w.high]; }
  /* ---------- K · Breakouts window (owner, Dec 1 2026): fixed on Desk, refreshes with the scanner feed ---------- */
  var KF = [["all", "All"], ["index", "Indices"], ["fx", "FX"], ["watch", "Watchlist"], ["sp100", "S&P 100"]], KC = { index: "Index", fx: "FX", watch: "Watch", sp100: "S&P 100" };
  try { V.k = localStorage.getItem("desk.dk.kf") || "all"; } catch (e) { V.k = "all"; }
  /* Breakouts window (owner, Dec 2 2026): company names, not tickers (signals stored before the scanner carried names), and short signal text */
  var CO = { ADM: "Archer-Daniels-Midland", BG: "Bunge", DE: "Deere", CTVA: "Corteva", MOS: "Mosaic", NTR: "Nutrien", CF: "CF Industries", ANDE: "Andersons", INGR: "Ingredion", TSN: "Tyson Foods" };
  function trimSig(t) {
    return String(t || "")
      .replace(/\s*\([^)]*\)\s*$/, "")                                             /* the level is in the tooltip and the price column */
      .replace(/(\d+)-day (EMA|MA) crossed (above|below) the (\d+)-day (EMA|MA)/i, function (_, a, k, dir, b) { return a + "/" + b + " " + k + " cross " + (dir === "above" ? "up" : "down"); })
      .replace(/^Closed (above|below) its (\d+)-day (EMA|MA)/i, function (_, dir, n, k) { return "Close " + (dir === "above" ? ">" : "<") + " " + n + "D " + k; })
      .replace(/^(Crossed|Broke|Moved) (above|below) its (\d+)-day (EMA|MA)/i, function (_, v, dir, n, k) { return (dir === "above" ? "Above " : "Below ") + n + "D " + k; })
      .replace(/(\d+)-day/g, "$1D").replace(/\b52-week\b/g, "52W").replace(/\bprevious\b/gi, "prev").replace(/\bsession\b/gi, "sess");
  }
  var KSEEN = {}, KSEEN0 = false;
  function qK() {
    var D = root.BREAKOUTS && BREAKOUTS.data ? BREAKOUTS.data() : null, E = D && D.events ? D.events : null;
    var et = function (t) { return new Date(t).toLocaleTimeString("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "2-digit" }); };
    var head = '<header><h3>Breakouts <small>' + (D && D.session ? "session " + esc(D.session) + " · " : "") + (E ? E.length + (E.length >= 600 ? "+" : "") + " signals" : "loading") +
      (D && D.updated_at ? " · scan " + et(Date.parse(D.updated_at)) + ' ET <i class="dk-kn">next ' + et(Math.ceil((Date.now() - 120000) / 300000) * 300000 + 120000) + "</i>" : "") + "</small></h3>" +
      '<span class="dk-kf" role="group" aria-label="Breakouts filter">' + KF.map(function (f) { return '<button type="button" class="u-no" data-dkkf="' + f[0] + '" aria-pressed="' + (V.k === f[0]) + '">' + f[1] + "</button>"; }).join("") + "</span>" +
      '<button type="button" class="dk-l u-no" data-dkbk="1">Open scanner ↗</button></header>';
    if (!E) return '<section class="dk-q dk-k">' + head + '<p class="note" style="padding:10px 12px">Waiting for the breakout scanner feed.</p></section>';
    var R = E.filter(function (x) { return V.k === "all" || x.c === V.k; }).slice().sort(function (a, b) { return Date.parse(b.t) - Date.parse(a.t); }).slice(0, 60), now = Date.now();
    /* signals that arrive while the Desk is open slide in and glow for a minute (owner, Dec 17 2026: "not creating there and updates") */
    var first = !KSEEN0; E.forEach(function (x) { var id = x.id || (x.s + x.t + x.txt); if (!KSEEN[id]) KSEEN[id] = first ? 1 : now; }); KSEEN0 = true;
    var rows = R.map(function (x) { var t = Date.parse(x.t), fid = x.id || (x.s + x.t + x.txt), fr = KSEEN[fid] > 1 && now - KSEEN[fid] < 60000, d = x.dir > 0 ? "up" : x.dir < 0 ? "dn" : "", nm = x.n && x.n !== x.s ? x.n : (CO[x.s] || x.n || x.s);
      return '<tr' + (now - t < 9e5 || fr ? ' class="' + (now - t < 9e5 ? "nw" : "") + (fr ? " fr" : "") + '"' : "") + '><td class="m">' + et(t) + '</td><td title="' + esc(nm + (x.s && !/^\^|=X$|-Y\./.test(x.s) ? " · " + x.s : "")) + '"><b>' + esc(nm) + '</b></td><td class="c"><span class="dk-kc">' + esc(KC[x.c] || x.c || "") + '</span></td><td class="tx ' + d + '" title="' + esc(x.txt) + '">' + (x.dir > 0 ? "▲ " : x.dir < 0 ? "▼ " : "") + esc(trimSig(x.txt)) +
        '</td><td class="r m">' + (x.px != null ? nf(x.px, x.px < 20 ? 4 : 2) : "—") + '</td><td class="r m ' + cls(x.pct) + '">' + (x.pct != null ? sg(x.pct, 2, "%") : "—") + "</td></tr>"; }).join("");
    return '<section class="dk-q dk-k">' + head + '<div class="dk-kw"><table class="dk-kt no-tx no-nf"><colgroup><col style="width:112px"><col style="width:18%"><col class="c" style="width:86px"><col><col style="width:110px"><col style="width:90px"></colgroup>' +
      '<thead><tr><th>Time ET</th><th>Market</th><th class="c">Class</th><th>Signal</th><th class="r">Price</th><th class="r">Day %</th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="6">No signals in this filter for the session.</td></tr>') + "</tbody></table></div></section>";
  }
  /* ---------- Desk as category sections of glass tiles (owner, Dec 1 2026) ----------
     Grains → US indices → Energy → Metals → FX → Bonds & curves → Breakouts. One tile per market: name (opens its page or chart),
     session state, price · change · session range; a click on the tile cycles price → returns → averages where history exists. */
  /* signal strips (owner, Dec 15 2026, design E): every card shows 1D / 1W / 1M returns and where the price sits against its
     EMA 9 / 20 / 50 / 200 — green above (or a gain), red below (or a loss), deeper for bigger gaps; nothing rotates.
     Source: the World Markets series for that market (Yahoo, daily closes; EMAs computed server-side), compared with that same
     series' last price so the two always match. A market without that history shows no strip. */
  function tint(p, full) { if (p == null || !isFinite(p)) return ""; if (Math.abs(p) < 0.1) return ' class="n"'; var a = Math.min(1, Math.abs(p) / full); return ' class="' + (p >= 0 ? "g" : "r") + '" style="--sa:' + (0.05 + 0.13 * a).toFixed(2) + '"'; }
  /* a click on any EMA row flips every EMA row on the Desk between "% from the EMA" and the EMA price level (owner, Dec 15 2026) */
  var EM = false; try { EM = localStorage.getItem("desk.dk.ema") === "px"; } catch (e) {}
  function lvl(v, dec) { var a = Math.abs(v); return a >= 1e6 ? nf(v / 1e6, 2) + "M" : a >= 1000 ? nf(v, 0).replace(/,/g, "") : nf(v, a >= 100 ? 1 : Math.min(dec, 4)); }
  function strips(wid, pc) {
    var w = wid && W(wid); if (!w || w.last == null) return "";
    var p1 = pc != null && pc !== "" && isFinite(num(pc)) ? num(pc) : w.pct;   /* 1D = the card's own change, so the two never disagree */
    var s = w.spark || [], ret = function (n) { var a = s.length > n ? +s[s.length - 1 - n] : null; return a ? (w.last / a - 1) * 100 : null; };
    var r = [["1D", p1, 2], ["1W", ret(5), 5], ["1M", ret(21), 10]], E = w.ma && w.ma.ema || {};
    var rs = r.filter(function (x) { return x[1] != null && isFinite(x[1]); });
    var es = ["9", "20", "50", "200"].filter(function (n) { return E[n] > 0; });
    if (!rs.length && !es.length) return "";
    return '<div class="dk-sg">' + (rs.length ? '<div class="dk-sr">' + r.map(function (x) { return "<span" + tint(x[1], x[2]) + ' title="' + x[0] + ' return">' + "<small>" + x[0] + "</small>" + sg(x[1], 2, "%") + "</span>"; }).join("") + "</div>" : "") +
      (es.length ? '<div class="dk-se' + (EM ? " px" : "") + '" role="button" tabindex="0">' + es.map(function (n) { var gr = /^(corn|soy|wheat|oats)$/.test(wid), lv = E[n] * (gr ? 0.01 : 1), dc = w.dec != null && !gr ? w.dec : 4, d = (w.last / E[n] - 1) * 100; return "<span" + tint(d, 6) + ' title="EMA ' + n + " " + nf(lv, dc) + " · price " + (d >= 0 ? "above" : "below") + " by " + nf(Math.abs(d), 2) + "% · click to show " + (EM ? "% from the EMA" : "EMA price levels") + '"><small>EMA ' + n + "</small>" + (EM ? lvl(lv, dc) : sg(d, 1, "%")) + "</span>"; }).join("") + "</div>" : "") + "</div>";
  }
  function card(o) {
    var k = null, dir = o.up || (/^[−-]/.test(o.ab || o.pc || "") ? -1 : /^\+/.test(o.ab || o.pc || "") ? 1 : 0);   /* the tile wears its move: green up, red down, blue unchanged */
    /* hierarchy (owner, Dec 17 2026 review): price first, percent second, everything else quiet */
    var price = '<b class="dk-v">' + o.v + '</b><span class="dk-d ' + cls(o.up) + '">' + (o.ab ? arrow(o.ab) + '<span class="dk-ab">' + esc(o.ab) + "</span>" : "") + (o.pc ? ' <b class="dk-pc">' + esc(o.pc) + "</b>" : "") + "</span>" + (o.extra || "") + (o.hl ? range(o.hl[0], o.hl[1], o.hlv != null ? o.hlv : num(o.v), o.d) : "");
    var nm = o.ch ? '<button type="button" class="dk-t u-no" data-dkch="' + o.ch + '" title="Open the price chart">' + esc(o.lab) + " ↗</button>" : '<button type="button" class="dk-t u-no" data-dkgo="' + esc(o.go) + '" title="Open its page">' + esc(o.lab) + " ↗</button>";
    var qk = o.qk || o.k || "";
    return '<div class="dk-c dk-gc ' + (dir > 0 ? "t-up" : dir < 0 ? "t-dn" : "t-fl") + (k ? " dk-rm" : "") + (o.cls ? " " + o.cls : "") + '"' + (qk && o.v ? ' data-qk="' + esc(qk) + '"' : "") + (k ? ' data-dkm="' + k + '" role="button" tabindex="0"' : "") + ' title="' + esc((o.tip || o.lab) + (k ? " · click: price → returns → averages" : "")) + '">' +
      '<div class="dk-h">' + nm + st(o.sty) + "</div>" + (o.sub || "") + price + strips(o.wid || (o.qk && /^w:/.test(o.qk) ? o.qk.slice(2) : null), o.spc !== undefined ? o.spc : o.pc) + tsl(o) + "</div>";
  }
  /* quote time + how old the value is (owner, Dec 1 2026): "as of 10:47 PM ET (15m delay)"; closed markets say so instead of a delay.
     The text is filled by fillTs() so the minute count moves without repainting the tiles. */
  function tsl(o) { var ts = o.ts, t0 = o.k && T(o.k), fk = o.fk || (t0 && t0.getAttribute("data-fk")) || "";
    if (!ts && t0) ts = t0.getAttribute("data-ts");
    if (!ts && o.ak) { var A = root.DATA && DATA.meta && DATA.meta.asof || {}; ts = A[o.ak]; }
    if (!ts && o.k) { var wv = W(o.k); ts = wv && wv.ts; } var t = ts ? Date.parse(ts) : NaN; if (!isFinite(t)) return "";
    return '<small class="dk-ts" data-dkts="' + t + '" data-dkty="' + esc(o.tsty || o.sty || "") + '" data-dkfk="' + esc(fk) + '"></small>'; }
  function tsTxt(t, ty, fk) { var now = Date.now(), dn = function (x) { return new Date(x).toLocaleDateString("en-CA", { timeZone: "America/New_York" }); };
    var hm = new Date(t).toLocaleTimeString("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "2-digit" }) + " ET",
      at = dn(t) === dn(now) ? hm : new Date(t).toLocaleDateString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric" }) + ", " + hm;
    var open = root.MKT && MKT[ty] ? !!MKT[ty](now) : null, m = Math.max(0, Math.round((now - t) / 60000));
    if (fk === "daily") return at + " (daily close)";
    if (fk === "fxlive") { var L = root.DESK_LIVE && DESK_LIVE.fxLive ? DESK_LIVE.fxLive() : null;   /* USD/CAD: the browser's own feed */
      if (L && L.at > t) { t = L.at; hm = new Date(t).toLocaleTimeString("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "2-digit" }) + " ET"; at = dn(t) === dn(now) ? hm : new Date(t).toLocaleDateString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric" }) + ", " + hm; m = Math.max(0, Math.round((now - t) / 60000)); }
      if (L && L.live) return at + " (live)"; }
    if (open === false) return at + " (closed)";
    return at + " (" + (m < 1 ? "<1m" : m < 60 ? m + "m" : Math.floor(m / 60) + "h " + ("0" + m % 60).slice(-2) + "m") + " delay)"; }
  function fillTs() { [].forEach.call(P.querySelectorAll("[data-dkts]"), function (e) { var v = tsTxt(+e.getAttribute("data-dkts"), e.getAttribute("data-dkty"), e.getAttribute("data-dkfk")); if (e.textContent !== v) e.textContent = v; }); }
  function sec(id, title, link, body, head) { return '<section class="dk-q dk-sec dk-' + id + '"><header><h3>' + title + "</h3>" + (head || "") + (link || "") + '</header><div class="dk-tiles">' + body + "</div></section>"; }
  function tk(k, lab, wid, d, sty, go) { var x = rd(T(k)); if (!x) return ""; var lv = num(x.v), w = wid ? W(wid) : null, hl = w && w.low != null && w.high > w.low && Math.abs(w.last - lv) / lv < 0.003 ? [w.low, w.high] : null;
    return card({ k: k, wid: wid, lab: lab || x.n, ch: go ? null : k, go: go, sty: sty, v: esc(x.v), ab: x.ab, pc: x.pc, up: x.up, hl: hl, d: d, tip: x.tip }); }
  function tw(id, lab, d, sty, go, sc, pre) { var w = W(id); if (!w || w.last == null) return ""; sc = sc || 1; pre = pre || "";
    /* Yahoo's front-month series moved to the next contract: World Markets already measures the change against that contract's
       own previous close, so the change is valid — the card just says the month changed (Dec 17 2026) */
    var rl = /contract roll/.test(w.quality || "");
    return card({ qk: "w:" + id, lab: lab, go: go || "world", sty: sty, v: pre + nf(w.last * sc, d), ab: w.chg != null ? sg(w.chg * sc, d) : "", pc: w.pct != null ? sg(w.pct, 2, "%") : "", up: w.pct > 0 ? 1 : w.pct < 0 ? -1 : 0,
      extra: rl ? '<span class="dk-ba" title="Change vs the new contract\'s own previous close">Rolled to the next contract</span>' : "",
      hl: w.high > w.low ? [w.low * sc, w.high * sc] : null, d: d, ts: w.ts, fk: w.quality === "eod" ? "daily" : "", tip: w.name + " · " + (w.unit || w.ccy || "") + (sc !== 1 ? " (shown in $/bu)" : "") + " · " + (w.quick ? w.provider : "World Markets") + (w.quality && w.quality !== "delayed" ? " · " + w.quality : "") }); }
  function sGrains() {
    if (GX) return qB().replace('class="dk-q dk-b', 'class="dk-q dk-sec dk-gr7 dk-b');
    var D = root.DATA && DATA.grains || {}, nu = nextUSDA(), GM = root.GRAIN_MONTHS && GRAIN_MONTHS.months;
    var head = '<span class="dk-tg" role="group" aria-label="Grains view"><button type="button" class="u-no" data-dkg7="0" aria-pressed="true">Front only</button><button type="button" class="u-no" data-dkg7="1" aria-pressed="false">Expand 7M ▾</button></span>' +
      (nu ? '<span class="dk-nx" title="' + esc(nu.lb) + '"><span class="key-pill">★ Key</span> Next USDA: <b>' + esc(nu.lb.replace(/^USDA\s*/i, "")) + '</b> <span data-dkcd="' + nu.t + '">' + cd(nu.t) + "</span></span>" : "");
    var body = GR.map(function (q) { var x = rd(T(q[0])), w = W(q[1]), g = D[q[0]] || {}, L = GM ? GM(q[0]) : [], front = (g.roll && g.roll[0] && g.roll[0].contract) || (L[0] && L[0].c) || "";
      if (!x) return ""; var last = num(x.v), same = w && w.last != null && Math.abs(w.last / 100 - last) < 0.0026, hl = same && w.low != null ? [w.low / 100, w.high / 100] : null;
      return card({ k: q[0], wid: q[1], lab: q[2], go: q[0], sty: "grain", v: esc(x.v), ab: x.ab, pc: x.pc, up: x.up, hl: hl, d: 4, tip: x.tip,
        sub: '<button type="button" class="dk-cc u-no" data-dkct="' + q[0] + '" title="' + esc(front) + ' — prices &amp; options chain">' + esc(front) + (x.mo ? " <small>" + esc(x.mo) + "</small>" : "") + "</button>" }); }).join("");
    body += tw("soymeal", "Soybean meal", 1, "grain", "world", 1, "$") + tw("soyoil", "Soybean oil ¢/lb", 2, "grain") + tw("oats", "Oats", 4, "grain", "world", 0.01);
    return sec("grs", 'Grains &amp; Oilseeds <small>front month</small>', "", body, head);
  }
  /* ---------- US index tiles across the sessions (owner spec, Dec 17 2026) ----------
     Regular session (NYSE open): the cash index, change vs the previous official close.
     Outside it the headline becomes the futures-implied opening level: the active futures contract (ES / NQ / YM / RTY) minus the
     futures-minus-cash basis observed at the last 4:00 pm close (world.json "basis", from the two 5-min bars ending 4:00 pm).
     That basis is carried unchanged as the fair-value adjustment. Without a basis from that same close (missing bars, a roll since,
     an implausible gap) the tile shows the futures price itself, labelled FUTURES-IMPLIED LEVEL, with the futures' own change —
     never an extrapolated cash level. States: after close → INDICATIVE OPEN; overnight futures session → INDICATIVE OPEN plus the
     overnight move and range; 4:00–9:30 am → PRE-MARKET INDICATIVE OPEN; the open switches back to the live index. */
  var IXP = [["spx", "spx", "S&P 500", "es", "ES"], [null, "ndx", "Nasdaq 100", "nq", "NQ"], ["dji", "dji", "Dow Jones", "ym", "YM"], [null, "rut", "Russell 2000", "rty", "RTY"]];
  function ixState(now) {
    var M = root.MKT; if (!M || !M.us) return null;
    if (M.us(now)) return "regular";
    if (M.usSess && M.usSess(now) === "pre") return "pre";
    if (M.fut && M.fut(now)) { var p = M.et(now); if (p.m >= 1080 || p.m < 240 || !/^(Mon|Tue|Wed|Thu|Fri)$/.test(p.wd)) return "overnight"; }
    return "after";
  }
  function futCode(rc, now) {   /* active quarterly contract: rolls 8 days before expiry (third Friday of Mar / Jun / Sep / Dec) */
    var d = new Date(now), y = d.getUTCFullYear(), MN = ["Mar", "Jun", "Sep", "Dec"];
    for (var yy = y; yy <= y + 1; yy++) for (var q = 0; q < 4; q++) { var m = q * 3 + 2, f = new Date(Date.UTC(yy, m, 1, 12)), add = (5 - f.getUTCDay() + 7) % 7, ex = new Date(Date.UTC(yy, m, 1 + add + 14, 12));
      if (ex.getTime() - 8 * 864e5 > now) return { code: rc + "HMUZ"[q] + String(yy).slice(2), mon: MN[q] + " '" + String(yy).slice(2), exp: ex.toLocaleDateString("en-US", { timeZone: "UTC", month: "short", day: "numeric", year: "numeric" }) }; }
    return null;
  }
  function etHM(t) { return new Date(t).toLocaleTimeString("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "2-digit" }); }
  function ixCard(q, now, stt) {
    var x = q[0] ? rd(T(q[0])) : null, c = W(q[1]);
    if (!x && c && c.last != null) x = { v: nf(c.last, 2), ab: c.chg != null ? sg(c.chg, 2) : "", pc: c.pct != null ? sg(c.pct, 2, "%") : "", up: c.pct > 0 ? 1 : c.pct < 0 ? -1 : 0, tip: c.name + " · " + (c.provider || "World Markets") };
    if (!x) return "";
    var base = { k: q[0] || q[1], wid: q[1], lab: q[2], go: q[0] || "spx", sty: "us", v: esc(x.v), ab: x.ab, pc: x.pc, up: x.up, hl: c && c.session_date && c.low != null ? [+c.low, +c.high] : null, d: 2, ts: !q[0] && c ? c.ts : null, tip: x.tip };
    var f = W(q[3]);
    if (stt === "regular" || !stt || !c || !f || f.last == null) return card(base);
    var D = root.WORLD && WORLD._data ? WORLD._data() : null, B = D && D.basis && D.basis[q[1]], close = +c.last, fc = futCode(q[4], now);
    var ok = B && B.date === c.session_date && close > 0 && Math.abs(B.basis / close) < 0.03 && isFinite(+B.basis);
    var fTs = Date.parse(f.ts), fDl = isFinite(fTs) ? Math.round((now - fTs) / 60000) : null;
    var fOpen = root.MKT && MKT.fut ? MKT.fut(now) : true, stale = fOpen && fDl != null && fDl > 30, dtx = fDl == null ? "" : fDl >= 60 ? Math.floor(fDl / 60) + "h " + (fDl % 60) + "m" : fDl + "m";
    var ref = '<span class="ix-l"><i>Reference</i>' + (fc ? fc.code + " · " + fc.mon + " · exp " + fc.exp : q[4] + " futures") + " · " + nf(f.last, 2) + (isFinite(fTs) ? " · " + etHM(fTs) + " ET" + (fDl != null && fDl >= 1 ? (stale ? " · STALE, " + dtx + " old" : fOpen ? " (" + dtx + " delay)" : " · futures closed") : "") : "") + "</span>";
    var prevL = '<span class="ix-l"><i>Previous close</i>' + nf(close, 2) + " · " + (c.session_date ? new Date(c.session_date + "T12:00:00Z").toLocaleDateString("en-US", { timeZone: "UTC", month: "short", day: "numeric" }) : "") + " · official cash close</span>";
    var o = {}; for (var kk in base) o[kk] = base[kk];
    o.cls = "ix-ind"; o.hlv = close; o.tsty = "fut";   /* footer: the futures quote time and its delay */ o.spc = c.pct != null ? sg(c.pct, 2, "%") : ""; o.ts = f.ts; o.k = null; o.qk = "ix:" + q[1];
    if (ok) {
      var ind = f.last - B.basis, ch = ind - close, pc = ch / close * 100;
      o.v = nf(ind, 2); o.ab = sg(ch, 2); o.pc = sg(pc, 2, "%"); o.up = ch > 0 ? 1 : ch < 0 ? -1 : 0;
      var lab = stt === "pre" ? "PRE-MARKET INDICATIVE OPEN" : "INDICATIVE OPEN", on = "";
      if (stt === "overnight") { var mv = f.last - B.fut_at_close, mp = mv / B.fut_at_close * 100, nh = f.session_date > B.date && f.high != null && f.low != null;
        on = '<span class="ix-l"><i>Overnight futures</i>' + nf(f.last, 2) + ' <b class="' + cls(mv) + '">' + sg(mv, 2) + " (" + sg(mp, 2, "%") + ")</b> since the cash close" + (nh ? " · O/N H " + nf(f.high, 2) + " / L " + nf(f.low, 2) : "") + "</span>"; }
      o.sub = '<span class="ix-b' + (stale ? " ix-w" : "") + '">' + lab + (stale ? " · STALE" : "") + "</span>";
      o.extra = '<div class="ix-x">' + on + prevL + ref + '<span class="ix-l ix-n"><i>Fair value</i>basis at the ' + etHM(Date.parse(B.at)) + " close " + sg(B.basis, 2) + " (" + q[4] + " − cash), carried unchanged</span></div>";
      o.tip = q[2] + " · " + lab.toLowerCase() + " = " + (fc ? fc.code : q[4]) + " " + nf(f.last, 2) + " − basis " + nf(B.basis, 2) + " observed at the " + B.date + " 4:00 pm close (" + B.src + "). Change vs the previous official cash close " + nf(close, 2) + ".";
    } else {
      o.v = nf(f.last, 2); o.ab = f.chg != null ? sg(f.chg, 2) : ""; o.pc = f.pct != null ? sg(f.pct, 2, "%") : ""; o.up = f.pct > 0 ? 1 : f.pct < 0 ? -1 : 0;
      o.sub = '<span class="ix-b ix-w">FUTURES-IMPLIED LEVEL</span>';
      o.extra = '<div class="ix-x">' + prevL + ref + '<span class="ix-l ix-n"><i>Note</i>no basis from the last close — this is the futures price and its own change, not an indicative cash open</span></div>';
      o.tip = q[2] + " · unadjusted " + (fc ? fc.code : q[4]) + " futures price; change vs the futures' previous settle.";
    }
    return card(o);
  }
  function sIdx() {
    var now = Date.now(), stt = ixState(now);
    var ix = IXP.map(function (q) { return ixCard(q, now, stt); }).join("");
    var vq = USM.filter(function (q) { return q[1] === "vix"; })[0], vix = "";
    if (vq) { var x = vq[0] ? rd(T(vq[0])) : null, w = W(vq[1]);
      if (!x && w && w.last != null) x = { v: nf(w.last, 2), ab: w.chg != null ? sg(w.chg, 2) : "", pc: w.pct != null ? sg(w.pct, 2, "%") : "", up: w.pct > 0 ? 1 : w.pct < 0 ? -1 : 0, tip: w.name + " · " + (w.provider || "World Markets") };
      /* VIX: the index's latest value only. VIX futures are a different contract and are not used as a forecast of the VIX open;
         the desk has no VIX futures feed, so none are shown. */
      if (x) vix = card({ k: vq[0] || vq[1], wid: vq[1], lab: vq[2], go: vq[0] || "spx", sty: "us", v: esc(x.v), ab: x.ab, pc: x.pc, up: x.up, hl: w && w.session_date && w.low != null ? [+w.low, +w.high] : null, d: 2, ts: !vq[0] && w ? w.ts : null,
        sub: stt && stt !== "regular" ? '<span class="ix-b ix-g">LATEST INDEX VALUE</span>' : "", tip: x.tip + " · VIX index; VIX futures are not shown (no feed) and are not a forecast of the VIX open" }); }
    var body = (ix ? '<p class="dk-grp">US indices <small>' + (stt === "regular" ? "cash session · live index" : "cash closed · headline from the index futures") + "</small></p>" + ix : "") + (vix ? '<p class="dk-grp">Volatility</p>' + vix : "");
    return sec("idx", "US Indices &amp; Volatility", '<button type="button" class="dk-l u-no" data-dkgo="usx">US Markets ↗</button>', body);
  }
  function sEnergy() {
    /* propane (owner, Dec 16 2026: "not reflecting correct values"): EIA's daily Mont Belvieu spot via FRED, which EIA publishes
       about a week late. Shown as the latest daily print with its own date and the change against the print before it — not as a
       "weekly" value (the weekly series mixed a mid-week print with the prior Friday). */
    var prop = (function () { try { var S = DATA.inputs.series.propane, Pp = S.daily && S.daily.length > 1 ? S.daily : S.pts, a = Pp[Pp.length - 1], b = Pp[Pp.length - 2];
      var md = function (d) { return new Date(d + "T12:00:00Z").toLocaleDateString("en-US", { timeZone: "UTC", month: "short", day: "numeric" }); };
      var age = Math.max(0, Math.round((Date.now() - Date.parse(a[0] + "T21:00:00Z")) / 864e5));
      return card({ lab: "Propane · Mont Belvieu", go: "world", v: "$" + nf(a[1], 3), ab: b ? sg(a[1] - b[1], 3) : "", pc: b ? sg((a[1] / b[1] - 1) * 100, 2, "%") : "", up: b ? (a[1] > b[1] ? 1 : a[1] < b[1] ? -1 : 0) : 0,
        tip: S.label + " · " + S.src + " (EIA spot, $/gal) · print of " + md(a[0]) + (b ? ", change vs " + md(b[0]) : "") + " · EIA publishes about a week late",
        extra: '<span class="dk-ba">EIA spot · ' + esc(md(a[0])) + (b ? " vs " + esc(md(b[0])) : "") + " · " + age + "d old</span>" }); } catch (e) { return ""; } })();
    return sec("en", "Energy", '<button type="button" class="dk-l u-no" data-dkgo="world">World Markets ↗</button>', tk("wti", "WTI crude", "wti", 2, "fut") + tk("brent", "Brent", "brent", 2, "fut") + tw("heatoil", "Heating oil (ULSD)", 4, "fut") + tk("natgas", "Natural gas", "natgas", 3, "fut") + prop);
  }
  function sMetals() { return sec("mt", "Metals", '<button type="button" class="dk-l u-no" data-dkgo="world">World Markets ↗</button>', tk("gold", "Gold", "gold", 1, "fut") + tk("silver", "Silver", "silver", 3, "fut") + tk("platinum", "Platinum", "platinum", 1, "fut") + tw("palladium", "Palladium", 1, "fut", "world", 1, "$") + tw("copper", "Copper", 4, "fut") + tw("aluminium", "Aluminium $/t", 1, "fut") + tw("steelhrc", "Steel HRC $/st", 0, "fut") + tw("ironore", "Iron ore $/t", 2, "fut")); }
  function sFX() {
    var x = rd(T("usdcad")), w = W("usdcad"), F = root.DATA && DATA.fx && DATA.fx.feed || {};
    var cad = x ? card({ k: "usdcad", lab: "USD/CAD", go: "usdcad", sty: "fx", ak: "fx_spot", fk: "fxlive", v: esc(x.v), ab: x.ab, pc: x.pc, up: x.up, hl: w && w.low != null ? [+w.low, +w.high] : null, d: 4, tip: x.tip,
      extra: F.bid != null && F.ask != null ? '<span class="dk-ba">Bid <b>' + nf(F.bid, 5) + "</b> · Ask <b>" + nf(F.ask, 5) + "</b></span>" : "" }) : "";
    return sec("fxs", "FX", '<button type="button" class="dk-l u-no" data-dkgo="usdcad">FX &amp; Rates ↗</button>', cad + tk("dxy", "DXY", "dxy", 2, "fx", "usdcad") + tw("eurusd", "EUR/USD", 4, "fx", "fx:eurusd") + tw("usdjpy", "USD/JPY", 2, "fx", "fx:eurusd") + tw("gbpusd", "GBP/USD", 4, "fx", "fx:eurusd") + tw("audusd", "AUD/USD", 4, "fx", "fx:eurusd") + tw("usdchf", "USD/CHF", 4, "fx", "fx:eurusd") + tw("usdinr", "USD/INR", 2, "fx", "fx:eurusd"));
  }
  function sBonds() {
    var yv = function (k, i) { var t = rd(T(k)); if (!t) return null; var p = t.v.split("/"), a = t.ab.split("/"), u = function (L, x) { x = (x || "").trim(); var m = /(%|\s?bp)$/.exec((L[L.length - 1] || "").trim()); return x && m && !/(%|bp)$/.test(x) ? x + m[1] : x; }; return { v: u(p, p[i] || p[0]), ab: u(a, a[i] || a[0]), tip: t.tip }; };
    var BD = [["US 2Y", yv("ust2Y"), "us2y", "treasury", "ust2Y"], ["US 10Y", yv("ust10Y"), "us10y", "treasury", "ust10Y"], ["US 30Y", yv("ust30Y"), "us30y", "treasury", "ust30Y"],
      ["CA 2Y", yv("ca2y", 0), "ca2y", "fx:ysm", "ca2y"], ["CA 10Y", yv("ca2y", 1), "ca10y", "fx:ysm"], ["US–CA 2Y", yv("usca2y", 0), "usca2y", "fx:ysm", "usca2y"], ["US–CA 10Y", yv("usca2y", 1), "usca10y", "fx:ysm"]].map(function (r) {
      if (!r[1]) return ""; var sp = /usca/.test(r[2]), lv = num(r[1].v), hl = hlw(r[2], lv, sp ? 1.5 : 0.015), bp = /^[+−-]/.test(r[1].ab) ? r[1].ab : "";
      /* Canada's yields are the Bank of Canada's daily close: no US bond-session clock on them, a DAILY CLOSE badge, and every card
         keeps its own key so each one is labelled (owner, Dec 17 2026: "check the title of each tile") */
      var ca = /^ca|usca/.test(r[2]);
      return card({ k: r[4], qk: r[2], lab: r[0], go: r[3], sty: ca ? "" : "bond", fk: ca ? "daily" : "", ak: /^us\d/.test(r[2]) ? "yields_live" : "yields", v: esc(r[1].v), ab: bp, up: /^\+/.test(bp) ? 1 : /^[−-]/.test(bp) ? -1 : 0, hl: hl, d: sp ? 1 : 3, tip: r[1].tip || r[0] }); }).join("");
    var yt = ytab();
    return sec("bd", "Bonds &amp; Yield Curves", '<button type="button" class="dk-l u-no" data-dkgo="fx:ysm">Spread monitor ↗</button>', BD + (yt ? '<div class="dk-gc dk-gcv">' + yt + "</div>" : ""));
  }
  /* ---------- Events (owner, Dec 1 2026): the next releases with a countdown; key grain reports marked ---------- */
  /* (Dec 4) the desk's Events section moved to the ★ Events button at the top right (key-events.js) */
  function sEvents() {
    var now = Date.now(), L = [], seen = {};
    try { for (var d = 0; d < 8; d++) (EVENTS.on(now + d * 864e5) || []).forEach(function (e) {
      var lb = String(e.label || "").replace(/<[^>]+>/g, "").trim(); if (!lb || e.t == null || e.kind === "desk" || /refresh|desk data|server/i.test(lb)) return;
      var k = e.t + "|" + lb; if (seen[k]) return; seen[k] = 1; if (e.t < now - 6 * 36e5) return; L.push({ t: e.t, lb: lb, e: e }); }); } catch (x) {}
    L.sort(function (a, b) { return a.t - b.t; }); L = L.filter(function (o) { return o.t >= now - 6 * 36e5; }).slice(0, 14);
    if (!L.length) return "";
    var day = function (t) { var f = function (x) { return new Date(x).toLocaleDateString("en-US", { timeZone: "America/New_York" }); }; return f(t) === f(now) ? "Today" : f(t) === f(now + 864e5) ? "Tomorrow" : new Date(t).toLocaleDateString("en-US", { timeZone: "America/New_York", weekday: "short", month: "short", day: "numeric" }); };
    var tm = function (t) { return new Date(t).toLocaleTimeString("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "2-digit" }); };
    var last = "", rows = L.map(function (o) { var K = root.DeskCore && DeskCore.keyReport(o.e), hi = K || o.e.high || /^H/i.test(o.e.impact || ""), ad = !!o.e.allday, past = ad ? o.t + 864e5 <= now : o.t <= now, dd = day(o.t), hd = dd !== last ? '<li class="dk-evd">' + dd + "</li>" : ""; last = dd;
      return hd + '<li class="dk-ev' + (past ? " past" : "") + (hi ? " hi" : "") + '"><time>' + (ad ? "All day" : tm(o.t) + " ET") + "</time><span>" + (K ? '<span class="key-pill">★ Key</span> ' : "") + esc(o.lb) + "</span><b>" + (past ? "Released" : ad && o.t <= now ? "Today" : '<span data-dkcd="' + o.t + '">' + cd(o.t) + "</span>") + "</b></li>"; }).join("");
    return '<section class="dk-q dk-sec dk-evs"><header><h3>Events <small>next 7 days · ET</small></h3><button type="button" class="dk-l u-no" data-dkgo="events">All events ↗</button></header><ul class="dk-evl">' + rows + "</ul></section>";
  }
  /* OABA — Ontario Agri Business Association: upcoming key dates and the latest publications (owner, Dec 2 2026) */
  var lastH = "";
  function paint() {
    if (!P.classList.contains("active")) return;
    var h = '<div class="dk dk-v2"><div class="dk-main">' + sGrains() + sIdx() + sEnergy() + sMetals() + '<p class="dk-sgk"><b class="g"></b>price above the EMA · positive return <b class="r"></b>price below the EMA · negative return · deeper colour = further away / bigger move · EMAs and returns on daily closes · click any EMA row to switch every card between % from the EMA and the EMA price</p>' + sBonds() + '</div><aside class="dk-side">' + qK() + "</aside></div>";   /* Breakouts beside the feed pane (owner, Dec 1 2026); Macro Watch (predwatch-ui.js) goes above it in the old OABA card's place, and OABA dates live in Key events (owner, Dec 12 2026) */
    if (h === lastH) return; var w = P.querySelector(".dk-kw"), sc = w ? w.scrollTop : 0;
    /* live-wire style (owner, Dec 15 2026): the first paint builds the page; after that only what changed is written into the
       tiles already on screen — no full rebuild, no flicker, nothing jumps, and other modules' parts stay put */
    if (!P.firstElementChild || !lastH) P.innerHTML = h; else morphInto(P, h);
    lastH = h; fillTs(); wire(); if (root.KEYEVENTS && KEYEVENTS.fill) KEYEVENTS.fill(P); var w2 = P.querySelector(".dk-kw"); if (w2) w2.scrollTop = sc;
    if (root.SHELL && SHELL.tick) SHELL.tick();
  }
  /* (owner, Dec 17 2026: "the Desk must feel like a wire — tick-by-tick real-time streaming with instant price flashing"; the
     Desk wire strip of Dec 16 is removed.) Two layers, both real:
     1. every card whose quote changes flashes its price green / red the moment the new print lands;
     2. markets the browser stream carries tick by tick (OANDA spot / CFD via Finnhub, after the passcode) get a LIVE line under
        the price that updates and flashes on every tick: a spot proxy with its own label, never written over the contract quote. */
  var WP = {}, WT0 = 0;
  /* corn, soybeans and wheat stay on their option-month futures quotes only: the stream's CFD prices are not interchangeable with
     the contract (owner, Dec 17 2026) */
  var TSYM = {   /* index CFDs are not the cash index and not the futures: not used on the index tiles (owner spec, Dec 17 2026) */
    /* the index CFDs follow the cash indices: they drive the S&P / Nasdaq / Dow / Russell cards only. The ES / NQ / YM / RTY
       futures cards keep their own contract quotes (owner, Dec 17 2026: "Dow is duplicated, so is Nasdaq") */
    wti: "WTICO_USD", brent: "BCO_USD", natgas: "NATGAS_USD",
    gold: "XAU_USD", silver: "XAG_USD", platinum: "XPT_USD", "w:palladium": "XPD_USD", "w:copper": "XCU_USD" };
  var TNM = { CORN_USD: "corn CFD", SOYBN_USD: "soybeans CFD", WHEAT_USD: "wheat CFD", SPX500_USD: "US SPX 500 CFD", NAS100_USD: "US Nas 100 CFD", US30_USD: "US 30 CFD", US2000_USD: "US Russ 2000 CFD",
    WTICO_USD: "WTI CFD", BCO_USD: "Brent CFD", NATGAS_USD: "natural gas CFD", XAU_USD: "gold spot", XAG_USD: "silver spot", XPT_USD: "platinum spot", XPD_USD: "palladium spot", XCU_USD: "copper CFD" };
  function wire() {
    var old = doc.getElementById("dk-wire"); if (old) old.remove();
    var now = Date.now(); if (!WT0) WT0 = now;
    [].forEach.call(P.querySelectorAll(".dk-main .dk-gc[data-qk]"), function (c) {
      var k = c.getAttribute("data-qk"), v = c.querySelector(".dk-v"); if (!v || c.classList.contains("qr-rp")) return;
      var x = num(v.textContent.trim()); if (!isFinite(x)) return; var p0 = WP[k]; WP[k] = x;
      if (now - WT0 < 9000 || p0 == null || p0 === x) return;   /* the first seconds settle which feed each card shows */
      flashEl(v, x > p0);
      wash(c, x > p0);
    });
    paintTicks(true);
  }
  /* card wash: a green / red layer over the whole card that fades out (the cards' own box-shadow and pseudo-elements are locked
     by the theme, so the flash is its own child element, kept across repaints by data-ext) */
  function wash(c, up) { var w = c.querySelector(":scope > .dk-wash"); if (!w) { w = doc.createElement("i"); w.className = "dk-wash"; w.setAttribute("data-ext", "1"); w.setAttribute("aria-hidden", "true"); c.appendChild(w); }
    w.className = "dk-wash"; void w.offsetWidth; w.className = "dk-wash " + (up ? "u" : "d"); }
  function flashEl(el, up) { el.classList.remove("tk-u", "tk-d"); void el.offsetWidth; el.classList.add(up ? "tk-u" : "tk-d"); clearTimeout(el._tk); el._tk = setTimeout(function () { el.classList.remove("tk-u", "tk-d"); }, 700); }
  function tdec(p) { return p >= 1000 ? 2 : p >= 100 ? 2 : p >= 10 ? 3 : 4; }
  var TQ = {}, TRAF = 0;
  /* the card headline itself runs on the stream (owner, Dec 17 2026: "the tile is not updating but the live feed is — make the tile
     refresh tick by tick"). While ticks are fresh the big price is the live tick price, flashing on every tick; the day change is
     the contract's own change to its last quote plus the live move since that quote time (taken from the stream's own history, so
     a spot-vs-futures gap never shows up as a move). Underneath, the exchange contract quote with its delay keeps the two honest. */
  function pctOf(c) { var t = (c.querySelector(".dk-d .dk-pc") || {}).textContent || "", m = /([+−-]?[\d.,]+)%/.exec(t); return m ? parseFloat(m[1].replace(/,/g, "").replace("−", "-")) : null; }
  function tickAt(o, t) { var h = o.h || [], best = null; for (var i = 0; i < h.length; i++) { if (h[i][0] <= t + 15000) best = h[i]; else break; } return best && t - best[0] < 5 * 60000 ? best[1] : null; }
  /* live rule (owner, Dec 17 2026: "delayed prices only for grains — wherever there is a live feed show live, the rest delayed",
     after "gold shows 3719 and the next tick 3698"): a card the stream covers runs on the stream for the whole session once its
     first tick lands — headline, day change and 1D — and never falls back to the futures quote when the stream pauses (that
     switch made the price jump by the spot-futures gap). A pause shows as "PAUSED hh:mm" on the badge. The futures contract
     stays visible on its own line with its delay. Cards the stream does not cover (grains, index futures, heating oil,
     aluminium, iron ore, yields) stay on their delayed quotes. */
  var STK = {};
  function paintTicks(all) {
    var T = root.DESK_TICKS || {}, now = Date.now();
    [].forEach.call(P.querySelectorAll(".dk-main .dk-gc[data-qk]"), function (c) {
      var sy = TSYM[c.getAttribute("data-qk")], o = sy && T["OANDA:" + sy];
      var hd = c.querySelector(".dk-lvh"), ln = c.querySelector(".dk-lv"), v = c.querySelector(".dk-v");
      if (!sy || !o || !(o.p > 0) || !v) { if (hd) hd.remove(); if (ln) ln.remove(); c.classList.remove("tk-lv", "tk-lvc"); return; }
      if (!all && !TQ[sy]) return;
      STK[sy] = 1;
      var dc = ((v.textContent.split(".")[1] || "").replace(/\D/g, "")).length;   /* the contract's own decimals */
      var spot = /spot/.test(TNM[sy] || ""), stale = now - o.at > 120000;
      if (!hd) { hd = doc.createElement("div"); hd.className = "dk-lvh"; hd.setAttribute("data-ext", "1"); hd.innerHTML = '<b class="dk-lvp"></b><em class="dk-lvk"></em><span class="dk-lvx"></span>'; v.parentNode.insertBefore(hd, v); }
      if (!ln) { ln = doc.createElement("div"); ln.className = "dk-lv dk-lvf"; ln.setAttribute("data-ext", "1"); ln.innerHTML = '<span class="dk-lvs"></span>';
        var at = c.querySelector(".dk-sg") || c.querySelector("[data-dkts]"); if (at && at.parentNode === c) c.insertBefore(ln, at); else c.appendChild(ln); }
      c.classList.add("tk-lv");
      var pe = hd.querySelector(".dk-lvp"), txt = (/^\$/.test(v.textContent.trim()) ? "$" : "") + nf(o.p, dc);
      if (pe.textContent !== txt) { pe.textContent = txt; if (o.prev != null && o.prev !== o.p) { flashEl(pe, o.p > o.prev);
        if (now - (c._fw || 0) > 1200) { c._fw = now; wash(c, o.p > o.prev); } } }   /* the whole card washes green / red too, at most every 1.2 s */
      var kt = stale ? "PAUSED " + new Date(o.at).toLocaleTimeString("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "2-digit" }) : "LIVE " + (spot ? "spot" : "CFD");
      var ke = hd.querySelector(".dk-lvk"); if (ke.textContent !== kt) ke.textContent = kt; ke.classList.toggle("off", stale);
      /* day change: the contract's change to its quote time + the stream's own move since then (same-instrument move; no basis) */
      var tsE = c.querySelector("[data-dkts]"), qts = tsE ? +tsE.getAttribute("data-dkts") : NaN, pc = pctOf(c), last = num(v.textContent), x = hd.querySelector(".dk-lvx");
      var ref = isFinite(qts) ? tickAt(o, qts) : null, ok = pc != null && isFinite(last) && last > 0 && ref > 0;
      if (ok) { var mv = o.p / ref - 1, dp = ((1 + pc / 100) * (1 + mv) - 1) * 100, da = o.p - o.p / (1 + dp / 100);
        var t2 = (dp >= 0 ? "▲ +" : "▼ −") + nf(Math.abs(da), dc) + "|" + (dp >= 0 ? "+" : "−") + Math.abs(dp).toFixed(2) + "%";
        if (x._t !== t2) { x._t = t2; var pp = t2.split("|"); x.innerHTML = '<span class="dk-ab">' + pp[0] + '</span> <b class="dk-pc">' + pp[1] + "</b>"; x.className = "dk-lvx " + (dp > 0 ? "u" : dp < 0 ? "d" : ""); }
        c.classList.add("tk-lvc");
        var r1 = c.querySelector(".dk-sr > span"); if (r1) { var tx = (dp >= 0 ? "+" : "−") + Math.abs(dp).toFixed(2) + "%", vn = r1.querySelector(".nf") || (r1.lastChild && r1.lastChild.nodeType === 3 ? r1.lastChild : null);
          if (vn && vn.textContent !== tx) vn.textContent = tx; var tn = tint(dp, 2), m1 = /class="(\w)"/.exec(tn), m2 = /--sa:([\d.]+)/.exec(tn); r1.className = m1 ? m1[1] : ""; if (m2) r1.style.setProperty("--sa", m2[1]); } }
      else { if (x.innerHTML) { x.innerHTML = ""; x._t = ""; } c.classList.remove("tk-lvc"); }
      var dl = tsE ? (/\(([^)]*)\)/.exec(tsE.textContent) || [])[1] || "" : "";
      var s2 = "Futures " + v.textContent.trim() + (dl ? " · " + dl : ""), se = ln.querySelector(".dk-lvs"); if (se.textContent !== s2) se.textContent = s2;
      c.title = "Headline: tick-by-tick " + (TNM[sy] || sy) + " (OANDA via Finnhub stream), " + o.n + " ticks so far, last " + new Date(o.at).toLocaleTimeString("en-US", { timeZone: "America/New_York" }) + " ET. Day change = the futures contract's change to its last quote + the stream's own move since. The futures line shows the exchange contract and its delay; the two differ by the spot-futures basis.";
    });
    TQ = {};
  }
  root.addEventListener("desk:tick", function (e) { var s = String(e.detail.s || "").replace(/^OANDA:/, ""); TQ[s] = 1;
    if (!TRAF && P && P.classList.contains("active")) TRAF = requestAnimationFrame(function () { TRAF = 0; paintTicks(false); }); });
  /* in-place DOM update: walk the new markup beside the live page and change only differing text, attributes and nodes.
     Nodes other modules add (FX cross rates, Prediction markets, quote badges / flashes, zoom buttons) are left alone, and
     their state classes survive. */
  var FOREIGN = /(^|\s)(qr-b|qr-t|zm-|ss-)|^(fxx-rail|pw-rail)$/, KEEPCLS = /^(qr-|fl-|mo-|tk-|flash|st-off$)/;
  function foreign(n) { return n.nodeType === 1 && (n.id === "fxx-rail" || n.id === "pw-rail" || n.hasAttribute("data-ext") || FOREIGN.test(n.className && n.className.baseVal == null ? n.className : "")); }
  function morphInto(host, html) { var t = doc.createElement("div"); t.innerHTML = html; kids(host, t); }
  function kids(a, b) {
    var A = [].filter.call(a.childNodes, function (n) { return !foreign(n); }), B = [].slice.call(b.childNodes), i;
    for (i = 0; i < B.length; i++) { if (i < A.length) node(A[i], B[i]); else a.appendChild(B[i].cloneNode(true)); }
    for (; i < A.length; i++) a.removeChild(A[i]);
  }
  function node(x, y) {
    if (x.nodeType !== y.nodeType || x.nodeName !== y.nodeName) { x.parentNode.replaceChild(y.cloneNode(true), x); return; }
    if (x.nodeType === 3 || x.nodeType === 8) { if (x.nodeValue !== y.nodeValue) x.nodeValue = y.nodeValue; return; }
    if (x.nodeType !== 1) return;
    [].slice.call(x.attributes).forEach(function (at) { if (!y.hasAttribute(at.name) && at.name !== "style") x.removeAttribute(at.name); });
    [].slice.call(y.attributes).forEach(function (at) {
      if (at.name === "class" && x.getAttribute("class") !== at.value) { var keep = (x.getAttribute("class") || "").split(/\s+/).filter(function (c) { return KEEPCLS.test(c); });
        var v = at.value + (keep.length ? " " + keep.join(" ") : ""); if (x.getAttribute("class") !== v) x.setAttribute("class", v); return; }
      if (x.getAttribute(at.name) !== at.value) x.setAttribute(at.name, at.value); });
    if (x.nodeName === "svg" || x.namespaceURI === "http://www.w3.org/2000/svg") { if (x.innerHTML !== y.innerHTML) x.innerHTML = y.innerHTML; return; }
    kids(x, y);
  }
  root.addEventListener("kev:change", function () { lastH = ""; paint(); });   /* Key events card tab switch */
  function tick() { fillTs(); [].forEach.call(doc.querySelectorAll("[data-dkcd]"), function (e) { var t = +e.getAttribute("data-dkcd"), v = cd(t); if (e.textContent !== v) e.textContent = v; }); }
  P.addEventListener("click", function (e) {
    var g = e.target.closest("[data-dkgo]"); if (g) { e.stopPropagation(); if (root.SHELL) SHELL.go(g.getAttribute("data-dkgo")); return; }
    var g7 = e.target.closest("[data-dkg7]"); if (g7) { GX = g7.getAttribute("data-dkg7") === "1"; try { localStorage.setItem("desk.dk.g7", GX ? "1" : "0"); } catch (x) {} lastH = ""; paint(); return; }
    if (e.target.closest(".dk-se")) { e.stopPropagation(); EM = !EM; try { localStorage.setItem("desk.dk.ema", EM ? "px" : "pct"); } catch (x) {} lastH = ""; paint();
      [].forEach.call(P.querySelectorAll(".dk-se"), function (r) { r.classList.remove("fl-ema"); void r.offsetWidth; r.classList.add("fl-ema"); setTimeout(function () { r.classList.remove("fl-ema"); }, 600); }); return; }
    var ct = e.target.closest("[data-dkct]"); if (ct) { e.stopPropagation(); var gk = ct.getAttribute("data-dkct"), gb = doc.querySelector('#gnav .gnav-b[data-gnav="grains"]'); if (gb) gb.click(); if (root.DESK_NAV) setTimeout(function () { DESK_NAV.go(gk, "prices", "grains"); }, 60); return; }
    var kf = e.target.closest("[data-dkkf]"); if (kf) { V.k = kf.getAttribute("data-dkkf"); try { localStorage.setItem("desk.dk.kf", V.k); } catch (x) {} lastH = ""; paint(); return; }
    if (e.target.closest("[data-dkbk]")) { var bb = doc.querySelector('#gnav .gnav-b[data-gnav="breakouts"]'); if (bb) bb.click(); return; }
    var c = e.target.closest("[data-dkch]"); if (c) { var t = T(c.getAttribute("data-dkch")); if (t) t.click(); return; }
    if (e.target.closest("a")) return;
    var m = e.target.closest("[data-dkm]"); if (m) { var k = m.getAttribute("data-dkm"), n = root.SHELL && SHELL.modes ? SHELL.modes(k).n : 1; if (n > 1) { V.mode[k] = ((V.mode[k] || 0) + 1) % n; save(); lastH = ""; paint(); } }
  });
  P.addEventListener("keydown", function (e) { if ((e.key === "Enter" || e.key === " ") && e.target.matches && e.target.matches("[data-dkm],.dk-se")) { e.preventDefault(); e.target.click(); } });
  if (root.MutationObserver) new MutationObserver(function () { lastH = ""; paint(); }).observe(P, { attributes: true, attributeFilter: ["class"] });
  setInterval(paint, 3000); setInterval(tick, 1000);
  /* the same grains panel (Front only / Expand 7M) heads the Grains and Intel menus */
  doc.addEventListener("click", function (e) {
    var H = e.target.closest && e.target.closest(".dk-hero"); if (!H) return;
    var g7 = e.target.closest("[data-dkg7]"); if (g7) { GX = g7.getAttribute("data-dkg7") === "1"; try { localStorage.setItem("desk.dk.g7", GX ? "1" : "0"); } catch (x) {} lastH = ""; if (root.SHELL) SHELL.hero(); return; }
    var ct = e.target.closest("[data-dkct]"); if (ct) { e.stopPropagation(); if (root.DESK_NAV) DESK_NAV.go(ct.getAttribute("data-dkct"), "prices", "grains"); return; }
    var g = e.target.closest("[data-dkgo]"); if (g) { e.stopPropagation(); if (root.DESK_NAV) DESK_NAV.go(g.getAttribute("data-dkgo"), "overview", "grains"); return; }
    var m = e.target.closest("[data-dkm]"); if (m) { var k = m.getAttribute("data-dkm"), n = mn(k); if (n > 1) { V.mode[k] = ((V.mode[k] || 0) + 1) % n; save(); lastH = ""; if (root.SHELL) SHELL.hero(); } }
  });
  /* the Desk's quote tiles for another page (owner, Dec 10 2026: TOP 6 bank quotes "same like agri") — World Markets quotes,
     same card, same colours; the as-of line is written in place because those pages have no Desk clock */
  function strip(title, items, sty) {
    var body = items.map(function (q) { return tw(q[0], q[1], q[2] == null ? 2 : q[2], sty || "us", "world"); }).join("");
    if (!body) return "";
    return sec("ext", title, "", body).replace(/<small class="dk-ts" data-dkts="(\d+)" data-dkty="([^"]*)" data-dkfk="([^"]*)"><\/small>/g, function (m, t, ty, fk) { return '<small class="dk-ts">' + esc(tsTxt(+t, ty, fk)) + "</small>"; });
  }
  root.DESK_HOME = { paint: paint, grains: qB, strip: strip };
})(window);

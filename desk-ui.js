/* desk-ui.js — DESK, the landing screen (owner terminal brief, Nov 30 2026).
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
  function W(id) { try { var D = root.WORLD && WORLD._data(); return D && D.instruments.filter(function (x) { return x.id === id; })[0] || null; } catch (e) { return null; } }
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
  function dots(k) { var M = root.SHELL && SHELL.modes ? SHELL.modes(k) : { n: 1 }; if (M.n < 2) return ""; var m = (V.mode[k] || 0) % M.n;
    return '<span class="pp-dots">' + [0, 1, 2].slice(0, M.n).map(function (j) { return "<u" + (j === m ? ' class="on"' : "") + "></u>"; }).join("") + "</span>"; }

  /* ---------- A · US markets ---------- */
  var USM = [["spx", "spx", "S&P 500"], [null, "ndx", "Nasdaq 100"], ["dji", "dji", "Dow Jones"], ["vix", "vix", "VIX"]];
  function qA() {
    return '<section class="dk-q dk-a"><header><h3>US Markets &amp; Volatility</h3><button type="button" class="dk-l u-no" data-dkgo="spx">US Indices ↗</button></header><div class="dk-cs">' + USM.map(function (q) {
      var x = q[0] ? rd(T(q[0])) : null, w = W(q[1]);
      if (!x && w && w.last != null) x = { v: nf(w.last, 2), ab: w.chg != null ? sg(w.chg, 2) : "", pc: w.pct != null ? sg(w.pct, 2, "%") : "", up: w.pct > 0 ? 1 : w.pct < 0 ? -1 : 0, tip: w.name + " · " + (w.provider || "World Markets") };
      if (!x) return ""; var key = q[0] || q[1];
      var price = '<b class="dk-v">' + esc(x.v) + '</b><span class="dk-d ' + cls(x.up) + '">' + (x.ab ? arrow(x.ab) + esc(x.ab) : "") + (x.pc ? " (" + esc(x.pc) + ")" : "") + "</span>" +
        (w && w.session_date && w.low != null ? range(+w.low, +w.high, num(x.v), q[0] === "vix" ? 2 : 2) : "");
      return '<div class="dk-c" data-dkm="' + key + '" role="button" tabindex="0" title="' + esc(x.tip) + '"><div class="dk-h"><button type="button" class="dk-t u-no" data-dkgo="' + (q[0] || "spx") + '">' + q[2] + "</button>" + st("us") + "</div>" + modeBody(key, price) + dots(key) + "</div>";
    }).join("") + "</div></section>";
  }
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
      if (!GX) return '<tr class="dk-gr">' + "<th>" + name + "</th>" +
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
  function curves() {
    var Y = root.DATA && DATA.fx && DATA.fx.ysm, H = Y && Y.hist; if (!H || H.length < 2) return "";
    var a = H[H.length - 1], t0 = Date.parse(a.d) - 30 * 864e5, b = null; for (var i = H.length - 1; i >= 0; i--) if (Date.parse(H[i].d) <= t0) { b = H[i]; break; } if (!b) b = H[0];
    var TN = Y.tenors.filter(function (t) { return a.us[t] != null || a.ca[t] != null; }); if (TN.length < 3) return "";
    var vals = []; [a, b].forEach(function (r) { TN.forEach(function (t) { if (r.us[t] != null) vals.push(r.us[t]); if (r.ca[t] != null) vals.push(r.ca[t]); }); });
    var lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals), Wd = 300, Hh = 110, L = 30, R = 8, Tp = 8, Bm = 18, r = (hi - lo) || 1; lo -= r * .08; hi += r * .08; r = hi - lo;
    var X = function (i) { return L + i * (Wd - L - R) / (TN.length - 1); }, Yv = function (v) { return Tp + (hi - v) / r * (Hh - Tp - Bm); };
    var line = function (row, c, cl, dash) { var p = TN.map(function (t, i) { return row[c][t] == null ? null : X(i).toFixed(1) + "," + Yv(row[c][t]).toFixed(1); }).filter(Boolean); return '<polyline class="' + cl + '" points="' + p.join(" ") + '"' + (dash ? ' stroke-dasharray="4 3"' : "") + "/>"; };
    var g = ""; for (var j = 0; j <= 2; j++) { var v = lo + r * j / 2; g += '<line x1="' + L + '" x2="' + (Wd - R) + '" y1="' + Yv(v).toFixed(1) + '" y2="' + Yv(v).toFixed(1) + '" class="pp-gl"/><text x="' + (L - 4) + '" y="' + (Yv(v) + 3).toFixed(1) + '" class="pp-yl">' + v.toFixed(1) + "</text>"; }
    TN.forEach(function (t, i) { g += '<text x="' + X(i).toFixed(1) + '" y="' + (Hh - 4) + '" class="pp-xl">' + t + "</text>"; });
    return '<div class="dk-yc rl-off"><div class="dk-yh"><b>Yield curves</b><span><i class="us"></i>US <i class="ca"></i>Canada · solid ' + esc(a.d) + ' · dashed ' + esc(b.d) + '</span></div><svg viewBox="0 0 ' + Wd + " " + Hh + '" role="img" aria-label="US and Canada yield curves now and a month ago">' + g +
      line(b, "us", "yc-us", 1) + line(b, "ca", "yc-ca", 1) + line(a, "us", "yc-us") + line(a, "ca", "yc-ca") + "</svg></div>";
  }
  /* FX · bonds & rates · yield curves (owner brief, Dec 1 2026) — full width, three columns */
  function hlw(id, last, tol) { var w = W(id); if (!w || w.low == null || w.high == null || !(w.high > w.low) || !isFinite(last) || Math.abs(w.last - last) > tol) return null; return [+w.low, +w.high]; }
  function qC() {
    var x = rd(T("usdcad")), w = W("usdcad"), F = root.DATA && DATA.fx && DATA.fx.feed || {};
    var hero = x ? '<div class="dk-fx dk-c" data-dkm="usdcad" role="button" tabindex="0"><div class="dk-h"><button type="button" class="dk-t u-no" data-dkgo="usdcad">USD/CAD</button>' + st("fx") + "</div>" +
      modeBody("usdcad", '<b class="dk-v">' + esc(x.v) + '</b><span class="dk-d ' + cls(x.up) + '">' + (x.ab ? arrow(x.ab) + esc(x.ab) : "") + (x.pc ? " (" + esc(x.pc) + ")" : "") + "</span>" +
        (F.bid != null && F.ask != null ? '<span class="dk-ba">Bid <b>' + nf(F.bid, 5) + "</b> · Ask <b>" + nf(F.ask, 5) + "</b></span>" : '<span class="dk-ba" title="' + esc(F.source || "") + '">Mid quote — no dealable bid/ask on the feed</span>') +
        (w && w.low != null ? range(+w.low, +w.high, num(x.v), 4) : "")) + dots("usdcad") + "</div>" : "";
    var fx = [["dxy", null, "DXY", 2], [null, "eurusd", "EUR/USD", 4], [null, "usdjpy", "USD/JPY", 2], [null, "gbpusd", "GBP/USD", 4], [null, "usdinr", "USD/INR", 2]].map(function (q) {
      var t = q[0] ? rd(T(q[0])) : null, ww = q[1] ? W(q[1]) : W("dxy"); if (!t && !(ww && ww.last != null)) return "";
      var v = t ? t.v : nf(ww.last, q[3]), pc = t ? t.pc : ww.pct != null ? sg(ww.pct, 2, "%") : "", u = t ? t.up : ww.pct > 0 ? 1 : ww.pct < 0 ? -1 : 0, lv = t ? num(t.v) : ww.last;
      var hl = ww && ww.low != null && ww.high > ww.low && Math.abs(ww.last - lv) / lv < 0.003 ? [ww.low, ww.high] : null;
      return '<li data-dkgo="' + (q[0] || "fx:" + q[1]) + '" title="Open FX &amp; Rates"><span>' + q[2] + "</span><b>" + esc(v) + '</b><i class="' + (u > 0 ? "up" : u < 0 ? "dn" : "") + '">' + esc(pc) + "</i><em>" + (hl ? nf(hl[0], q[3]) + " – " + nf(hl[1], q[3]) : "") + "</em></li>"; }).join("");
    /* bonds: the band's own yields (pulse tiles) so the desk shows one number per instrument; session range from World Markets when it agrees */
    var yv = function (k, i) { var t = rd(T(k)); if (!t) return null; var p = t.v.split("/"), a = t.ab.split("/"), u = function (L, x) { x = (x || "").trim(); var m = /(%|\s?bp)$/.exec((L[L.length - 1] || "").trim()); return x && m && !/(%|bp)$/.test(x) ? x + m[1] : x; }; return { v: u(p, p[i] || p[0]), ab: u(a, a[i] || a[0]), tip: t.tip }; };
    var BD = [["US 2Y", yv("ust2Y"), "us2y", "treasury"], ["US 10Y", yv("ust10Y"), "us10y", "treasury"], ["US 30Y", yv("ust30Y"), "us30y", "treasury"],
      ["CA 2Y", yv("ca2y", 0), "ca2y", "ysm"], ["CA 10Y", yv("ca2y", 1), "ca10y", "ysm"], ["US–CA 2Y", yv("usca2y", 0), "usca2y", "ysm"], ["US–CA 10Y", yv("usca2y", 1), "usca10y", "ysm"]].map(function (r) {
      if (!r[1]) return ""; var lv = num(r[1].v), hl = hlw(r[2], lv, /usca/.test(r[2]) ? 1.5 : 0.015), bp = /^[+−-]/.test(r[1].ab) ? r[1].ab : "";
      return '<li data-dkgo="' + (r[3] === "treasury" ? "treasury" : "fx:ysm") + '" title="' + esc(r[1].tip || r[0]) + '"><span>' + r[0] + "</span><b>" + esc(r[1].v) + '</b><i class="' + (/^\+/.test(bp) ? "up" : /^[−-]/.test(bp) ? "dn" : "") + '">' + esc(bp) + "</i><em>" + (hl ? nf(hl[0], /usca/.test(r[2]) ? 1 : 3) + " – " + nf(hl[1], /usca/.test(r[2]) ? 1 : 3) : "") + "</em></li>"; }).join("");
    return '<section class="dk-q dk-c3"><header><h3>FX, Bonds &amp; Yield Curves</h3><button type="button" class="dk-l u-no" data-dkgo="usdcad">FX &amp; Rates ↗</button></header><div class="dk-fxw3">' + hero +
      '<div class="dk-fxr"><div class="dk-sub">FX</div><ul class="dk-fl"><li class="hd"><span></span><b>Last</b><i>Chg</i><em>Session</em></li>' + fx + "</ul></div>" +
      '<div class="dk-fxr"><div class="dk-sub">Bonds &amp; rates</div><ul class="dk-fl"><li class="hd"><span></span><b>Yield</b><i>Chg</i><em>Session</em></li>' + BD + "</ul></div>" + curves() + "</div></section>";
  }
  /* ---------- D · wire, breakouts, events ---------- */
  function evNext(n) {
    var now = Date.now(), L = [], seen = {};
    try { for (var d = 0; d < 10; d++) (EVENTS.on(now + d * 864e5) || []).forEach(function (e) { var lb = String(e.label || "").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
      if (!(e.t > now) || !lb || /refresh|on the desk|session opens|session closes|settlement|grains (open|close)|hard exit|desk rule/i.test(lb) || seen[lb + e.t]) return; seen[lb + e.t] = 1; L.push({ t: e.t, lb: lb, hi: !!e.high || e.impact === "High" }); }); } catch (e) {}
    L.sort(function (a, b) { return a.t - b.t; }); var hi = L.filter(function (e) { return e.hi; }); return (hi.length >= n ? hi : L).slice(0, n);
  }
  function qD() {
    var F = V.f, rows = "";
    if (F === "brk") { var B = root.BREAKOUTS && BREAKOUTS.data(), E = (B && B.events || []).slice().sort(function (a, b) { return a.t < b.t ? 1 : -1; }).slice(0, 14);
      rows = E.length ? E.map(function (e) { return '<li class="' + (e.dir > 0 ? "up" : "dn") + '"><time>' + hm(e.t) + "</time><b>" + esc(BREAKOUTS.name ? BREAKOUTS.name(e) : e.n) + "</b><span>" + esc(String(e.txt).replace(/ — provisional until the close/, " (provisional)")) + "</span></li>"; }).join("") : '<li class="none">No breakout events yet today.</li>'; }
    else if (F === "ev") { rows = evNext(10).map(function (e) { return '<li class="' + (e.hi ? "hi" : "") + '"><time>' + new Date(e.t).toLocaleString("en-US", { weekday: "short", hour: "numeric", minute: "2-digit" }) + '</time><b data-dkcd="' + e.t + '">' + cd(e.t) + "</b><span>" + esc(e.lb) + "</span></li>"; }).join("") || '<li class="none">Nothing scheduled in the loaded calendar.</li>'; }
    else { var FR = root.FEEDRAIL, L = FR && FR.feed ? FR.feed() : [];
      if (F === "agri") L = L.filter(function (m) { var t = FR.tagsOf(m); return t.corn || t.wheat || t.soybeans; });
      L = L.filter(function (m) { return m.t <= Date.now() + 6e4; }).sort(function (a, b) { return b.t - a.t; }).slice(0, 14);
      rows = L.length ? L.map(function (m) { var it = FR.itemOf(m); return '<li><time>' + hm(m.t) + "</time><b>" + esc(it.src) + "</b><span>" + (it.url ? '<a href="' + esc(it.url) + '" target="_blank" rel="noopener">' + esc(it.txt) + "</a>" : esc(it.txt)) + "</span></li>"; }).join("") : '<li class="none">No items in the feed yet.</li>'; }
    var nx = evNext(3);
    return '<section class="dk-q dk-d"><header><h3>Live Wire, Breakouts &amp; Events</h3><span class="dk-pills" role="group" aria-label="Filter">' + [["all", "All"], ["agri", "Agri intel"], ["brk", "Breakouts"], ["ev", "Events"]].map(function (x) {
        return '<button type="button" class="u-no" data-dkf="' + x[0] + '" aria-pressed="' + (F === x[0]) + '">' + x[1] + "</button>"; }).join("") + "</span></header>" +
      '<ul class="dk-w">' + rows + "</ul>" + (nx.length && F !== "ev" ? '<div class="dk-ne"><b>Next high-impact</b>' + nx.map(function (e) { return '<div><span data-dkcd="' + e.t + '">' + cd(e.t) + "</span><i>" + esc(e.lb) + "</i></div>"; }).join("") + "</div>" : "") + "</section>";
  }
  /* ---------- secondary strip: energy · metals ---------- */
  /* energy & metals: full-width strip, price · change · session range; propane is FRED's weekly Mont Belvieu spot (dated) */
  function strip() {
    var item = function (lab, v, chg, pc, up, hl, d, tip, ch) { return '<button type="button" class="dk-si u-no"' + (ch ? ' data-dkch="' + ch + '"' : ' data-dkgo="world"') + ' title="' + esc(tip) + '"><span>' + esc(lab) + "</span><b>" + v + '</b><i class="' + (up > 0 ? "up" : up < 0 ? "dn" : "") + '">' + (chg ? esc(chg) + " " : "") + (pc ? "(" + esc(pc) + ")" : "") + "</i>" + (hl ? range(hl[0], hl[1], num(v), d) : "") + "</button>"; };
    var tile = function (k, lab, wid, d) { var x = rd(T(k)); if (!x) return ""; var lv = num(x.v), hl = wid ? (function () { var w = W(wid); return w && w.low != null && w.high > w.low && Math.abs(w.last - lv) / lv < 0.003 ? [w.low, w.high] : null; })() : null;
      return item(lab || x.n, esc(x.v), x.ab, x.pc, x.up, hl, d, x.tip + " — click for the price chart", k); };
    var wld = function (id, lab, d) { var w = W(id); if (!w || w.last == null) return ""; return item(lab, nf(w.last, d), w.chg != null ? sg(w.chg, d) : "", w.pct != null ? sg(w.pct, 2, "%") : "", w.pct > 0 ? 1 : w.pct < 0 ? -1 : 0, w.high > w.low ? [w.low, w.high] : null, d, w.name + " · World Markets", null); };
    var prop = (function () { try { var S = DATA.inputs.series.propane, P = S.pts, a = P[P.length - 1], b = P[P.length - 2]; return item("Propane (wkly)", "$" + nf(a[1], 3), b ? sg(a[1] - b[1], 3) : "", b ? sg((a[1] / b[1] - 1) * 100, 2, "%") : "", b ? (a[1] > b[1] ? 1 : a[1] < b[1] ? -1 : 0) : 0, null, 3, S.label + " · " + S.src + " · week of " + a[0] + " (weekly, not live)", null); } catch (e) { return ""; } })();
    return '<section class="dk-s"><div class="dk-sg"><b>Energy</b>' + tile("wti", "WTI crude", "wti", 2) + tile("brent", "Brent", "brent", 2) + wld("heatoil", "Diesel (ULSD)", 4) + tile("natgas", "Natural gas", "natgas", 3) + prop + "</div>" +
      '<div class="dk-sg"><b>Metals</b>' + tile("gold", "Gold", "gold", 1) + tile("silver", "Silver", "silver", 3) + wld("copper", "Copper", 4) + tile("platinum", "Platinum", "platinum", 1) + "</div></section>";
  }
  /* ---------- K · Breakouts window (owner, Dec 1 2026): fixed on Desk, refreshes with the scanner feed ---------- */
  var KF = [["all", "All"], ["index", "Indices"], ["fx", "FX"], ["watch", "Watchlist"], ["sp100", "S&P 100"]], KC = { index: "Index", fx: "FX", watch: "Watch", sp100: "S&P 100" };
  try { V.k = localStorage.getItem("desk.dk.kf") || "all"; } catch (e) { V.k = "all"; }
  function qK() {
    var D = root.BREAKOUTS && BREAKOUTS.data ? BREAKOUTS.data() : null, E = D && D.events ? D.events : null;
    var et = function (t) { return new Date(t).toLocaleTimeString("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "2-digit" }); };
    var head = '<header><h3>Breakouts <small>' + (D && D.session ? "session " + esc(D.session) + " · " : "") + (E ? E.length + (E.length >= 600 ? "+" : "") + " signals" : "loading") + "</small></h3>" +
      '<span class="dk-kf" role="group" aria-label="Breakouts filter">' + KF.map(function (f) { return '<button type="button" class="u-no" data-dkkf="' + f[0] + '" aria-pressed="' + (V.k === f[0]) + '">' + f[1] + "</button>"; }).join("") + "</span>" +
      '<button type="button" class="dk-l u-no" data-dkbk="1">Open scanner ↗</button></header>';
    if (!E) return '<section class="dk-q dk-k">' + head + '<p class="note" style="padding:10px 12px">Waiting for the breakout scanner feed.</p></section>';
    var R = E.filter(function (x) { return V.k === "all" || x.c === V.k; }).slice().sort(function (a, b) { return Date.parse(b.t) - Date.parse(a.t); }).slice(0, 40), now = Date.now();
    var rows = R.map(function (x) { var t = Date.parse(x.t), d = x.dir > 0 ? "up" : x.dir < 0 ? "dn" : "";
      return '<tr' + (now - t < 9e5 ? ' class="nw"' : "") + '><td class="m">' + et(t) + " ET</td><td><b>" + esc(x.n || x.s) + '</b></td><td class="c"><span class="dk-kc">' + esc(KC[x.c] || x.c || "") + '</span></td><td class="tx ' + d + '">' + (x.dir > 0 ? "▲ " : x.dir < 0 ? "▼ " : "") + esc(x.txt) +
        '</td><td class="r m">' + (x.px != null ? nf(x.px, x.px < 20 ? 4 : 2) : "—") + '</td><td class="r m ' + cls(x.pct) + '">' + (x.pct != null ? sg(x.pct, 2, "%") : "—") + "</td></tr>"; }).join("");
    return '<section class="dk-q dk-k">' + head + '<div class="dk-kw"><table class="dk-kt no-tx no-nf"><colgroup><col style="width:112px"><col style="width:18%"><col class="c" style="width:86px"><col><col style="width:110px"><col style="width:80px"></colgroup>' +
      '<thead><tr><th>Time</th><th>Market</th><th class="c">Class</th><th>Signal</th><th class="r">Price</th><th class="r">Day %</th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="6">No signals in this filter for the session.</td></tr>') + "</tbody></table></div></section>";
  }
  var lastH = "";
  function paint() {
    if (!P.classList.contains("active")) return;
    var h = '<div class="dk">' + qA() + qB() + qC() + strip() + qK() + "</div>";   /* the live feed sits in the right-hand pane */
    if (h === lastH) return; var w = P.querySelector(".dk-kw"), sc = w ? w.scrollTop : 0;
    P.innerHTML = h; lastH = h; var w2 = P.querySelector(".dk-kw"); if (w2) w2.scrollTop = sc;
    if (root.SHELL && SHELL.tick) SHELL.tick();
  }
  function tick() { [].forEach.call(doc.querySelectorAll("[data-dkcd]"), function (e) { var t = +e.getAttribute("data-dkcd"), v = cd(t); if (e.textContent !== v) e.textContent = v; }); }
  P.addEventListener("click", function (e) {
    var g = e.target.closest("[data-dkgo]"); if (g) { e.stopPropagation(); if (root.SHELL) SHELL.go(g.getAttribute("data-dkgo")); return; }
    var g7 = e.target.closest("[data-dkg7]"); if (g7) { GX = g7.getAttribute("data-dkg7") === "1"; try { localStorage.setItem("desk.dk.g7", GX ? "1" : "0"); } catch (x) {} lastH = ""; paint(); return; }
    var ct = e.target.closest("[data-dkct]"); if (ct) { e.stopPropagation(); var gk = ct.getAttribute("data-dkct"), gb = doc.querySelector('#gnav .gnav-b[data-gnav="grains"]'); if (gb) gb.click(); if (root.DESK_NAV) setTimeout(function () { DESK_NAV.go(gk, "prices", "grains"); }, 60); return; }
    var kf = e.target.closest("[data-dkkf]"); if (kf) { V.k = kf.getAttribute("data-dkkf"); try { localStorage.setItem("desk.dk.kf", V.k); } catch (x) {} lastH = ""; paint(); return; }
    if (e.target.closest("[data-dkbk]")) { var bb = doc.querySelector('#gnav .gnav-b[data-gnav="breakouts"]'); if (bb) bb.click(); return; }
    var f = e.target.closest("[data-dkf]"); if (f) { V.f = f.getAttribute("data-dkf"); save(); lastH = ""; paint(); return; }
    var c = e.target.closest("[data-dkch]"); if (c) { var t = T(c.getAttribute("data-dkch")); if (t) t.click(); return; }
    if (e.target.closest("a")) return;
    var m = e.target.closest("[data-dkm]"); if (m) { var k = m.getAttribute("data-dkm"), n = root.SHELL && SHELL.modes ? SHELL.modes(k).n : 1; if (n > 1) { V.mode[k] = ((V.mode[k] || 0) + 1) % n; save(); lastH = ""; paint(); } }
  });
  P.addEventListener("keydown", function (e) { if ((e.key === "Enter" || e.key === " ") && e.target.matches && e.target.matches("[data-dkm]")) { e.preventDefault(); e.target.click(); } });
  if (root.MutationObserver) new MutationObserver(function () { lastH = ""; paint(); }).observe(P, { attributes: true, attributeFilter: ["class"] });
  setInterval(paint, 3000); setInterval(tick, 1000);
  /* the same grains panel (Front only / Expand 7M) heads the Grains and Intel menus */
  doc.addEventListener("click", function (e) {
    var H = e.target.closest && e.target.closest(".dk-hero"); if (!H) return;
    var g7 = e.target.closest("[data-dkg7]"); if (g7) { GX = g7.getAttribute("data-dkg7") === "1"; try { localStorage.setItem("desk.dk.g7", GX ? "1" : "0"); } catch (x) {} lastH = ""; if (root.SHELL) SHELL.hero(); return; }
    var ct = e.target.closest("[data-dkct]"); if (ct) { e.stopPropagation(); if (root.DESK_NAV) DESK_NAV.go(ct.getAttribute("data-dkct"), "prices", "grains"); return; }
    var g = e.target.closest("[data-dkgo]"); if (g) { e.stopPropagation(); if (root.DESK_NAV) DESK_NAV.go(g.getAttribute("data-dkgo"), "overview", "grains"); }
  });
  root.DESK_HOME = { paint: paint, grains: qB };
})(window);

/* india-ui.js — INDIA MARKETS tab (owner brief, Dec 1 2026), phase 1: India market pulse, index radar, sector strength,
   fresh highs & lows and an index detail view.
   Data: india.json on the `india` branch, written by scripts/india.py every 15 min in the NSE session plus an end-of-day pass.
   Values come from Yahoo Finance (delayed, not an NSE licensed feed) and every section shows its status (DELAYED · EOD · STALE),
   source time in ET and source. Nothing here is estimated: an index without daily history shows only its session figures.
   Institutional flows, F&O participant positions, bulk/block deals and stock-level scanners need NSE reports and are not shown
   until a permitted source is in place. */
(function (root) {
  "use strict";
  var doc = root.document, REPO = (root.LIVE_CONFIG && root.LIVE_CONFIG.liveRepo) || "anirudhpdoshi/AGRITrade";
  var RAW = "https://raw.githubusercontent.com/" + REPO + "/india/india.json", API = "https://api.github.com/repos/" + REPO + "/contents/india.json?ref=india";
  var D = null, lastTry = 0, err = null, lastH = "";
  var V = { per: "1D", sel: null, cp: "1Y" };
  try { Object.assign(V, JSON.parse(localStorage.getItem("desk.india") || "{}")); } catch (e) {}
  function save() { try { localStorage.setItem("desk.india", JSON.stringify({ per: V.per, cp: V.cp })); } catch (e) {} }
  function esc(s) { return root.DeskCore ? DeskCore.esc(s) : String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function nf(v, d) { return v == null || !isFinite(v) ? "—" : (+v).toLocaleString("en-IN", { minimumFractionDigits: d, maximumFractionDigits: d }); }
  function sg(v, d, u) { return v == null || !isFinite(v) ? "—" : (v > 0 ? "+" : v < 0 ? "−" : "") + nf(Math.abs(v), d) + (u || ""); }
  function cls(v) { return v > 0 ? "up" : v < 0 ? "dn" : ""; }
  function et(iso, withDay) { if (!iso) return ""; return new Date(iso).toLocaleString("en-US", { timeZone: "America/New_York", month: withDay ? "short" : undefined, day: withDay ? "numeric" : undefined, hour: "numeric", minute: "2-digit" }) + " ET"; }
  function P() { return doc.getElementById("panel-india"); }
  function active() { var p = P(); return !!(p && p.classList.contains("active")); }
  function byId(id) { return D && (D.indices || []).filter(function (x) { return x.id === id; })[0]; }
  function grp(g) { return D ? (D.indices || []).filter(function (x) { return x.group === g; }) : []; }

  function load(force) {
    if (!force && Date.now() - lastTry < 60000) return; lastTry = Date.now();
    fetch(RAW + "?t=" + Date.now(), { cache: "no-store" }).then(function (r) { if (!r.ok) throw r.status; return r.json(); })
      .catch(function () { return fetch(API, { headers: { Accept: "application/vnd.github.raw" }, cache: "no-store" }).then(function (r) { if (!r.ok) throw r.status; return r.json(); }); })
      .then(function (j) { D = j; err = null; lastH = ""; paint(); })
      .catch(function (e) { err = e; lastH = ""; paint(); });
  }

  /* ---------- pieces ---------- */
  function spark(v, up) {
    if (!v || v.length < 2) return "";
    var lo = Math.min.apply(null, v), hi = Math.max.apply(null, v), W = 120, H = 28, n = v.length;
    var pts = v.map(function (x, i) { return (i / (n - 1) * W).toFixed(1) + "," + (hi > lo ? (H - 2 - (x - lo) / (hi - lo) * (H - 4)) : H / 2).toFixed(1); }).join(" ");
    return '<svg class="in-sp rl-off" viewBox="0 0 ' + W + " " + H + '" preserveAspectRatio="none" aria-hidden="true"><polyline points="' + pts + '" fill="none" stroke="' + (up > 0 ? "#34d27b" : up < 0 ? "#ff6b6b" : "#5aa9ff") + '" stroke-width="1.6" vector-effect="non-scaling-stroke"/></svg>';
  }
  function range(lo, hi, v, d) { if (lo == null || hi == null || !(hi > lo)) return ""; var p = Math.max(0, Math.min(100, (v - lo) / (hi - lo) * 100));
    return '<div class="dk-rg"><span>L ' + nf(lo, d) + '</span><i><b style="width:' + p.toFixed(1) + '%"></b><em style="left:' + p.toFixed(1) + '%"></em></i><span>H ' + nf(hi, d) + "</span></div>"; }
  var FL = [["new_52w_high", "52W HIGH", "up"], ["above_prev_month_high", "> prev-month high", "up"], ["above_prev_week_high", "> prev-week high", "up"],
    ["new_52w_low", "52W LOW", "dn"], ["below_prev_month_low", "< prev-month low", "dn"], ["below_prev_week_low", "< prev-week low", "dn"]];
  function chips(r) { var f = r.flags || {}, out = [], hiDone = false, loDone = false;
    FL.forEach(function (x) { if (!f[x[0]]) return; if (x[2] === "up") { if (hiDone) return; hiDone = true; } else { if (loDone) return; loDone = true; } out.push('<span class="in-ch ' + x[2] + '">' + x[1] + "</span>"); });
    return out.join(""); }
  function tile(r, big) {
    var d = r.id === "indiavix" ? 2 : 2, dir = r.pct > 0 ? 1 : r.pct < 0 ? -1 : 0;
    var w = r.w52 ? '<div class="in-w52"><span title="Distance below the 52-week high">' + sg(r.w52.pct_from_high, 1, "%") + " vs 52W high</span><span>" + sg(r.w52.pct_from_low, 1, "%") + " vs low</span></div>" : "";
    return '<div class="dk-c dk-gc in-t ' + (dir > 0 ? "t-up" : dir < 0 ? "t-dn" : "t-fl") + (big ? " in-big" : "") + '" role="button" tabindex="0" data-inx="' + r.id + '" title="' + esc(r.name + " · " + r.sym + " · open the detail view") + '">' +
      '<div class="dk-h"><span class="pp-st" data-ppst="nse"></span><b class="dk-t">' + esc(r.short) + "</b></div>" +
      '<b class="dk-v">' + nf(r.last, d) + '</b><span class="dk-d ' + cls(r.pct) + '">' + (dir > 0 ? "▲ " : dir < 0 ? "▼ " : "") + sg(r.chg, 2) + " (" + sg(r.pct, 2, "%") + ")</span>" +
      spark(r.spark, dir) + range(r.low, r.high, r.last, d) +
      '<div class="in-pc">Prev close <b>' + nf(r.prev_close, d) + "</b>" + (r.quality ? ' <span class="in-q q-' + r.quality.toLowerCase() + '">' + r.quality + "</span>" : "") + "</div>" + w +
      (chips(r) ? '<div class="in-chs">' + chips(r) + "</div>" : "") + "</div>";
  }
  function sec(id, title, body, head, note) { return '<section class="dk-q dk-sec in-' + id + '"><header><h3>' + title + "</h3>" + (head || "") + "</header>" + body + (note ? '<p class="in-note">' + note + "</p>" : "") + "</section>"; }

  /* ---------- sections ---------- */
  function headStrip() {
    var S = D.session || {}, h = D.health || {}, q = (byId("nifty50") || {}).quality || "";
    return '<div class="in-hd"><div><h2>India Markets</h2><span class="in-sub">NSE &amp; BSE indices · ' + esc(S.hours || "") + ' <small>(' + istET() + ")</small></span></div>" +
      '<div class="in-meta"><span class="pp-st" data-ppst="nse"></span>' + (q ? '<span class="in-q q-' + q.toLowerCase() + '">' + q + "</span>" : "") +
      "<span>Updated " + et(D.updated_at, true) + "</span><span>" + (h.ok || 0) + "/" + (h.expected || 0) + " indices</span><span class=\"in-src\" title=\"" + esc(D.provider || "") + "\">Source: Yahoo Finance (delayed)</span></div></div>";
  }
  function istET() { var t = new Date(); t.setUTCHours(3, 45, 0, 0); var a = t.toLocaleTimeString("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "2-digit" }); t.setUTCHours(10, 0, 0, 0);
    return a + "–" + t.toLocaleTimeString("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "2-digit" }) + " ET"; }
  function pulse() {
    var tiles = ["nifty50", "banknifty", "sensex", "indiavix"].map(byId).filter(Boolean).map(function (r) { return tile(r, true); }).join("");
    var rest = (D.indices || []).filter(function (x) { return x.group !== "pulse" && x.pct != null; }), up = rest.filter(function (x) { return x.pct > 0; }).length, dn = rest.filter(function (x) { return x.pct < 0; }).length, un = rest.length - up - dn;
    var sect = grp("sector").concat(grp("bank")).filter(function (x) { return x.pct != null; }).sort(function (a, b) { return b.pct - a.pct; });
    var lead = sect.slice(0, 3), lag = sect.slice(-3).reverse();
    var li = function (x) { return '<li data-inx="' + x.id + '"><span>' + esc(x.short) + '</span><b class="' + cls(x.pct) + '">' + sg(x.pct, 2, "%") + "</b></li>"; };
    var br = rest.length ? '<div class="dk-gc in-br t-fl"><div class="dk-h"><b class="dk-t">Index breadth</b></div><div class="in-brn"><b class="up">' + up + '</b> up · <b class="dn">' + dn + "</b> down" + (un ? " · " + un + " flat" : "") + "</div>" +
      '<div class="in-bar"><i class="up" style="width:' + (up / rest.length * 100).toFixed(1) + '%"></i><i class="dn" style="width:' + (dn / rest.length * 100).toFixed(1) + '%"></i></div>' +
      '<div class="in-ll"><div><small>Leading sectors</small><ul>' + lead.map(li).join("") + '</ul></div><div><small>Lagging sectors</small><ul>' + lag.map(li).join("") + "</ul></div></div>" +
      '<p class="in-note">Counts the ' + rest.length + " NSE indices on this page that moved today — index breadth, not advancing/declining stocks.</p></div>" : "";
    return sec("pulse", "India market pulse", '<div class="dk-tiles in-pt">' + tiles + br + "</div>");
  }
  function radar() {
    return (D.groups || []).filter(function (g) { return g[0] !== "pulse"; }).map(function (g) {
      var L = grp(g[0]); if (!L.length) return "";
      return sec("g-" + g[0], esc(g[1]) + " <small>" + L.length + " indices</small>", '<div class="dk-tiles">' + L.map(function (r) { return tile(r); }).join("") + "</div>");
    }).join("");
  }
  var PER = [["1D", "Today"], ["1W", "1W"], ["1M", "1M"], ["3M", "3M"], ["YTD", "YTD"], ["1Y", "1Y"]];
  function strength() {
    var L = grp("sector").concat(grp("bank")).map(function (x) { return { r: x, v: V.per === "1D" ? x.pct : x.returns && x.returns[V.per] }; }).filter(function (o) { return o.v != null; }).sort(function (a, b) { return b.v - a.v; });
    if (!L.length) return "";
    var mx = Math.max.apply(null, L.map(function (o) { return Math.abs(o.v); })) || 1;
    var head = '<span class="dk-tg in-per" role="group" aria-label="Period">' + PER.map(function (p) { return '<button type="button" class="u-no" data-inper="' + p[0] + '" aria-pressed="' + (V.per === p[0]) + '">' + p[1] + "</button>"; }).join("") + "</span>";
    var rows = L.map(function (o, i) { var w = Math.abs(o.v) / mx * 50;
      return '<li data-inx="' + o.r.id + '"><span class="in-rk">' + (i + 1) + "</span><span class=\"in-nm\">" + esc(o.r.short) + '</span><span class="in-bx"><i class="' + cls(o.v) + '" style="' + (o.v >= 0 ? "left:50%" : "right:50%") + ";width:" + w.toFixed(1) + '%"></i></span><b class="' + cls(o.v) + '">' + sg(o.v, 2, "%") + "</b></li>"; }).join("");
    return sec("str", "Sector strength", '<ol class="in-sl">' + rows + "</ol>", head, "Sectoral and banking indices ranked by return over the chosen period (close-to-close; today = change from the previous close).");
  }
  function fresh() {
    var L = (D.indices || []).filter(function (r) { var f = r.flags || {}; return Object.keys(f).some(function (k) { return f[k]; }); });
    var row = function (r) { return '<li data-inx="' + r.id + '"><span class="in-nm">' + esc(r.short) + "</span>" + chips(r) + '<b class="' + cls(r.pct) + '">' + sg(r.pct, 2, "%") + "</b></li>"; };
    var hi = L.filter(function (r) { var f = r.flags; return f.new_52w_high || f.above_prev_month_high || f.above_prev_week_high; }), lo = L.filter(function (r) { var f = r.flags; return f.new_52w_low || f.below_prev_month_low || f.below_prev_week_low; });
    if (!hi.length && !lo.length) return "";
    return sec("fr", "Fresh highs &amp; lows <small>today vs completed prior periods</small>", '<div class="in-fr"><div><h4>Breaking higher</h4>' + (hi.length ? "<ul>" + hi.map(row).join("") + "</ul>" : '<p class="in-note">None today.</p>') +
      "</div><div><h4>Breaking lower</h4>" + (lo.length ? "<ul>" + lo.map(row).join("") + "</ul>" : '<p class="in-note">None today.</p>') + "</div></div>",
      "", "Today's high (low) tested against the previous completed week, month and 52 weeks, today excluded. Intraday until the close, then the day's final range.");
  }
  /* ---------- detail ---------- */
  function ser(r) { var S = r.series; if (!S || !S.c) return []; if (S._x) return S._x; var t = Date.parse(S.t0 + "T00:00:00Z"), out = [[S.t0, S.c[0]]];
    for (var i = 0; i < S.dd.length; i++) { t += S.dd[i] * 864e5; out.push([new Date(t).toISOString().slice(0, 10), S.c[i + 1]]); } S._x = out; return out; }
  var CP = [["1D", 0], ["1W", 7], ["1M", 30], ["3M", 91], ["6M", 182], ["YTD", -1], ["1Y", 365], ["5Y", 1827]];
  function chart(r) {
    var pts, lab;
    if (V.cp === "1D") { pts = (r.spark || []).map(function (v, i) { return [i, v]; }); lab = r.spark_t ? r.spark_t.join(" – ") + " IST" : ""; }
    else { var s = ser(r); if (!s.length) return '<p class="in-note">No daily history from the source for this index — session figures only.</p>';
      var end = new Date(s[s.length - 1][0] + "T00:00:00Z"), c = CP.filter(function (x) { return x[0] === V.cp; })[0], from;
      if (c[1] === -1) from = new Date(Date.UTC(end.getUTCFullYear(), 0, 1)); else { from = new Date(end); from.setUTCDate(from.getUTCDate() - c[1]); }
      var f = from.toISOString().slice(0, 10); pts = s.filter(function (x) { return x[0] >= f; }).map(function (x) { return [x[0], x[1]]; }); lab = pts.length ? pts[0][0] + " → " + pts[pts.length - 1][0] : ""; }
    if (pts.length < 2) return '<p class="in-note">Not enough points for this period.</p>';
    var W = 760, H = 240, L = 58, R = 12, T = 12, B = 26, pw = W - L - R, ph = H - T - B, vs = pts.map(function (p) { return p[1]; }), lo = Math.min.apply(null, vs), hi = Math.max.apply(null, vs);
    if (hi === lo) { hi += 1; lo -= 1; } var pad = (hi - lo) * 0.06; hi += pad; lo -= pad;
    var X = function (i) { return L + i / (pts.length - 1) * pw; }, Y = function (v) { return T + (hi - v) / (hi - lo) * ph; };
    var up = vs[vs.length - 1] >= vs[0], col = up ? "#34d27b" : "#ff6b6b", grid = "", k;
    for (k = 0; k <= 4; k++) { var gv = lo + (hi - lo) * k / 4; grid += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + Y(gv).toFixed(1) + '" y2="' + Y(gv).toFixed(1) + '" stroke="rgba(255,255,255,.08)"/><text x="' + (L - 6) + '" y="' + (Y(gv) + 4).toFixed(1) + '" text-anchor="end" font-size="10.5" fill="#8f9db3">' + nf(gv, 0) + "</text>"; }
    var line = pts.map(function (p, i) { return X(i).toFixed(1) + "," + Y(p[1]).toFixed(1); }).join(" ");
    var area = "M" + X(0).toFixed(1) + "," + (T + ph) + " L" + line.replace(/ /g, " L") + " L" + X(pts.length - 1).toFixed(1) + "," + (T + ph) + "Z";
    var rl = { T: T, hi: hi, lo: lo, ph: ph, d: 2, x: pts.map(function (p, i) { return +X(i).toFixed(1); }), s: [{ n: r.short, c: col, main: 1, v: vs }] };
    var xl = V.cp === "1D" ? "" : '<text x="' + L + '" y="' + (H - 6) + '" font-size="10.5" fill="#8f9db3">' + pts[0][0] + '</text><text x="' + (W - R) + '" y="' + (H - 6) + '" text-anchor="end" font-size="10.5" fill="#8f9db3">' + pts[pts.length - 1][0] + "</text>";
    return '<svg class="in-ch2" viewBox="0 0 ' + W + " " + H + "\" data-rl='" + JSON.stringify(rl).replace(/'/g, "&#39;") + "'>" + grid + '<path d="' + area + '" fill="' + col + '" opacity=".08"/><polyline points="' + line + '" fill="none" stroke="' + col + '" stroke-width="2"/>' + xl + "</svg>" +
      '<div class="in-cl">' + esc(lab) + " · " + (V.cp === "1D" ? "5-min closes" : V.cp === "1W" || V.cp === "1M" || V.cp === "3M" || V.cp === "6M" || V.cp === "YTD" || V.cp === "1Y" ? "daily closes" : "weekly closes before the last year, daily after") + " · return " + sg((vs[vs.length - 1] / vs[0] - 1) * 100, 2, "%") + "</div>";
  }
  function detail() {
    var r = V.sel && byId(V.sel); if (!r) return "";
    var lv = r.levels || {}, d = 2;
    var LV = [["Today", lv.day || [r.high, r.low]], ["This week", lv.week], ["Previous week", lv.prev_week], ["This month", lv.month], ["Previous month", lv.prev_month], ["Year to date", lv.ytd], ["52 weeks", lv.w52], [(r.history_years ? Math.min(5, r.history_years) + "-year" : "History") + " high / low", lv.max]];
    var rows = LV.filter(function (x) { return x[1] && x[1][0] != null; }).map(function (x) { return "<tr><th>" + x[0] + "</th><td>" + nf(x[1][0], d) + '</td><td class="' + cls(r.last - x[1][0]) + '">' + sg((r.last / x[1][0] - 1) * 100, 2, "%") + "</td><td>" + nf(x[1][1], d) + '</td><td class="' + cls(r.last - x[1][1]) + '">' + sg((r.last / x[1][1] - 1) * 100, 2, "%") + "</td></tr>"; }).join("");
    var RT = r.returns ? ["1W", "1M", "3M", "6M", "YTD", "1Y", "5Y"].filter(function (k) { return r.returns[k] != null; }).map(function (k) { return '<div><small>' + k + '</small><b class="' + cls(r.returns[k]) + '">' + sg(r.returns[k], 2, "%") + "</b></div>"; }).join("") : "";
    var cpb = '<span class="dk-tg" role="group" aria-label="Chart period">' + CP.filter(function (c) { return c[0] === "1D" ? r.spark : r.series; }).map(function (c) { return '<button type="button" class="u-no" data-incp="' + c[0] + '" aria-pressed="' + (V.cp === c[0]) + '">' + c[0] + "</button>"; }).join("") + "</span>";
    var body = '<div class="in-dt"><div class="in-dl"><div class="in-dv"><b class="dk-v">' + nf(r.last, d) + '</b><span class="dk-d ' + cls(r.pct) + '">' + sg(r.chg, 2) + " (" + sg(r.pct, 2, "%") + ")</span>" +
      '<span class="in-pc">O ' + nf(r.open, d) + " · H " + nf(r.high, d) + " · L " + nf(r.low, d) + " · Prev " + nf(r.prev_close, d) + "</span>" + (chips(r) ? '<div class="in-chs">' + chips(r) + "</div>" : "") + "</div>" + cpb + chart(r) + "</div>" +
      '<div class="in-dr">' + (rows ? '<table class="in-lv no-nf no-tx"><thead><tr><th>Level</th><th>High</th><th>vs high</th><th>Low</th><th>vs low</th></tr></thead><tbody>' + rows + "</tbody></table>" : '<p class="in-note">No daily history from the source, so period highs, lows and returns are not available for this index.</p>') +
      (RT ? '<div class="in-rt">' + RT + "</div>" : "") + '<p class="in-note">' + esc(r.sym) + " · session " + esc(r.session_date) + " · source time " + et(r.ts, true) + " · " + esc(r.quality || "") + (r.history_from ? " · history from " + esc(r.history_from) : "") + "</p></div></div>";
    return sec("det", esc(r.name) + ' <small>detail</small>', body, '<button type="button" class="dk-l u-no" data-inclose="1">Close ✕</button>');
  }

  function paint() {
    var p = P(); if (!p || !active()) return;
    var h;
    if (!D) h = '<div class="in-wrap"><div class="in-hd"><div><h2>India Markets</h2></div></div><p class="in-note">' + (err ? "India market data is not available yet (" + esc(String(err)) + "). The data job runs every 15 minutes in the NSE session; the page fills in on its first run." : "Loading India market data…") + "</p></div>";
    else h = '<div class="in-wrap dk-v2">' + headStrip() + detail() + pulse() + radar() + strength() + fresh() + "</div>";
    if (h === lastH) return; lastH = h;
    var y = root.scrollY; p.innerHTML = h; if (root.SHELL && SHELL.tick) SHELL.tick(); root.scrollTo(0, y);
  }
  doc.addEventListener("click", function (e) {
    if (!e.target.closest || !e.target.closest("#panel-india")) return;
    var b = e.target.closest("[data-inper]"); if (b) { V.per = b.getAttribute("data-inper"); save(); lastH = ""; paint(); return; }
    b = e.target.closest("[data-incp]"); if (b) { V.cp = b.getAttribute("data-incp"); save(); lastH = ""; paint(); return; }
    if (e.target.closest("[data-inclose]")) { V.sel = null; lastH = ""; paint(); return; }
    b = e.target.closest("[data-inx]"); if (b) { V.sel = b.getAttribute("data-inx"); var r = byId(V.sel); if (r && V.cp !== "1D" && !r.series) V.cp = "1D"; if (r && V.cp === "1D" && !r.spark && r.series) V.cp = "1Y"; lastH = ""; paint(); var t = P().querySelector(".in-det"); if (t) t.scrollIntoView({ behavior: "smooth", block: "start" }); }
  });
  doc.addEventListener("keydown", function (e) { if ((e.key === "Enter" || e.key === " ") && e.target.matches && e.target.matches("#panel-india [data-inx][role=button]")) { e.preventDefault(); e.target.click(); } });
  setInterval(function () { if (!active()) return; var open = root.MKT && MKT.nse && MKT.nse(), age = D ? Date.now() - Date.parse(D.updated_at) : Infinity;
    if (!D || (open && age > 16 * 6e4) || (!open && Date.now() - lastTry > 30 * 6e4)) load(); paint(); }, 5000);   /* the job runs every 15 min in the NSE session */
  root.INDIA = { load: load, data: function () { return D; } };
})(window);

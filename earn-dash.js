/* earn-dash.js — Company earnings intelligence dashboard (owner, Dec 14 2026: "redesign the Earnings tab" to his
   institutional earnings-intelligence brief, with the KPI-tile / bridge / P&L-panel layout of his two reference designs).
   Seven views on one company, all from SEC filings (free route chosen by the owner):
     dash     executive dashboard — KPI tiles, revenue-to-net-profit bridge / trends / cash vs earnings, P&L common-size
              panel, ratio rings, segment snapshot, accountability snapshot, risks & opportunities
     seg      segment intelligence (10-K / 10-Q XBRL segment tables via the Worker's /xbrl route, parsed here)
     capeff   CAPEX & capital efficiency        quality  earnings quality & financial health
     score    management accountability scorecard (earnings-release statements vs filed results)
     summary  final research summary — facts, calculations, guidance and interpretation kept apart, each with its source
   Rule-based throughout (no AI service). Nothing is estimated silently: calculated figures say how, estimates are labelled,
   anything not filed is left out. Sources are named by form, period and accession number (no outbound links). */
(function (root) {
  "use strict";
  var doc = root.document, E = root.COENGINE, SG = root.SEGENGINE; if (!E || !SG) return;
  var ST = { v: "q", i: null, ana: "bridge", sk: "rev", sv: "a" };
  try { var sv = JSON.parse(localStorage.getItem("desk.edash") || "{}"); ["v", "ana", "sk", "sv"].forEach(function (k) { if (sv[k]) ST[k] = sv[k]; }); } catch (e) {}
  function save() { try { localStorage.setItem("desk.edash", JSON.stringify({ v: ST.v, ana: ST.ana, sk: ST.sk, sv: ST.sv })); } catch (e) {} }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function rerender() { if (root.EARNINGS) EARNINGS.render(); }
  function wk() { return root.COMPANY && COMPANY.worker ? COMPANY.worker() : ""; }
  var GOOD = "#2fbf71", BAD = "#e5534b", NEU = "#8a94a6", CUR = "#4f8fe8", PRI = "#6b7686", NAVY = "#1d3b66";
  var SEGC = ["#4f8fe8", "#e3a33b", "#9b6cdc", "#2fbf8f", "#e0607e", "#5fc4d9", "#c7b23d", "#8d9bb0"];

  /* ---------------- numbers ---------------- */
  function money(v, d) { if (v == null || !isFinite(v)) return "—"; var a = Math.abs(v), s = v < 0 ? "−" : "", dd = d == null ? 2 : d;
    return s + "$" + (a >= 1e12 ? (a / 1e12).toFixed(dd) + "T" : a >= 1e9 ? (a / 1e9).toFixed(dd) + "B" : a >= 1e6 ? (a / 1e6).toFixed(a >= 1e8 ? 0 : 1) + "M" : a >= 1e3 ? (a / 1e3).toFixed(0) + "K" : a.toFixed(2)); }
  function pct(v, d) { return v == null || !isFinite(v) ? "—" : (v < 0 ? "−" : "") + Math.abs(v).toFixed(d == null ? 1 : d) + "%"; }
  function x2(v) { return v == null || !isFinite(v) ? "—" : v.toFixed(2) + "×"; }
  function bps(v) { return v == null || !isFinite(v) ? "" : (v < 0 ? "−" : "+") + Math.abs(Math.round(v * 100)) + " bps"; }
  /* a change, in words with an arrow, coloured by whether it is favourable (higher is better unless lowerGood) */
  function chg(d, unit, lowerGood, ref) {
    if (d == null || !isFinite(d)) return '<span class="ed-ch n">—</span>';
    var fav = Math.abs(d) < (unit === "bps" ? 0.005 : unit === "x" ? 0.005 : 0.05) ? 0 : (d > 0) !== !!lowerGood ? 1 : -1;
    var txt = unit === "bps" ? bps(d) : unit === "pp" ? (d < 0 ? "−" : "+") + Math.abs(d).toFixed(1) + " pp" : unit === "x" ? (d < 0 ? "−" : "+") + Math.abs(d).toFixed(2) + "×" : (d < 0 ? "−" : "+") + Math.abs(d).toFixed(1) + "%";
    return '<span class="ed-ch ' + (fav > 0 ? "g" : fav < 0 ? "b" : "n") + '">' + (fav === 0 ? "■" : d > 0 ? "▲" : "▼") + " " + txt + (ref ? " " + esc(ref) : "") + "</span>";
  }
  function srcOf(m) { var s = m && m.src; return s && s.a ? (s.f || "") + " · " + s.a + (s.e ? " · period to " + s.e : "") : m && m.how ? "Calculated: " + m.how : ""; }

  /* ---------------- periods: quarter / fiscal year / trailing twelve months ---------------- */
  var FLOW = ["nii", "nonii", "nonie", "prov", "rev", "cogs", "gp", "sga", "rnd", "opex", "opinc", "da", "intexp", "pretax", "tax", "ni", "cfo", "capex", "div", "buyback", "sbc", "acq", "impair", "restr", "eps_d", "d_ar", "d_inv", "d_ap"];
  var BAL = ["cash", "sti", "ar", "inv", "ap", "ca", "cl", "assets", "liab", "eq", "gdebt", "ndebt", "gw", "intang", "roe", "roic", "at", "cr", "qr", "nd_ebitda", "int_cov", "dso", "dio", "dpo", "ccc", "sh_d"];
  function derive(r) {
    var m = r.m, v = function (k) { return m[k] && m[k].v != null && isFinite(m[k].v) ? m[k].v : null; }, set = function (k, x, how) { if (x != null && isFinite(x) && !m[k]) m[k] = { v: x, st: "CALCULATED", how: how }; };
    if (v("gp") == null && v("rev") != null && v("cogs") != null) set("gp", v("rev") - v("cogs"), "revenue − cost of revenue");
    if (v("cogs") == null && v("rev") != null && v("gp") != null) set("cogs", v("rev") - v("gp"), "revenue − gross profit");
    if (v("opinc") != null && v("da") != null) set("ebitda", v("opinc") + v("da"), "operating income + D&A");
    if (v("cfo") != null && v("capex") != null) set("fcf", v("cfo") - v("capex"), "operating cash flow − capital expenditure");
    var R = v("rev");
    if (R) { [["gm", "gp"], ["opm", "opinc"], ["nm", "ni"], ["ebitdam", "ebitda"], ["fcfm", "fcf"], ["cogsr", "cogs"], ["sgar", "sga"], ["rndr", "rnd"], ["capexr", "capex"], ["dar", "da"], ["effr", "nonie"], ["provr", "prov"]].forEach(function (x) { if (v(x[1]) != null) set(x[0], v(x[1]) / R * 100, x[1] + " ÷ revenue"); });
      if (v("gp") != null && v("opinc") != null) set("opexr", (v("gp") - v("opinc")) / R * 100, "(gross profit − operating income) ÷ revenue"); }
    if (v("pretax") && v("tax") != null) set("etr", v("tax") / v("pretax") * 100, "tax ÷ profit before tax");
    if (v("ni") > 0 && v("cfo") != null) set("cfoni", v("cfo") / v("ni"), "operating cash flow ÷ net income");
    if (v("capex") != null && v("da")) set("capexda", v("capex") / v("da"), "capex ÷ D&A");
    if (v("ca") != null && v("cl") && v("qr") == null) set("qr", (v("ca") - (v("inv") || 0)) / v("cl"), "(current assets − inventory) ÷ current liabilities");
    if (v("div") != null || v("buyback") != null) set("shret", (v("div") || 0) + (v("buyback") || 0), "dividends + buybacks");
    return r;
  }
  function rows(M, view) {
    var Q = M.quarters;
    if (view === "a") return (M.annual || []).map(function (a) {
      var q = Q.filter(function (x) { return x.end === a.end; })[0], r = { label: "FY" + String(a.fy).slice(2), end: a.end, m: {} };
      FLOW.forEach(function (k) { if (a.m[k]) r.m[k] = a.m[k]; });
      if (q) BAL.forEach(function (k) { if (q.m[k]) r.m[k] = q.m[k]; });
      return derive(r); });
    if (view === "ttm") { var out = []; Q.forEach(function (q, i) { if (i < 3) return; var r = { label: "TTM " + q.fl.label, end: q.end, m: {} };
      FLOW.forEach(function (k) { var s = E.ttm(Q, i, k); if (s != null) r.m[k] = { v: s, st: "CALCULATED", how: "sum of the four quarters to " + q.fl.label }; });
      BAL.forEach(function (k) { if (q.m[k]) r.m[k] = q.m[k]; }); out.push(derive(r)); }); return out; }
    return Q.map(function (q) { var r = { label: q.fl.label, end: q.end, m: {} }; FLOW.concat(BAL).forEach(function (k) { if (q.m[k]) r.m[k] = q.m[k]; }); return derive(r); });
  }
  function prior(R, i, view) { var j = view === "a" ? i - 1 : i - 4; if (j < 0) return null; var d = (Date.parse(R[i].end) - Date.parse(R[j].end)) / 864e5; return d > 330 && d < 400 ? R[j] : null; }
  function V(r, k) { return r && r.m[k] && r.m[k].v != null && isFinite(r.m[k].v) ? r.m[k].v : null; }
  function yoy(c, p, k) { var a = V(c, k), b = V(p, k); return a != null && b ? (a / b - 1) * 100 * (b < 0 ? -1 : 1) : null; }
  function cagr(R, k) { var L = R.filter(function (r) { return V(r, k) != null; }); if (L.length < 3) return null; var a = V(L[0], k), b = V(L[L.length - 1], k);
    var y = (Date.parse(L[L.length - 1].end) - Date.parse(L[0].end)) / 3.156e10; return a > 0 && b > 0 && y >= 1.5 ? { v: (Math.pow(b / a, 1 / y) - 1) * 100, y: y, from: L[0].label, to: L[L.length - 1].label } : null; }
  function state(M) { var R = rows(M, ST.v); if (!R.length && ST.v !== "q") { ST.v = "q"; R = rows(M, "q"); } var i = ST.i != null && R[ST.i] && R[ST.i].label === ST.lab ? ST.i : R.length - 1;
    return { R: R, i: i, c: R[i], p: prior(R, i, ST.v), view: ST.v }; }

  /* ---------------- small SVG charts ---------------- */
  function spark(vals, fav) {
    var L = vals.filter(function (x) { return x != null; }); if (L.length < 2) return '<svg class="ed-sp" viewBox="0 0 120 40"></svg>';
    var lo = Math.min.apply(null, L), hi = Math.max.apply(null, L); if (hi === lo) { hi += 1; lo -= 1; }
    var n = vals.length, pt = vals.map(function (x, i) { return x == null ? null : [i / (n - 1) * 116 + 2, 36 - (x - lo) / (hi - lo) * 32]; }).filter(Boolean);
    var line = pt.map(function (p, i) { return (i ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1); }).join(""), col = fav === 0 ? NEU : fav > 0 ? GOOD : BAD;
    return '<svg class="ed-sp" viewBox="0 0 120 40" preserveAspectRatio="none" aria-hidden="true"><path d="' + line + "L" + pt[pt.length - 1][0].toFixed(1) + " 40L" + pt[0][0].toFixed(1) + ' 40Z" fill="' + col + '" opacity=".14"/><path d="' + line + '" fill="none" stroke="' + col + '" stroke-width="1.8" vector-effect="non-scaling-stroke"/><circle cx="' + pt[pt.length - 1][0] + '" cy="' + pt[pt.length - 1][1] + '" r="2.6" fill="' + col + '"/></svg>';
  }
  function axisTicks(lo, hi, n) { var span = hi - lo || 1, st = Math.pow(10, Math.floor(Math.log10(span / n))), e = span / n / st; st *= e >= 5 ? 5 : e >= 2 ? 2 : 1;
    var a = Math.floor(lo / st) * st, T = []; for (var t = a; t <= hi + st * 0.001; t += st) T.push(+t.toFixed(10)); return T; }
  function waterfall(steps, o) {   /* steps: [{label, v, kind: "total"|"delta"}] */
    o = o || {}; var W = 640, H = o.h || 300, P = { l: 52, r: 10, t: 30, b: 46 }, run = 0, bars = [];
    steps.forEach(function (s) { if (s.kind === "total") { bars.push({ s: s, a: 0, b: s.v }); run = s.v; } else { bars.push({ s: s, a: run, b: run + s.v }); run += s.v; } });
    var lo = Math.min(0, Math.min.apply(null, bars.map(function (b) { return Math.min(b.a, b.b); }))), hi = Math.max.apply(null, bars.map(function (b) { return Math.max(b.a, b.b); }));
    var T = axisTicks(lo, hi, 4); lo = Math.min(lo, T[0]); hi = Math.max(hi, T[T.length - 1]);
    var y = function (v) { return P.t + (hi - v) / (hi - lo || 1) * (H - P.t - P.b); }, bw = (W - P.l - P.r) / bars.length;
    var g = T.map(function (t) { return '<line x1="' + P.l + '" x2="' + (W - P.r) + '" y1="' + y(t) + '" y2="' + y(t) + '" class="ed-gl"/><text x="' + (P.l - 6) + '" y="' + (y(t) + 4) + '" class="ed-ax" text-anchor="end">' + money(t, 1) + "</text>"; }).join("");
    var b = bars.map(function (B, i) { var x = P.l + i * bw + bw * 0.14, w = bw * 0.72, y1 = y(Math.max(B.a, B.b)), y2 = y(Math.min(B.a, B.b)), tot = B.s.kind === "total";
      var col = tot ? (B.s.v >= 0 ? CUR : BAD) : B.s.v >= 0 ? GOOD : BAD, lab = tot ? money(B.s.v, 1) : (B.s.v < 0 ? "(" + money(-B.s.v, 1) + ")" : "+" + money(B.s.v, 1));
      var conn = i < bars.length - 1 ? '<line x1="' + (x + w) + '" x2="' + (x + bw) + '" y1="' + y(B.b) + '" y2="' + y(B.b) + '" class="ed-cn"/>' : "";
      return '<rect x="' + x.toFixed(1) + '" y="' + y1.toFixed(1) + '" width="' + w.toFixed(1) + '" height="' + Math.max(1.5, y2 - y1).toFixed(1) + '" rx="2" fill="' + col + '"><title>' + esc(B.s.label + ": " + lab + (B.s.t ? " — " + B.s.t : "")) + "</title></rect>" + conn +
        '<text x="' + (x + w / 2) + '" y="' + (y1 - 5) + '" class="ed-vl" text-anchor="middle">' + lab + "</text>" +
        '<text x="' + (x + w / 2) + '" y="' + (H - P.b + 16) + '" class="ed-xl" text-anchor="middle">' + esc(B.s.label).split("|").map(function (s, k) { return '<tspan x="' + (x + w / 2) + '" dy="' + (k ? 12 : 0) + '">' + s + "</tspan>"; }).join("") + "</text>"; }).join("");
    return '<svg class="ed-ch-svg" viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="' + esc(o.label || "Bridge") + '">' + g + b + "</svg>";
  }
  function multiLine(R, keys, o) {   /* keys: [[k, name, color]] ; dashed average per series */
    o = o || {}; var W = 640, H = o.h || 280, P = { l: 56, r: 12, t: 14, b: 30 }, all = [];
    keys.forEach(function (k) { R.forEach(function (r) { var v = V(r, k[0]); if (v != null) all.push(v); }); }); if (!all.length) return "";
    var lo = Math.min(0, Math.min.apply(null, all)), hi = Math.max.apply(null, all), T = axisTicks(lo, hi, 4); lo = Math.min(lo, T[0]); hi = Math.max(hi, T[T.length - 1]);
    var n = R.length, x = function (i) { return P.l + (n < 2 ? 0 : i / (n - 1) * (W - P.l - P.r)); }, y = function (v) { return P.t + (hi - v) / (hi - lo || 1) * (H - P.t - P.b); };
    var g = T.map(function (t) { return '<line x1="' + P.l + '" x2="' + (W - P.r) + '" y1="' + y(t) + '" y2="' + y(t) + '" class="ed-gl"/><text x="' + (P.l - 6) + '" y="' + (y(t) + 4) + '" class="ed-ax" text-anchor="end">' + (o.fmt || function (v) { return money(v, 1); })(t) + "</text>"; }).join("");
    var xl = R.map(function (r, i) { return n > 8 && i % 2 && i !== n - 1 ? "" : '<text x="' + x(i) + '" y="' + (H - 10) + '" class="ed-xl" text-anchor="middle">' + esc(r.label.replace("TTM ", "")) + "</text>"; }).join("");
    var s = keys.map(function (k) { var pts = R.map(function (r, i) { var v = V(r, k[0]); return v == null ? null : [x(i), y(v), v, r.label]; }).filter(Boolean); if (!pts.length) return "";
      var av = pts.reduce(function (a, p) { return a + p[2]; }, 0) / pts.length;
      return '<line x1="' + P.l + '" x2="' + (W - P.r) + '" y1="' + y(av) + '" y2="' + y(av) + '" stroke="' + k[2] + '" stroke-dasharray="4 4" opacity=".55"/><text x="' + (P.l + 4) + '" y="' + (y(av) - 4) + '" class="ed-avg" fill="' + k[2] + '">Avg ' + (o.fmt || function (v) { return money(v, 1); })(av) + "</text>" +
        '<path d="' + pts.map(function (p, i) { return (i ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1); }).join("") + '" fill="none" stroke="' + k[2] + '" stroke-width="2.2"/>' +
        pts.map(function (p) { return '<circle cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) + '" r="3" fill="' + k[2] + '"><title>' + esc(k[1] + " " + p[3] + ": " + (o.fmt || money)(p[2])) + "</title></circle>"; }).join(""); }).join("");
    return '<svg class="ed-ch-svg" viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="' + esc(o.label || "Trend") + '">' + g + xl + s + "</svg>" + legend(keys.map(function (k) { return [k[1], k[2]]; }));
  }
  function legend(L) { return '<div class="ed-lg">' + L.map(function (l) { return '<span><i style="background:' + l[1] + '"></i>' + esc(l[0]) + "</span>"; }).join("") + "</div>"; }
  function gbars(R, keys, o) {   /* grouped columns per period, optional line key */
    o = o || {}; var W = 640, H = o.h || 270, P = { l: 56, r: 10, t: 14, b: 30 }, all = [0];
    keys.forEach(function (k) { R.forEach(function (r) { var v = V(r, k[0]); if (v != null) all.push(v); }); });
    var lo = Math.min.apply(null, all), hi = Math.max.apply(null, all), T = axisTicks(lo, hi, 4); lo = Math.min(lo, T[0]); hi = Math.max(hi, T[T.length - 1]);
    var y = function (v) { return P.t + (hi - v) / (hi - lo || 1) * (H - P.t - P.b); }, gw = (W - P.l - P.r) / Math.max(1, R.length), bw = gw * 0.8 / keys.length;
    var g = T.map(function (t) { return '<line x1="' + P.l + '" x2="' + (W - P.r) + '" y1="' + y(t) + '" y2="' + y(t) + '" class="ed-gl' + (t === 0 ? " z" : "") + '"/><text x="' + (P.l - 6) + '" y="' + (y(t) + 4) + '" class="ed-ax" text-anchor="end">' + money(t, 1) + "</text>"; }).join("");
    var b = R.map(function (r, i) { var x0 = P.l + i * gw + gw * 0.1;
      return keys.map(function (k, j) { var v = V(r, k[0]); if (v == null) return ""; var ya = y(Math.max(0, v)), yb = y(Math.min(0, v));
        return '<rect x="' + (x0 + j * bw).toFixed(1) + '" y="' + ya.toFixed(1) + '" width="' + (bw - 1.5).toFixed(1) + '" height="' + Math.max(1, yb - ya).toFixed(1) + '" fill="' + k[2] + '" rx="1.5"><title>' + esc(k[1] + " " + r.label + ": " + money(v)) + "</title></rect>"; }).join("") +
        (R.length > 8 && i % 2 && i !== R.length - 1 ? "" : '<text x="' + (x0 + gw * 0.4) + '" y="' + (H - 10) + '" class="ed-xl" text-anchor="middle">' + esc(r.label.replace("TTM ", "")) + "</text>"); }).join("");
    return '<svg class="ed-ch-svg" viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="' + esc(o.label || "Columns") + '">' + g + b + "</svg>" + legend(keys.map(function (k) { return [k[1], k[2]]; }));
  }
  function ring(label, v, max, fmt, note, good) {
    var f = v == null || !isFinite(v) ? 0 : Math.max(0, Math.min(1, v / max)), r = 34, c = 2 * Math.PI * r, col = good == null ? CUR : good ? GOOD : BAD;
    return '<div class="ed-ring"><div class="ed-rl">' + esc(label) + '</div><svg viewBox="0 0 90 90" aria-hidden="true"><circle cx="45" cy="45" r="' + r + '" class="ed-rt"/><circle cx="45" cy="45" r="' + r + '" fill="none" stroke="' + col + '" stroke-width="10" stroke-dasharray="' + (c * f).toFixed(1) + " " + c.toFixed(1) + '" transform="rotate(-90 45 45)" stroke-linecap="round"/></svg>' +
      '<div class="ed-rv">' + (v == null || !isFinite(v) ? "—" : fmt(v)) + "</div>" + (note ? '<div class="ed-rn">' + note + "</div>" : "") + "</div>";
  }
  function hbars(items, o) {   /* [{label, v, color, text}] */
    o = o || {}; var mx = Math.max.apply(null, items.map(function (i) { return Math.abs(i.v || 0); }).concat([1e-9]));
    return '<div class="ed-hb">' + items.map(function (i) { var w = Math.abs(i.v || 0) / mx * 100;
      return '<div class="ed-hr"><span class="ed-hl">' + esc(i.label) + '</span><span class="ed-ht"><i style="width:' + w.toFixed(1) + "%;background:" + (i.color || CUR) + (i.v < 0 ? ";opacity:.75" : "") + '"></i></span><b>' + (i.text != null ? i.text : money(i.v)) + "</b></div>"; }).join("") + "</div>";
  }
  function stackCols(ends, ids, cell, names, o) {
    o = o || {}; var W = 640, H = o.h || 260, P = { l: 56, r: 10, t: 12, b: 30 }, tot = ends.map(function (e) { return ids.reduce(function (a, id) { var c = cell(id, e); return a + (c && c.v > 0 ? c.v : 0); }, 0); });
    var hi = o.pct ? 100 : Math.max.apply(null, tot.concat([1])), T = o.pct ? [0, 25, 50, 75, 100] : axisTicks(0, hi, 4); hi = T[T.length - 1];
    var y = function (v) { return P.t + (hi - v) / hi * (H - P.t - P.b); }, gw = (W - P.l - P.r) / Math.max(1, ends.length);
    var g = T.map(function (t) { return '<line x1="' + P.l + '" x2="' + (W - P.r) + '" y1="' + y(t) + '" y2="' + y(t) + '" class="ed-gl"/><text x="' + (P.l - 6) + '" y="' + (y(t) + 4) + '" class="ed-ax" text-anchor="end">' + (o.pct ? t.toFixed(0) + "%" : money(t, 0)) + "</text>"; }).join("");
    var b = ends.map(function (e, i) { var x = P.l + i * gw + gw * 0.15, w = gw * 0.7, acc = 0;
      return ids.map(function (id, j) { var c = cell(id, e); if (!c || !(c.v > 0)) return ""; var v = o.pct ? c.v / tot[i] * 100 : c.v, y1 = y(acc + v), y2 = y(acc); acc += v;
        return '<rect x="' + x.toFixed(1) + '" y="' + y1.toFixed(1) + '" width="' + w.toFixed(1) + '" height="' + Math.max(0.5, y2 - y1).toFixed(1) + '" fill="' + SEGC[j % SEGC.length] + '"><title>' + esc(names[id] + " · " + o.lab(e) + ": " + money(c.v) + " (" + (c.v / tot[i] * 100).toFixed(1) + "%)") + "</title></rect>"; }).join("") +
        '<text x="' + (x + w / 2) + '" y="' + (H - 10) + '" class="ed-xl" text-anchor="middle">' + esc(o.lab(e)) + "</text>"; }).join("");
    return '<svg class="ed-ch-svg" viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="' + esc(o.label || "Stacked") + '">' + g + b + "</svg>" + legend(ids.map(function (id, j) { return [names[id], SEGC[j % SEGC.length]]; }));
  }
  function bubble(pts, o) {   /* pts: [{name, x, y, r, color}] x = growth %, y = margin % */
    o = o || {}; var W = 640, H = o.h || 300, P = { l: 50, r: 16, t: 16, b: 38 };
    var xs = pts.map(function (p) { return p.x; }), ys = pts.map(function (p) { return p.y; }), rm = Math.max.apply(null, pts.map(function (p) { return p.r; }).concat([1]));
    var x0 = Math.min(0, Math.min.apply(null, xs)) - 3, x1 = Math.max(0, Math.max.apply(null, xs)) + 3, y0 = Math.min(0, Math.min.apply(null, ys)) - 3, y1 = Math.max.apply(null, ys.concat([0])) + 4;
    var X = function (v) { return P.l + (v - x0) / (x1 - x0) * (W - P.l - P.r); }, Y = function (v) { return P.t + (y1 - v) / (y1 - y0) * (H - P.t - P.b); };
    var g = '<line x1="' + X(0) + '" x2="' + X(0) + '" y1="' + P.t + '" y2="' + (H - P.b) + '" class="ed-gl z"/><line x1="' + P.l + '" x2="' + (W - P.r) + '" y1="' + Y(0) + '" y2="' + Y(0) + '" class="ed-gl z"/>' +
      axisTicks(x0, x1, 5).map(function (t) { return '<text x="' + X(t) + '" y="' + (H - P.b + 14) + '" class="ed-ax" text-anchor="middle">' + t.toFixed(0) + "%</text>"; }).join("") +
      axisTicks(y0, y1, 4).map(function (t) { return '<text x="' + (P.l - 6) + '" y="' + (Y(t) + 4) + '" class="ed-ax" text-anchor="end">' + t.toFixed(0) + "%</text>"; }).join("") +
      '<text x="' + (W - P.r) + '" y="' + (H - 6) + '" class="ed-ax" text-anchor="end">' + esc(o.xl || "Revenue growth, YoY") + '</text><text x="' + P.l + '" y="' + (P.t - 4) + '" class="ed-ax">' + esc(o.yl || "Margin") + "</text>";
    var b = pts.map(function (p) { var r = 8 + Math.sqrt(p.r / rm) * 30;
      return '<circle cx="' + X(p.x).toFixed(1) + '" cy="' + Y(p.y).toFixed(1) + '" r="' + r.toFixed(1) + '" fill="' + p.color + '" fill-opacity=".55" stroke="' + p.color + '"><title>' + esc(p.name + ": growth " + pct(p.x) + ", margin " + pct(p.y) + ", revenue " + money(p.r)) + "</title></circle>" +
        '<text x="' + X(p.x).toFixed(1) + '" y="' + (Y(p.y) + 4).toFixed(1) + '" class="ed-bl" text-anchor="middle">' + esc(p.name.length > 18 ? p.name.slice(0, 17) + "…" : p.name) + "</text>"; }).join("");
    return '<svg class="ed-ch-svg" viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="' + esc(o.label || "Bubble chart") + '">' + g + b + "</svg>";
  }

  /* ---------------- segments: the filing's own XBRL segment tables (lazy, once per company) ---------------- */
  var SEG = {};
  function segLoad(M) {
    var t = M.co.ticker; if (SEG[t]) return SEG[t];
    var S = SEG[t] = { loading: true, files: [], err: null, M: null };
    if (!wk()) { S.loading = false; S.err = "The SEC data service is not configured in this browser."; return S; }
    var F = (M.co.filings || []).filter(function (f) { return /^10-[KQ]$/.test(f.form); });
    var K = F.filter(function (f) { return f.form === "10-K"; }).slice(0, 2), lastK = K[0], Qs = F.filter(function (f) { return f.form === "10-Q" && (!lastK || f.filed > lastK.filed); }).slice(0, 3);
    if (Qs.length < 3) Qs = Qs.concat(F.filter(function (f) { return f.form === "10-Q" && Qs.indexOf(f) < 0; }).slice(0, 3 - Qs.length));
    var want = K.concat(Qs); if (!want.length) { S.loading = false; S.err = "No 10-K or 10-Q on file."; return S; }
    var lists = [], q = want.slice(), live = 0;
    function next() {
      if (!q.length) { if (!live) { S.loading = false; S.M = SG.merge(lists); var any = Object.keys(S.M.names).some(function (id) { return S.M.names[id].role === "seg"; }); if (!any) S.single = true; if (!any && !SG.hasBreak(S.M, "prod") && !SG.hasBreak(S.M, "geo")) S.none = true; rerender(); } return; }
      var f = q.shift(); live++;
      fetch(wk() + "/xbrl?t=" + encodeURIComponent(t) + "&acc=" + encodeURIComponent(f.accn)).then(function (r) {
        if ((r.headers.get("Content-Type") || "").indexOf("json") >= 0) return r.json().then(function (j) { throw new Error(j.error === "unknown route" ? "SERVICE" : j.error || "HTTP " + r.status); });
        if (!r.ok) throw new Error("HTTP " + r.status); return r.text(); })
        .then(function (x) { lists.push(SG.extract(SG.parse(x), { form: f.form, accn: f.accn, filed: f.filed })); S.files.push(f); })
        .catch(function (e) { if (String(e.message) === "SERVICE") S.err = "SERVICE"; })
        .then(function () { live--; if (S.err === "SERVICE") { q = []; if (!live) { S.loading = false; rerender(); } return; } next(); });
    }
    next(); next();
    return S;
  }
  function segView(M) {
    var S = segLoad(M); if (S.loading) return { state: "loading" }; if (S.err === "SERVICE") return { state: "service" }; if (S.err) return { state: "err", err: S.err };
    if (S.none || !S.M) return { state: "none", files: S.files };
    return { state: "ok", S: S, M: S.M };
  }
  function segNote(st) {
    return st.state === "loading" ? '<div class="ed-ph"><i class="ux-spin"></i> Reading the segment tables in the latest 10-K and 10-Qs…</div>' :
      st.state === "service" ? '<div class="ed-ph">Segment figures need the updated desk data service (one-time Worker update). They appear here as soon as it is deployed.</div>' :
      st.state === "none" ? '<div class="ed-ph">This company reports a single segment — no business-segment table is tagged in its filings.</div>' :
      st.state === "err" ? '<div class="ed-ph">' + esc(st.err) + "</div>" : "";
  }
  /* segments vs geography: say plainly how the company is organised, and keep revenue-by-region / by-product apart from segments */
  function segTitle(G) { return G && G.basis === "geo" ? "Operating segments (regions)" : "Business segments"; }
  function segWhy(M, G) { return G && G.basis === "geo" ? esc(M.co.name) + " is organised and reports its segments by region; its product lines are a separate revenue breakdown" : "Segments as the company manages its business, from the filing’s segment note"; }
  var BRK = { prod: ["Revenue by product line", "product line"], geo: ["Revenue by geography", "region / country"] };
  function brkSum(M, G, role, view) {
    var T = SG.table(G, "rev", view, role); if (T.ids.length < 2) return null;
    var e = T.ends[T.ends.length - 1], ePrev = T.ends.filter(function (x) { var d = (Date.parse(e) - Date.parse(x)) / 864e5; return d > 330 && d < 400; })[0];
    var tot = T.ids.reduce(function (a, id) { var c = T.cell(id, e); return a + (c ? c.v : 0); }, 0);
    var L = T.ids.map(function (id) { var c = T.cell(id, e), c0 = ePrev ? T.cell(id, ePrev) : null; return { id: id, name: G.names[id].name, rev: c ? c.v : null, src: c, share: c && tot ? c.v / tot * 100 : null, g: c && c0 && c0.v ? (c.v / c0.v - 1) * 100 : null }; })
      .filter(function (x) { return x.rev != null; }).sort(function (a, b) { var oa = /^(Other|Rest of)/i.test(a.name), ob = /^(Other|Rest of)/i.test(b.name); return oa !== ob ? (oa ? 1 : -1) : b.rev - a.rev; });
    return L.length >= 2 ? { T: T, e: e, ePrev: ePrev, L: L, tot: tot, lab: view === "q" ? function (x) { return qLab(M, x); } : function (x) { return aLab(M, x); } } : null;
  }
  function brkMini(M, G, role) {
    var B = brkSum(M, G, role, "a") || brkSum(M, G, role, "q"); if (!B) return "";
    return '<h4 class="ed-tt">' + BRK[role][0] + " <small>" + esc(B.lab(B.e)) + " · not segments</small></h4>" +
      hbars(B.L.slice(0, 6).map(function (x, i) { return { label: x.name, v: x.rev, color: SEGC[(i + 3) % SEGC.length], text: money(x.rev, 1) + (x.share != null ? " · " + x.share.toFixed(0) + "%" : "") }; }));
  }
  function brkCard(M, G, role, view) {
    var B = brkSum(M, G, role, view) || brkSum(M, G, role, view === "q" ? "a" : "q"); if (!B) return "";
    var ends = B.T.ends.slice(-5), note = role === "geo" && G.basis === "geo" ? "The segments above are already regions; this is the separate country breakdown the filing tags, so the two overlap." :
      role === "geo" ? "Where customers are, not how the business is run. These lines cut across every segment." : "What is sold, not how the business is run. These lines cut across every segment.";
    return '<section class="ed-p"><div class="ed-ph2"><div><h3>' + BRK[role][0] + "</h3><small>Revenue disaggregation from the filing · " + esc(B.lab(B.e)) + (B.ePrev ? " vs " + esc(B.lab(B.ePrev)) : "") + "</small></div></div>" +
      '<p class="ed-n">' + note + "</p>" +
      '<table class="ed-cs"><thead><tr><th>' + (BRK[role][1].charAt(0).toUpperCase() + BRK[role][1].slice(1)) + "</th><th>Revenue</th><th>Share</th><th>Growth</th></tr></thead><tbody>" +
      B.L.map(function (x) { return '<tr><th>' + esc(x.name) + '</th><td title="' + esc((x.src.concept || "") + " · " + x.src.form + " " + x.src.accn + (x.src.calc ? " · " + x.src.calc : "")) + '">' + money(x.rev, 1) + (x.src.how === "CALCULATED" ? "*" : "") + "</td><td>" + (x.share != null ? x.share.toFixed(1) + "%" : "—") + "</td><td>" + chg(x.g, "%") + "</td></tr>"; }).join("") + "</tbody></table>" +
      '<h4 class="ed-tt">History</h4><div class="tbl-scroll"><table class="ed-tb no-nf"><thead><tr><th></th>' + ends.map(function (e) { return "<th>" + esc(B.lab(e)) + "</th>"; }).join("") + "</tr></thead><tbody>" +
      B.L.map(function (x) { return "<tr><th>" + esc(x.name) + "</th>" + ends.map(function (e) { var c = B.T.cell(x.id, e); return "<td>" + (c ? money(c.v, 1) + (c.how === "CALCULATED" ? "*" : "") : "") + "</td>"; }).join("") + "</tr>"; }).join("") + "</tbody></table></div></section>";
  }
  function qLab(M, e) { try { return E.fiscalLabel(e, M.co.fiscalYearEnd).label; } catch (x) { return e; } }
  function aLab(M, e) { try { return "FY" + String(E.fiscalLabel(e, M.co.fiscalYearEnd).fy).slice(2); } catch (x) { return e.slice(0, 4); } }
  /* per-segment latest-period summary: revenue, share, growth, profit, margin, D&A, capex */
  function segSummary(M, G, view) {
    var T = SG.table(G, "rev", view); if (!T.ids.length) return null;
    var e = T.ends[T.ends.length - 1], ePrev = T.ends.filter(function (x) { var d = (Date.parse(e) - Date.parse(x)) / 864e5; return d > 330 && d < 400; })[0];
    var tab = function (k) { return SG.table(G, k, view); }, OP = tab("op"), PB = tab("pbt"), DA = tab("da"), CX = tab("capex"), AS = tab("assets"), GP = tab("gp");
    var prof = OP.ids.length ? OP : PB.ids.length ? PB : null, profName = OP.ids.length ? "Segment profit" : "Profit before tax";
    var tot = T.ids.reduce(function (a, id) { var c = T.cell(id, e); return a + (c ? c.v : 0); }, 0);
    var L = T.ids.map(function (id) { var r = T.cell(id, e), r0 = ePrev ? T.cell(id, ePrev) : null, p = prof && prof.cell(id, e), p0 = prof && ePrev && prof.cell(id, ePrev);
      var o = { id: id, name: G.names[id].name, rev: r ? r.v : null, src: r, share: r && tot ? r.v / tot * 100 : null, g: r && r0 && r0.v ? (r.v / r0.v - 1) * 100 : null, drev: r && r0 ? r.v - r0.v : null,
        op: p ? p.v : null, opsrc: p, m: p && r && r.v ? p.v / r.v * 100 : null, m0: p0 && r0 && r0.v ? p0.v / r0.v * 100 : null, dop: p && p0 ? p.v - p0.v : null,
        gp: GP.cell(id, e) ? GP.cell(id, e).v : null, da: DA.cell(id, e) ? DA.cell(id, e).v : null, capex: CX.cell(id, e) ? CX.cell(id, e).v : null, assets: AS.cell(id, e) ? AS.cell(id, e).v : null };
      if (o.op != null && o.assets) o.roa = o.op / o.assets * 100; if (o.capex != null && o.da) o.cda = o.capex / o.da;
      if (o.op != null && o.da != null && o.capex != null) o.cash = o.op + o.da - o.capex;
      return o; });
    return { e: e, ePrev: ePrev, L: L, tot: tot, profName: profName, prof: prof, T: T, lab: view === "q" ? function (x) { return qLab(M, x); } : function (x) { return aLab(M, x); } };
  }

  /* ---------------- earnings releases: statements for the accountability scorecard (lazy) ---------------- */
  var PR = {};
  function prText(html) {
    var t = String(html || "").replace(/<(br|p|div|li|tr|h\d)[^>]*>/gi, "\n").replace(/<[^>]+>/g, " ")
      .replace(/&#(\d+);/g, function (m, n) { return String.fromCharCode(+n); }).replace(/&#x([0-9a-f]+);/gi, function (m, n) { return String.fromCharCode(parseInt(n, 16)); })
      .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&ldquo;|&rdquo;/g, '"').replace(/&rsquo;|&lsquo;/g, "'").replace(/&mdash;/g, "—").replace(/&ndash;/g, "–").replace(/&[a-z]+;/g, " ");
    return t.replace(/[ \t ]+/g, " ").replace(/\n\s*/g, "\n").trim();
  }
  function sentences(t) { return t.split(/\n|(?<=[.!?”"])\s+(?=[A-Z“"•])/).map(function (s) { return s.replace(/^[•\-–\s]+/, "").replace(/\s+/g, " ").trim(); }).filter(function (s) { return s.length > 30 && s.length < 600; }); }
  var MET = [["revenue", /\b(revenue|revenues|net sales|sales)\b/i], ["eps", /\b(EPS|earnings per (diluted )?share)\b/i], ["margin", /\bmargins?\b/i], ["capex", /\b(capital expenditures?|capex|capital spending|capital investments?)\b/i],
    ["fcf", /\bfree cash flow\b/i], ["opinc", /\b(operating (profit|income)|segment operating profit)\b/i], ["tax", /\btax rate\b/i]];
  function money2(s) { var m = /\$\s?([\d.,]+)\s*(billion|million|thousand|bn|mm|m|b)?/i.exec(s); if (!m) return null; var v = parseFloat(m[1].replace(/,/g, "")), u = (m[2] || "").toLowerCase();
    return v * (/^b/.test(u) ? 1e9 : /^m/.test(u) ? 1e6 : /^t/.test(u) ? 1e3 : 1); }
  function rangeOf(s, unitHint) {
    var r = /\$?\s?(-?[\d.,]+)\s*(%|billion|million)?\s*(?:to|-|–|and)\s*\$?\s?(-?[\d.,]+)\s*(%|billion|million|bn)?/i.exec(s), one = /(?:approximately|about|around|of|at)\s+\$?\s?(-?[\d.,]+)\s*(%|billion|million|bn)?/i.exec(s);
    var sc = function (u) { u = (u || "").toLowerCase(); return u.indexOf("b") === 0 ? 1e9 : u.indexOf("m") === 0 ? 1e6 : 1; };
    if (r) { var u = r[4] || r[2] || ""; return { lo: parseFloat(r[1].replace(/,/g, "")) * sc(u), hi: parseFloat(r[3].replace(/,/g, "")) * sc(u), pct: u === "%" || /%/.test(s.slice(r.index, r.index + r[0].length + 2)) }; }
    if (one) { var u2 = one[2] || ""; var v = parseFloat(one[1].replace(/,/g, "")) * sc(u2); return { lo: v, hi: v, pct: u2 === "%" }; }
    return null;
  }
  function periodOf(s, rel, fye) {   /* which fiscal year / quarter a guidance sentence is about */
    var y = /\b(?:fiscal(?: year)?|full[- ]year|FY)\s*'?(20\d\d|\d\d)\b/i.exec(s) || /\b(20\d\d)\b(?:\s+(?:full[- ]year|outlook|guidance))/i.exec(s) || /\b(?:full[- ]year|for the year)\s+(20\d\d)\b/i.exec(s);
    var qn = /\b(first|second|third|fourth)\s+quarter\b/i.exec(s) || /\bQ([1-4])\b/.exec(s);
    var yr = y ? +(y[1].length === 2 ? "20" + y[1] : y[1]) : null;
    if (!yr && /\b(full[- ]year|this year|the year|annual)\b/i.test(s)) yr = +rel.slice(0, 4);
    var qi = qn ? ({ first: 1, second: 2, third: 3, fourth: 4 }[String(qn[1]).toLowerCase()] || +qn[1]) : null;
    if (qi && !yr) yr = +rel.slice(0, 4);
    return yr ? { fy: yr, q: qi && !/full[- ]year|fiscal year|for the year/i.test(s) ? qi : null } : null;
  }
  function readRelease(html, meta) {
    var t = prText(html), S = sentences(t), out = { quotes: [], guide: [], capital: [], debt: [], projects: [], date: meta.filed, accn: meta.accn };
    var qre = /[“"]([^“”"]{40,700})[”"]\s*,?\s*(?:said|says|stated|commented|added|noted)\s+([A-Z][A-Za-z.'\- ]{2,40}?),\s*([^.“"]{3,120})/g, m;
    while ((m = qre.exec(t)) && out.quotes.length < 6) out.quotes.push({ q: m[1].trim(), who: m[2].trim(), role: m[3].trim().replace(/\s+/g, " ") });
    S.forEach(function (s) {
      var fwd = /\b(expects?|expected to|outlook|guidance|anticipates?|projected|projects? (?:to|that)|targets?|forecasts?|reaffirm\w*|raises?|raised|now sees|narrow\w*)\b/i.test(s) && !/\b(was|were) (?:\$?\d|up|down|lower|higher)|compared (?:to|with) the prior|forward-looking statements/i.test(s);
      if (fwd && /\d/.test(s)) { MET.forEach(function (mt) { if (!mt[1].test(s)) return; var rg = rangeOf(s); if (!rg) return;
        out.guide.push({ metric: mt[0], s: s, rg: rg, per: periodOf(s, meta.filed), adj: /\b(adjusted|non-GAAP|core|excluding)\b/i.test(s), growth: /\b(growth|grow|increase|decline)\b/i.test(s) && rg.pct, date: meta.filed, accn: meta.accn }); }); }
      var prose = s.length > 60 && /\b(is|are|was|were|has|have|will|returned|repurchased|paid|declared|authori[sz]ed|reduced|repaid)\b/i.test(s) && !/\(\d[\d,.]*\)\s*[—–-]?\s*$/.test(s);
      if (prose && /\b(repurchas\w*|buyback|dividends?)\b/i.test(s) && /\$|\d/.test(s)) out.capital.push({ s: s, date: meta.filed });
      if (prose && !/forecasted GAAP|reconciliation/i.test(s) && (/\b(reduc\w*|paid down|repa(?:y|id)\w*|lower\w*|deleverag\w*)\b[^.]{0,60}\b(debt|leverage|borrowings)\b/i.test(s) || /\b(net debt|leverage ratio)\b[^.]{0,80}\b(target|reduc\w*|lower\w*|below)\b/i.test(s))) out.debt.push({ s: s, date: meta.filed });
      if (/\b(completed|launched|on track|commissioned|opened|started production|achieved|closed the (?:acquisition|sale)|divest\w*|milestone|ahead of schedule|behind schedule|delayed)\b/i.test(s) && !/\bforward-looking\b/i.test(s)) out.projects.push({ s: s, date: meta.filed });
    });
    ["capital", "debt", "projects"].forEach(function (k) { out[k] = out[k].slice(0, 4); });
    return out;
  }
  function prLoad(M, n) {
    var t = M.co.ticker, P = PR[t]; if (P && (P.loading || P.n >= n)) return P;
    P = PR[t] = { loading: true, n: n, list: (P && P.list) || [], err: null };
    if (!wk()) { P.loading = false; P.err = "The SEC data service is not configured in this browser."; return P; }
    var R = (M.co.filings || []).filter(function (f) { return f.form === "8-K" && /2\.02/.test(f.items); }).slice(0, n), have = {}, live = 0;
    P.list.forEach(function (x) { have[x.accn] = 1; });
    var todo = R.filter(function (f) { return !have[f.accn]; });
    if (!todo.length) { P.loading = false; return P; }
    function next() { if (!todo.length) { if (!live) { P.loading = false; P.list.sort(function (a, b) { return a.date < b.date ? 1 : -1; }); rerender(); } return; }
      var f = todo.shift(); live++;
      fetch(wk() + "/exhibit?t=" + encodeURIComponent(t) + "&acc=" + encodeURIComponent(f.accn)).then(function (r) { return r.ok ? r.json() : null; })
        .then(function (j) { if (j && j.html) P.list.push(readRelease(j.html, f)); }).catch(function () {}).then(function () { live--; next(); }); }
    next(); next();
    return P;
  }

  /* ---------------- accountability scorecard ---------------- */
  function actualFor(M, g) {   /* the filed result for a guided period, or null while it is still in the future */
    if (!g.per) return null;
    var key = { revenue: "rev", eps: "eps_d", capex: "capex", fcf: "fcf", opinc: "opinc" }[g.metric];
    if (g.per.q) { var q = M.quarters.filter(function (x) { return x.fl.fy === g.per.fy && x.fl.q === g.per.q; })[0]; if (!q) return null;
      var r = derive({ label: q.fl.label, end: q.end, m: Object.assign({}, q.m) }), y = M.quarters.filter(function (x) { return x.fl.fy === g.per.fy - 1 && x.fl.q === g.per.q; })[0];
      return { row: r, prev: y ? derive({ label: y.fl.label, end: y.end, m: Object.assign({}, y.m) }) : null, key: key, label: q.fl.label }; }
    var A = rows(M, "a"), a = A.filter(function (x) { return x.label === "FY" + String(g.per.fy).slice(2); })[0]; if (!a) return null;
    return { row: a, prev: A[A.indexOf(a) - 1] || null, key: key, label: a.label };
  }
  function judge(M, g) {
    var A = actualFor(M, g); if (!A) return { st: "pending", txt: "Period not yet reported" };
    var lo = g.rg.lo, hi = g.rg.hi, act = null, unit = "";
    if (g.metric === "margin") { var mk = /gross/i.test(g.s) ? "gm" : /operating|EBIT/i.test(g.s) ? "opm" : /EBITDA/i.test(g.s) ? "ebitdam" : null; if (!mk || !g.rg.pct) return { st: "na", txt: "Margin measure not identifiable" }; act = V(A.row, mk); unit = "%"; }
    else if (g.growth && A.prev) { act = yoy(A.row, A.prev, A.key); unit = "%"; }
    else if (A.key) { act = V(A.row, A.key); if (g.rg.pct) return { st: "na", txt: "Stated as a percentage; filed figure is an amount" }; }
    if (act == null) return { st: "na", txt: "Filed figure not available" };
    if (g.adj && (g.metric === "eps" || g.metric === "opinc")) return { st: "na", txt: "Adjusted (non-GAAP) target vs GAAP filed figure — not like-for-like", act: act, unit: unit, lab: A.label };
    var tol = Math.max(Math.abs(hi) * 0.005, unit === "%" ? 0.05 : 0.005);
    var st = act > hi + tol ? "beat" : act < lo - tol ? "miss" : "met";
    if (g.metric === "capex") st = act > hi + tol ? "over" : act < lo - tol ? "under" : "met";
    return { st: st, act: act, unit: unit, lab: A.label };
  }
  function fmtG(v, g, unit) { return unit === "%" || g.rg.pct ? pct(v, 1) : g.metric === "eps" ? "$" + v.toFixed(2) : money(v); }
  var STTXT = { met: ["Delivered", "g"], beat: ["Beat", "g"], miss: ["Missed", "b"], over: ["Over budget", "b"], under: ["Under budget", "n"], pending: ["Pending", "n"], na: ["Not comparable", "n"], up: ["Improving", "g"], down: ["Worsening", "b"], flat: ["Steady", "n"], none: ["No target stated", "n"] };
  function stChip(st) { var x = STTXT[st] || STTXT.na; return '<span class="ed-st ' + x[1] + '">' + x[0] + "</span>"; }
  function scoreRows(M) {
    var P = PR[M.co.ticker] || { list: [] }, G = [].concat.apply([], P.list.map(function (r) { return r.guide; }));
    var A = rows(M, "a"), last = A[A.length - 1], prev = A[A.length - 2];
    function latestG(metric, filt) { return G.filter(function (g) { return g.metric === metric && (!filt || filt(g)); }).sort(function (a, b) { return a.date < b.date ? 1 : -1; }); }
    function guideRow(title, measure, list) {
      var judged = list.map(function (g) { return { g: g, j: judge(M, g) }; }), done = judged.filter(function (x) { return x.j.st !== "pending"; })[0], open = judged.filter(function (x) { return x.j.st === "pending"; })[0];
      var main = done || open;
      if (!main) return { t: title, m: measure, st: "none", c: "No numeric target in the last " + P.list.length + " earnings releases.", a: "" };
      var g = main.g, j = main.j, tgt = g.rg.lo === g.rg.hi ? fmtG(g.rg.lo, g, g.growth ? "%" : "") : fmtG(g.rg.lo, g, g.growth ? "%" : "") + " – " + fmtG(g.rg.hi, g, g.growth ? "%" : "");
      return { t: title, m: measure, st: j.st, c: "“" + g.s + "”", src: "Earnings release " + g.date + " · " + g.accn, tgt: tgt + (g.per ? " (" + (g.per.q ? "Q" + g.per.q + " " : "FY") + g.per.fy + ")" : "") + (g.adj ? " · adjusted" : ""),
        a: j.act != null ? fmtG(j.act, g, j.unit) + (j.lab ? " (" + j.lab + ")" : "") : j.txt || "", note: j.txt && j.act != null ? j.txt : "", next: done && open ? open.g : null };
    }
    function trendRow(title, measure, k, lowerGood, fmt, stmts) {
      var L = A.filter(function (r) { return V(r, k) != null; }); if (L.length < 2) return { t: title, m: measure, st: "na", c: (stmts && stmts[0] ? "“" + stmts[0].s + "”" : "Not enough filed years to measure."), a: "" };
      var a = V(L[L.length - 1], k), b = V(L[L.length - 2], k), d = a - b, eps = Math.abs(b) * 0.02 + 1e-9, dir = Math.abs(d) <= eps ? "flat" : (d < 0) === !!lowerGood ? "up" : "down";
      return { t: title, m: measure, st: dir, c: stmts && stmts.length ? "“" + stmts[0].s + "”" : "No explicit commitment found in the releases — trend measured from the filings.", src: stmts && stmts.length ? "Earnings release " + stmts[0].date : "",
        tgt: "", a: L.slice(-4).map(function (r) { return r.label + " " + fmt(V(r, k)); }).join(" → ") };
    }
    var R = [];
    R.push(guideRow("Revenue growth targets", "Actual vs guidance", latestG("revenue")));
    var mg = latestG("margin").filter(function (g) { return g.rg.pct && /gross|operating|EBIT/i.test(g.s); }); R.push(mg.length ? guideRow("Margin improvement", "Actual margin vs target", mg) : trendRow("Margin improvement", (A.filter(function (r) { return V(r, "opm") != null; }).length >= 2 ? "Operating" : "Gross") + " margin trend (no target stated)", A.filter(function (r) { return V(r, "opm") != null; }).length >= 2 ? "opm" : "gm", false, function (v) { return pct(v); }));
    R.push(guideRow("CAPEX commitments", "Budget vs actual deployment", latestG("capex")));
    var ck = ["opexr", "sgar", "effr"].filter(function (k) { return A.filter(function (r) { return V(r, k) != null; }).length >= 2; })[0] || "opexr";
    R.push(trendRow("Cost efficiency", ck === "opexr" ? "Operating expenses vs revenue" : ck === "effr" ? "Non-interest expense vs revenue (efficiency ratio)" : "SG&A vs revenue", ck, true, function (v) { return pct(v); }));
    var deb = [].concat.apply([], P.list.map(function (r) { return r.debt; }));
    var nd = A.filter(function (r) { return V(r, "ndebt") != null; }), lev = last && V(last, "nd_ebitda");
    if (M.model && (M.model.kind === "financial" || M.model.kind === "insurer")) R.push({ t: "Debt reduction", m: "Net debt and leverage trend", st: "na", c: "Borrowing is the raw material of a bank or insurer; net debt is not a meaningful measure here.", a: "" });
    else { var dr = trendRow("Debt reduction", "Net debt and leverage trend", "ndebt", true, function (v) { return money(v, 1); }, deb); if (lev != null) dr.a += " · net debt / EBITDA " + x2(lev); R.push(dr); }
    var cap = [].concat.apply([], P.list.map(function (r) { return r.capital; }));
    var sr = { t: "Shareholder returns", m: "Dividends and buybacks", st: "flat", c: cap.length ? "“" + cap[0].s + "”" : "No statement on returns in the releases read.", src: cap.length ? "Earnings release " + cap[0].date : "",
      a: A.filter(function (r) { return V(r, "div") != null || V(r, "buyback") != null; }).slice(-4).map(function (r) { return r.label + " " + money((V(r, "div") || 0) + (V(r, "buyback") || 0), 1); }).join(" → ") };
    var s1 = last && V(last, "shret"), s0 = prev && V(prev, "shret"); sr.st = s1 == null ? "na" : s0 == null ? "flat" : s1 > s0 * 1.02 ? "up" : s1 < s0 * 0.98 ? "down" : "flat"; R.push(sr);
    var pj = [].concat.apply([], P.list.map(function (r) { return r.projects; }));
    R.push({ t: "Strategic projects", m: "Milestones vs delivery", st: pj.length ? "na" : "none", c: pj.length ? pj.slice(0, 3).map(function (x) { return "“" + x.s + "” (" + x.date + ")"; }).join("<br>") : "No milestone statements in the releases read.", raw: !!pj.length,
      a: pj.length ? "Company statements — delivery cannot be verified from filings" : "" });
    var eg = latestG("eps"); if (eg.length) R.splice(1, 0, guideRow("Earnings guidance", "EPS actual vs guidance", eg));
    return R;
  }

  /* ---------------- views ---------------- */
  function head(M, title, sub) {
    var st = state(M), R = st.R;
    var sel = '<select class="ed-sel" data-edi aria-label="Period">' + R.map(function (r, i) { return '<option value="' + i + '"' + (i === st.i ? " selected" : "") + ">" + esc(r.label) + "</option>"; }).join("") + "</select>";
    return '<header class="ed-hd"><div class="ed-ht"><b>' + esc(M.co.name) + "</b><span>" + esc(M.co.ticker) + (M.co.sicDescription ? " · " + esc(M.co.sicDescription) : "") + " · " + esc(title) + "</span></div>" +
      '<div class="ed-ctl"><span class="ed-seg" role="group" aria-label="View">' + [["q", "Quarter"], ["a", "Annual"], ["ttm", "TTM"]].map(function (x) { return '<button type="button" data-edv="' + x[0] + '" aria-pressed="' + (ST.v === x[0]) + '">' + x[1] + "</button>"; }).join("") + "</span>" + sel + "</div>" +
      '<div class="ed-leg"><span><i class="c"></i>Current period</span><span><i class="p"></i>Prior period</span><span><i class="g"></i>Favourable</span><span><i class="b"></i>Unfavourable</span>' + (sub ? "<em>" + sub + "</em>" : "") + "</div></header>";
  }
  var KPIS = [["rev", "Revenue", 0, "revenue"], ["gp", "Gross profit", 0, "gross"], ["ebitda", "EBITDA", 0, "m-ebitda"], ["opinc", "Operating income (EBIT)", 0, "operating"], ["ni", "Net income", 0, "fin-is"], ["eps_d", "Diluted EPS", 0, "eps"], ["fcf", "Free cash flow", 0, "fcf"]];
  function kpiTiles(M, st) {
    return '<div class="ed-kpis">' + KPIS.map(function (k) {
      var v = V(st.c, k[0]); if (v == null) return "";
      var g = st.p ? yoy(st.c, st.p, k[0]) : null, s = st.R.map(function (r) { return V(r, k[0]); }), fav = g == null ? 0 : g > 0.05 ? 1 : g < -0.05 ? -1 : 0, m = st.c.m[k[0]];
      return '<button type="button" class="ed-k" data-cocard="' + k[3] + '" data-utgo="company" title="' + esc(srcOf(m)) + '"><span class="ed-kl">' + k[1] + "</span>" +
        '<span class="ed-kv">' + (k[0] === "eps_d" ? (v < 0 ? "−$" : "$") + Math.abs(v).toFixed(2) : money(v)) + "</span>" + (m && m.st === "CALCULATED" ? '<span class="ed-kc">calculated</span>' : "") +
        '<span class="ed-kd">' + (g == null ? '<span class="ed-ch n">no comparable prior period</span>' : chg(g, "%", false, "vs " + st.p.label)) + "</span>" + spark(s, fav) + "</button>"; }).join("") + "</div>";
  }
  function bridgeSteps(r) {
    var rev = V(r, "rev"); if (rev == null) return null;
    var S = [{ label: "Revenue", v: rev, kind: "total" }], cogs = V(r, "cogs"), gp = V(r, "gp"), op = V(r, "opinc"), pt = V(r, "pretax"), tx = V(r, "tax"), ni = V(r, "ni");
    if (gp != null) { S.push({ label: "Cost of|revenue", v: -(rev - gp), kind: "delta" }); S.push({ label: "Gross|profit", v: gp, kind: "total" }); }
    var nie = V(r, "nonie"), pv = V(r, "prov");
    if (op == null && gp == null && nie != null && pt != null) {   /* banks: revenue net of interest expense → expenses → credit provisions → pretax */
      S.push({ label: "Non-interest|expense", v: -nie, kind: "delta" }); if (pv != null) S.push({ label: "Credit loss|provision", v: -pv, kind: "delta" });
      var rr = pt - (rev - nie - (pv || 0)); if (Math.abs(rr) > Math.abs(rev) * 0.0005) S.push({ label: "Other", v: rr, kind: "delta", t: "calculated remainder" }); op = null; S.push({ label: "Profit|before tax", v: pt, kind: "total" }); pt = null; }
    if (op != null) { var base = gp != null ? gp : rev, sga = V(r, "sga"), rnd = V(r, "rnd"), rest = base - op;
      if (sga != null && Math.abs(sga) < Math.abs(rest) * 1.02) { S.push({ label: "SG&A", v: -sga, kind: "delta" }); rest -= sga; }
      if (rnd != null && Math.abs(rnd) <= Math.abs(rest) * 1.02) { S.push({ label: "R&D", v: -rnd, kind: "delta" }); rest -= rnd; }
      if (Math.abs(rest) > Math.abs(rev) * 0.001) S.push({ label: gp != null ? "Other|operating" : "Operating|costs", v: -rest, kind: "delta", t: "calculated as the remainder" });
      S.push({ label: "Operating|income", v: op, kind: "total" }); }
    var ptDone = pt == null && V(r, "pretax") != null; pt = V(r, "pretax");
    if (pt != null && !ptDone) { var from = op != null ? op : gp != null ? gp : rev; if (Math.abs(pt - from) > Math.abs(rev) * 0.0005) S.push({ label: "Interest|& other", v: pt - from, kind: "delta", t: "calculated: profit before tax − operating income" }); S.push({ label: "Profit|before tax", v: pt, kind: "total" }); }
    if (ni != null) { var from2 = pt != null ? pt : op != null ? op : rev; if (tx != null && pt != null) { S.push({ label: "Tax", v: -tx, kind: "delta" }); var resid = ni - (pt - tx); if (Math.abs(resid) > Math.abs(rev) * 0.0005) S.push({ label: "Minority|& other", v: resid, kind: "delta", t: "calculated remainder" }); }
      else S.push({ label: "Other", v: ni - from2, kind: "delta" }); S.push({ label: "Net|income", v: ni, kind: "total" }); }
    return S.length > 2 ? S : null;
  }
  function analysis(M, st) {
    var vs = [["bridge", "Revenue → net profit"], ["trend", "Earnings trend"], ["cash", "Cash vs earnings"], ["mix", "Segment mix"]], body = "", c = st.c;
    if (ST.ana === "bridge") { var S = bridgeSteps(c), nm = V(c, "nm"), d = st.p ? V(c, "ni") - V(st.p, "ni") : null;
      body = S ? '<div class="ed-ban">' + (nm != null ? "Net margin " + pct(nm) : "") + (d != null && isFinite(d) ? ' <span class="' + (d >= 0 ? "g" : "b") + '">' + (d >= 0 ? "+" : "−") + money(Math.abs(d), 1) + " net income vs " + esc(st.p.label) + "</span>" : "") + "</div>" + waterfall(S, { label: "Revenue to net income, " + c.label }) : '<div class="ed-ph">The income statement lines for this bridge are not tagged in the filings.</div>'; }
    else if (ST.ana === "trend") body = multiLine(st.R, [["rev", "Revenue", CUR], ["gp", "Gross profit", "#e3a33b"], ["ni", "Net income", "#9b6cdc"]].filter(function (k) { return st.R.some(function (r) { return V(r, k[0]) != null; }); }), { label: "Revenue, gross profit and net income" });
    else if (ST.ana === "cash") body = gbars(st.R, [["ni", "Net income", "#9b6cdc"], ["cfo", "Operating cash flow", CUR], ["fcf", "Free cash flow", GOOD]], { label: "Cash flow against reported earnings" }) +
      '<p class="ed-n">Operating cash flow ÷ net income ' + (V(c, "cfoni") != null ? "<b>" + x2(V(c, "cfoni")) + "</b> in " + esc(c.label) : "— (net income not positive)") + ". Above 1× means profit is turning into cash.</p>";
    else { var sv = segView(M); if (sv.state !== "ok") body = segNote(sv); else { var T = SG.table(sv.M, "rev", ST.v === "q" ? "q" : "a"), names = {}; T.ids.forEach(function (id) { names[id] = sv.M.names[id].name; });
      body = T.ids.length ? stackCols(T.ends.slice(-8), T.ids, T.cell, names, { pct: true, label: (sv.M.basis === "geo" ? "Regional segment" : "Segment") + " share of revenue", lab: ST.v === "q" ? function (e) { return qLab(M, e); } : function (e) { return aLab(M, e); } }) : '<div class="ed-ph">No segment revenue tagged.</div>'; } }
    return '<section class="ed-p ed-ana"><div class="ed-ph2"><div><h3>Financial analysis</h3><small>' + esc(c.label) + " · selected view</small></div>" +
      '<span class="ed-vw" role="tablist">' + vs.map(function (x) { return '<button type="button" role="tab" data-eda="' + x[0] + '" aria-selected="' + (ST.ana === x[0]) + '">' + x[1] + "</button>"; }).join("") + "</span></div>" + body + "</section>";
  }
  function plPanel(M, st) {
    var c = st.c, p = st.p, R = st.R.slice(-12);
    var L = [["Revenue", "rev", null], ["Cost of revenue", "cogsr", true], ["Gross margin", "gm", false], ["SG&A", "sgar", true], ["R&D", "rndr", true], ["Operating margin", "opm", false], ["EBITDA margin", "ebitdam", false], ["Non-interest expense (efficiency)", "effr", true], ["Credit loss provision", "provr", true], ["Effective tax rate", "etr", true], ["Net margin", "nm", false], ["FCF margin", "fcfm", false]];
    var lo = Infinity, hi = -Infinity; R.forEach(function (r) { var a = V(r, "rev"), b = V(r, "rev") != null && V(r, "ni") != null ? V(r, "rev") - V(r, "ni") : null; [a, b].forEach(function (x) { if (x != null) { lo = Math.min(lo, x); hi = Math.max(hi, x); } }); });
    var pill = "";
    if (isFinite(lo)) { var W = 300, H = 150, y = function (v) { return 8 + (hi - v) / (hi - lo || 1) * (H - 16); }, bw = W / R.length;
      pill = '<svg class="ed-pill" viewBox="0 0 ' + W + " " + H + '" aria-label="Revenue, total costs and profit by period">' + R.map(function (r, i) { var rv = V(r, "rev"), ni = V(r, "ni"); if (rv == null || ni == null) return "";
        var ex = rv - ni, top = y(Math.max(rv, ex)), bot = y(Math.min(rv, ex)), x = i * bw + bw * 0.28, sel = r === c;
        return '<rect x="' + x.toFixed(1) + '" y="' + top.toFixed(1) + '" width="' + (bw * 0.44).toFixed(1) + '" height="' + Math.max(3, bot - top).toFixed(1) + '" rx="' + (bw * 0.22).toFixed(1) + '" fill="' + (ni >= 0 ? GOOD : BAD) + '" opacity="' + (sel ? 1 : 0.62) + '"' + (sel ? ' stroke="#e9eef6" stroke-width="2"' : "") + '><title>' + esc(r.label + ": revenue " + money(rv) + ", total costs " + money(ex) + ", net income " + money(ni)) + "</title></rect>"; }).join("") + "</svg>" +
        '<p class="ed-n">Each pill runs from total costs to revenue; its length is net income (green profit, red loss). Outlined: ' + esc(c.label) + ".</p>"; }
    var rowsH = L.map(function (l) { var v = l[1] === "rev" ? (V(c, "rev") != null ? 100 : null) : V(c, l[1]); if (v == null) return "";
      var d = p && l[2] !== null && V(p, l[1]) != null ? v - V(p, l[1]) : null;
      return "<tr><th>" + l[0] + "</th><td>" + pct(v) + "</td><td>" + (l[2] === null ? "" : chg(d, "bps", l[2])) + "</td></tr>"; }).join("");
    return '<section class="ed-p ed-pl"><div class="ed-ph2"><div><h3>Profit &amp; loss</h3><small>Share of revenue · change vs ' + (p ? esc(p.label) : "prior year") + "</small></div></div>" + pill +
      '<table class="ed-cs"><thead><tr><th>Line item</th><th>% of revenue</th><th>YoY</th></tr></thead><tbody>' + rowsH + "</tbody></table></section>";
  }
  function ringsRow(st) {
    var c = st.c, p = st.p, dd = function (k) { return p && V(c, k) != null && V(p, k) != null ? V(c, k) - V(p, k) : null; };
    var R = [["Gross margin", "gm", 100, function (v) { return pct(v); }], ["Net margin", "nm", 50, function (v) { return pct(v); }], ["Return on equity", "roe", 50, function (v) { return pct(v); }], ["ROIC", "roic", 40, function (v) { return pct(v); }], ["Current ratio", "cr", 3, function (v) { return v.toFixed(2); }], ["Quick ratio", "qr", 3, function (v) { return v.toFixed(2); }]];
    return '<div class="ed-rings">' + R.map(function (r) { var v = V(c, r[1]); if (v == null) return ""; var d = dd(r[1]);
      return ring(r[0], v, r[2], r[3], d == null ? "" : chg(d, r[1] === "cr" || r[1] === "qr" ? "x" : "pp", false, "YoY"), d == null ? null : d >= 0); }).join("") + "</div>";
  }
  function riskOpp(M, st) {
    var W = E.warnings(M).filter(function (w) { return w.status === "ACTIVE"; }).slice(0, 4), c = st.c, p = st.p, O = [];
    if (p) { var g = yoy(c, p, "rev"); if (g != null && g > 5) O.push("Revenue up " + pct(g) + " vs " + p.label + " [calculated]");
      var dm = V(c, "opm") != null && V(p, "opm") != null ? V(c, "opm") - V(p, "opm") : null; if (dm != null && dm > 0.5) O.push("Operating margin up " + dm.toFixed(1) + " pp to " + pct(V(c, "opm")) + " [calculated]");
      var fin = M.model && (M.model.kind === "financial" || M.model.kind === "insurer");
      var dn = !fin && V(c, "ndebt") != null && V(p, "ndebt") != null ? V(c, "ndebt") - V(p, "ndebt") : null; if (dn != null && dn < 0) O.push("Net debt down " + money(-dn, 1) + " vs " + p.label + " [calculated]"); }
    if (V(c, "cfoni") != null && V(c, "cfoni") > 1.1) O.push("Cash conversion " + x2(V(c, "cfoni")) + " — earnings are backed by cash [calculated]");
    var P = PR[M.co.ticker]; if (P && P.list.length) { var up = [].concat.apply([], P.list.slice(0, 1).map(function (r) { return r.guide; })).filter(function (g) { return /\b(rais|increas|up from)\w*/i.test(g.s); })[0]; if (up) O.push("Guidance raised: “" + up.s.slice(0, 180) + (up.s.length > 180 ? "…" : "") + "” [management guidance, " + up.date + "]"); }
    return '<section class="ed-p"><div class="ed-ph2"><div><h3>Risks, opportunities &amp; outlook</h3><small>Rule-based from the filings and the latest release</small></div></div><div class="ed-ro">' +
      '<div><h4 class="b">Risks</h4>' + (W.length ? W.map(function (w) { return '<p><b>' + esc(w.title) + "</b> — " + esc(w.text || "") + ' <small>[' + esc(w.severity || "") + ", " + esc(w.persistence || 1) + " qtr]</small></p>"; }).join("") : "<p>No early-warning rule is active.</p>") + "</div>" +
      '<div><h4 class="g">Opportunities</h4>' + (O.length ? O.map(function (o) { return "<p>" + esc(o) + "</p>"; }).join("") : "<p>No positive signal passes the rules this period.</p>") + "</div></div></section>";
  }
  function segSnap(M) {
    var sv = segView(M); if (sv.state !== "ok") return '<section class="ed-p"><div class="ed-ph2"><div><h3>Segments</h3></div></div>' + segNote(sv) + "</section>";
    var G = sv.M, S = segSummary(M, G, "a") || segSummary(M, G, "q"), other = G.basis === "geo" ? "prod" : SG.hasBreak(G, "prod") ? "prod" : "geo";
    var open = '<section class="ed-p" data-cocard="seg" data-utgo="company" role="button" tabindex="0">';
    if (!S) return open + '<div class="ed-ph2"><div><h3>Revenue breakdown</h3><small>Reports a single segment</small></div></div>' + brkMini(M, G, "prod") + brkMini(M, G, "geo") + "</section>";
    var top = S.L.slice().sort(function (a, b) { return (b.op || -1e99) - (a.op || -1e99); })[0], fast = S.L.filter(function (x) { return x.g != null; }).sort(function (a, b) { return b.g - a.g; })[0];
    return open + '<div class="ed-ph2"><div><h3>' + segTitle(G) + "</h3><small>" + esc(S.lab(S.e)) + " · " + (G.basis === "geo" ? "the company is run by region" : "from the filing’s segment note") + "</small></div></div>" +
      hbars(S.L.map(function (x, i) { return { label: x.name, v: x.rev, color: SEGC[i % SEGC.length], text: money(x.rev, 1) + (x.share != null ? " · " + x.share.toFixed(0) + "%" : "") }; })) +
      '<p class="ed-n">' + (top && top.op != null ? "Largest profit: <b>" + esc(top.name) + "</b> (" + money(top.op, 1) + "). " : "") + (fast ? "Fastest growth: <b>" + esc(fast.name) + "</b> (" + pct(fast.g) + ")." : "") + "</p>" + brkMini(M, G, other) + "</section>";
  }
  function scoreSnap(M) {
    var P = prLoad(M, 4); if (P.loading && !P.list.length) return '<section class="ed-p"><div class="ed-ph2"><div><h3>Management accountability</h3></div></div><div class="ed-ph"><i class="ux-spin"></i> Reading the latest earnings releases…</div></section>';
    var R = scoreRows(M);
    return '<section class="ed-p" data-cocard="score" data-utgo="company" role="button" tabindex="0"><div class="ed-ph2"><div><h3>Management accountability</h3><small>Commitments vs filed results · ' + P.list.length + " releases read</small></div></div>" +
      '<table class="ed-sc mini"><tbody>' + R.map(function (r) { return "<tr><th>" + esc(r.t) + "</th><td>" + stChip(r.st) + "</td></tr>"; }).join("") + "</tbody></table></section>";
  }
  function dash(M) {
    var st = state(M); if (!st.c) return '<div class="tile"><div class="ed-ph">No filed periods for this company.</div></div>';
    segLoad(M); prLoad(M, 4);
    return '<div class="ed no-nf">' + head(M, "Earnings intelligence dashboard", "Figures from SEC filings; hover any value for its source") + kpiTiles(M, st) +
      '<div class="ed-main">' + analysis(M, st) + plPanel(M, st) + "</div>" + ringsRow(st) +
      '<div class="ed-low">' + segSnap(M) + scoreSnap(M) + riskOpp(M, st) + "</div>" + foot(M, st) + "</div>";
  }
  function foot(M, st) {
    var acc = {}; Object.keys(st.c.m).forEach(function (k) { var s = st.c.m[k] && st.c.m[k].src; if (s && s.a) acc[s.a] = (s.f || "") + " " + s.a; });
    return '<p class="ed-src">Sources for ' + esc(st.c.label) + ": " + (Object.keys(acc).length ? Object.keys(acc).map(function (a) { return esc(acc[a]); }).join(" · ") : "SEC XBRL company facts") + ". Reported figures as filed; “calculated” figures show their formula on hover; no adjusted (non-GAAP) figures are mixed in.</p>";
  }

  /* ----- Segments ----- */
  function segCard(M) {
    var sv = segView(M), view = ST.sv === "q" ? "q" : "a";
    var hd = head(M, "Segment intelligence", sv.state === "ok" ? segWhy(M, sv.M) : "Segments as reported in the 10-K / 10-Q segment note");
    if (sv.state !== "ok") return '<div class="ed no-nf">' + hd + '<section class="ed-p">' + segNote(sv) + "</section></div>";
    var G = sv.M, brks = (G.basis === "geo" ? ["prod", "geo"] : ["geo", "prod"]).map(function (r) { return brkCard(M, G, r, view); }).join("");
    var S = segSummary(M, G, view);
    if (!S && G.single) return '<div class="ed no-nf">' + hd + '<section class="ed-p"><div class="ed-ph">' + esc(M.co.name) + " reports a single segment. Its revenue breakdowns follow.</div></section>" + brks + "</div>";
    if (!S) return '<div class="ed no-nf">' + hd + '<section class="ed-p"><div class="ed-ph">No segment revenue tagged for this view.</div></section>' + brks + "</div>";
    var T = S.T, ends = T.ends.slice(view === "q" ? -8 : -5), names = {}; T.ids.forEach(function (id) { names[id] = sv.M.names[id].name; });
    var tog = '<span class="ed-seg">' + [["a", "Annual"], ["q", "Quarterly"]].map(function (x) { return '<button type="button" data-edsv="' + x[0] + '" aria-pressed="' + (view === x[0]) + '">' + x[1] + "</button>"; }).join("") + "</span>";
    var lead = function (f, lab, fmt) { var L = S.L.filter(function (x) { return x[f] != null; }).sort(function (a, b) { return b[f] - a[f]; }); return L.length ? "<li><span>" + lab + "</span><b>" + esc(L[0].name) + "</b> " + fmt(L[0][f]) + "</li>" : ""; };
    var leaders = '<ul class="ed-lead">' + lead("rev", "Most revenue", function (v) { return money(v, 1); }) + lead("gp", "Most gross profit", function (v) { return money(v, 1); }) + lead("op", "Most " + S.profName.toLowerCase(), function (v) { return money(v, 1); }) +
      lead("drev", "Most incremental revenue", function (v) { return (v >= 0 ? "+" : "−") + money(Math.abs(v), 1); }) + lead("g", "Fastest growth", function (v) { return pct(v); }) + lead("m", "Best margin", function (v) { return pct(v); }) + "</ul>";
    /* periods across, fields down (UI protocol) */
    var tbl = function (key, title, fmt) { var X = SG.table(sv.M, key, view); if (!X.ids.length) return "";
      var e2 = X.ends.filter(function (e) { return ends.indexOf(e) >= 0; }); if (!e2.length) return "";
      return '<h4 class="ed-tt">' + title + '</h4><div class="tbl-scroll"><table class="ed-tb no-nf"><thead><tr><th></th>' + e2.map(function (e) { return "<th>" + esc(S.lab(e)) + "</th>"; }).join("") + "</tr></thead><tbody>" +
        X.ids.concat(X.recon).concat(X.total ? [X.total] : []).filter(function (id) { return e2.some(function (e) { var c = X.cell(id, e); return c && c.v !== 0; }); }).map(function (id) { var nm = sv.M.names[id], rc = nm.role !== "seg";
          return "<tr" + (rc ? ' class="rc"' : "") + "><th>" + esc(nm.name) + "</th>" + e2.map(function (e) { var c = X.cell(id, e); return "<td" + (c ? ' title="' + esc((c.concept || "") + " · " + c.form + " " + c.accn + (c.calc ? " · " + c.calc : "")) + '"' : "") + ">" + (c ? fmt(c.v) + (c.how === "CALCULATED" ? "*" : "") : "") + "</td>"; }).join("") + "</tr>"; }).join("") + "</tbody></table></div>"; };
    var consRev = rows(M, view === "q" ? "q" : "a").filter(function (r) { return r.end === S.e; })[0], recon = consRev && V(consRev, "rev") ? S.tot / V(consRev, "rev") * 100 : null;
    var ms = S.L.filter(function (x) { return x.m != null; });
    var bub = S.L.filter(function (x) { return x.g != null && x.m != null && x.rev > 0; }).map(function (x, i) { return { name: x.name, x: x.g, y: x.m, r: x.rev, color: SEGC[S.L.indexOf(x) % SEGC.length] }; });
    return '<div class="ed no-nf">' + hd + '<section class="ed-p"><div class="ed-ph2"><div><h3>' + segTitle(G) + ": who earns the money</h3><small>" + esc(S.lab(S.e)) + (S.ePrev ? " vs " + esc(S.lab(S.ePrev)) : "") + "</small></div>" + tog + "</div>" + leaders +
      (recon != null ? '<p class="ed-n">Segments add up to ' + recon.toFixed(1) + "% of consolidated revenue (" + money(V(consRev, "rev"), 1) + "); the rest is intersegment eliminations and corporate items shown below.</p>" : "") + "</section>" +
      '<div class="ed-main2"><section class="ed-p"><div class="ed-ph2"><div><h3>Revenue contribution</h3><small>Share of segment revenue by period</small></div></div>' + stackCols(ends, T.ids, T.cell, names, { pct: true, label: "Segment revenue mix", lab: S.lab }) + "</section>" +
      '<section class="ed-p"><div class="ed-ph2"><div><h3>Growth vs profitability</h3><small>Bubble size = revenue · ' + esc(S.profName.toLowerCase()) + " margin</small></div></div>" + (bub.length ? bubble(bub, { yl: S.profName + " margin", label: "Segment growth versus margin" }) : '<div class="ed-ph">Needs two comparable periods and a tagged segment profit.</div>') + "</section></div>" +
      (ms.length ? '<section class="ed-p"><div class="ed-ph2"><div><h3>' + esc(S.profName) + " margin by segment</h3><small>" + esc(S.lab(S.e)) + (S.ePrev ? " · change vs " + esc(S.lab(S.ePrev)) : "") + "</small></div></div>" +
        '<table class="ed-cs"><thead><tr><th>Segment</th><th>Revenue</th><th>Share</th><th>Growth</th><th>' + esc(S.profName) + "</th><th>Margin</th><th>Margin change</th><th>Share of segment profit</th></tr></thead><tbody>" +
        (function () { var tp = S.L.reduce(function (a, x) { return a + (x.op > 0 ? x.op : 0); }, 0); return S.L.map(function (x) { return "<tr><th>" + esc(x.name) + "</th><td>" + money(x.rev, 1) + "</td><td>" + (x.share != null ? x.share.toFixed(1) + "%" : "—") + "</td><td>" + chg(x.g, "%") + "</td><td>" + money(x.op, 1) + "</td><td>" + pct(x.m) + "</td><td>" + (x.m != null && x.m0 != null ? chg(x.m - x.m0, "bps") : "—") + "</td><td>" + (x.op != null && tp ? (Math.max(0, x.op) / tp * 100).toFixed(0) + "%" : "—") + "</td></tr>"; }).join(""); })() + "</tbody></table></section>" : "") +
      '<section class="ed-p"><div class="ed-ph2"><div><h3>Segment tables</h3><small>As tagged in the filings · * = calculated (full year − nine months) · hover a figure for its concept and filing</small></div></div>' +
      tbl("rev", "Revenue", function (v) { return money(v, 1); }) + tbl("gp", "Gross profit", function (v) { return money(v, 1); }) + tbl("op", "Segment profit", function (v) { return money(v, 1); }) + tbl("pbt", "Profit before tax", function (v) { return money(v, 1); }) +
      tbl("da", "Depreciation & amortization", function (v) { return money(v, 1); }) + tbl("capex", "Capital expenditure", function (v) { return money(v, 1); }) + tbl("assets", "Segment assets", function (v) { return money(v, 1); }) + "</section>" + brks +
      '<p class="ed-src">Read from ' + sv.S.files.map(function (f) { return esc(f.form + " " + f.period + " · " + f.accn); }).join(" · ") + ". Segment names come from the company’s own XBRL member names. Nothing is allocated across segments here.</p></div>";
  }

  /* ----- CAPEX & capital efficiency ----- */
  function capexCard(M) {
    var A = rows(M, "a"), Q = rows(M, "ttm"), last = A[A.length - 1];
    var hd = head(M, "CAPEX & capital efficiency", "Annual figures as filed; ratios calculated");
    if (!A.length) return '<div class="ed no-nf">' + hd + '<section class="ed-p"><div class="ed-ph">No annual figures on file.</div></section></div>';
    var cg = cagr(A, "capex"), rg = cagr(A, "rev");
    var tbl = function (L, keys) { return '<div class="tbl-scroll"><table class="ed-tb no-nf"><thead><tr><th></th>' + L.map(function (r) { return "<th>" + esc(r.label) + "</th>"; }).join("") + "</tr></thead><tbody>" +
      keys.map(function (k) { if (!L.some(function (r) { return V(r, k[0]) != null; })) return ""; return "<tr><th>" + k[1] + "</th>" + L.map(function (r) { var v = V(r, k[0]), m = r.m[k[0]]; return '<td title="' + esc(srcOf(m)) + '">' + (v == null ? "" : k[2](v)) + "</td>"; }).join("") + "</tr>"; }).join("") + "</tbody></table></div>"; };
    var mm = function (v) { return money(v, 1); }, pp = function (v) { return pct(v); };
    var sv = segView(M), segH = "";
    if (sv.state === "ok") { var S = segSummary(M, sv.M, "a"); if (S && S.L.some(function (x) { return x.capex != null || x.da != null || x.assets != null; })) {
      var C = [["CAPEX", "capex", function (v) { return money(v, 1); }], ["D&amp;A", "da", function (v) { return money(v, 1); }], ["CAPEX ÷ D&amp;A", "cda", x2], ["Segment profit", "op", function (v) { return money(v, 1); }],
        ["Cash proxy*", "cash", function (v) { return '<span class="' + (v >= 0 ? "g" : "b") + '">' + money(v, 1) + "</span>"; }], ["Segment assets", "assets", function (v) { return money(v, 1); }], ["Return on segment assets", "roa", function (v) { return pct(v); }]]
        .filter(function (c) { return S.L.some(function (x) { return x[c[1]] != null; }); });
      var noCap = !S.L.some(function (x) { return x.capex != null; });
      segH = '<section class="ed-p"><div class="ed-ph2"><div><h3>Capital by segment</h3><small>' + esc(S.lab(S.e)) + " · only what the company discloses per segment</small></div></div>" +
        '<table class="ed-cs"><thead><tr><th>Segment</th>' + C.map(function (c) { return "<th>" + c[0] + "</th>"; }).join("") + "</tr></thead><tbody>" +
        S.L.map(function (x) { return "<tr><th>" + esc(x.name) + "</th>" + C.map(function (c) { return "<td>" + (x[c[1]] != null ? c[2](x[c[1]]) : "—") + "</td>"; }).join("") + "</tr>"; }).join("") + "</tbody></table>" +
        (noCap ? '<p class="ed-n">' + esc(M.co.name) + " does not disclose CAPEX by segment in its filings, so which segment consumes capital cannot be shown; consolidated CAPEX is not spread across segments.</p>" :
          '<p class="ed-n">*Cash proxy = segment profit + D&amp;A − CAPEX (calculated; ignores working capital and tax). Positive = the segment funds itself and more; negative = it consumes capital.</p>') + "</section>"; } }
    else segH = '<section class="ed-p"><div class="ed-ph2"><div><h3>Capital by segment</h3></div></div>' + segNote(sv) + "</section>";
    var verdict = [];
    if (cg && rg) verdict.push("CAPEX has grown " + pct(cg.v) + " a year against revenue " + pct(rg.v) + " a year (" + esc(cg.from) + "–" + esc(cg.to) + ", calculated) — " + (rg.v >= cg.v ? "investment is keeping pace with or trailing sales growth." : "investment is running ahead of sales growth; returns should follow."));
    if (last && V(last, "capexda") != null) verdict.push("CAPEX is " + x2(V(last, "capexda")) + " depreciation in " + last.label + " — " + (V(last, "capexda") > 1.2 ? "building the asset base (growth spending)." : V(last, "capexda") < 0.9 ? "below the rate assets wear out; watch for under-investment." : "roughly maintaining the asset base."));
    return '<div class="ed no-nf">' + hd + '<div class="ed-main2"><section class="ed-p"><div class="ed-ph2"><div><h3>CAPEX vs depreciation</h3><small>Annual</small></div></div>' + gbars(A, [["capex", "CAPEX", "#e3a33b"], ["da", "D&A", PRI], ["fcf", "Free cash flow", GOOD]], { label: "Capex, D&A and FCF" }) + "</section>" +
      '<section class="ed-p"><div class="ed-ph2"><div><h3>Returns on capital</h3><small>Trailing twelve months</small></div></div>' + multiLine(Q, [["roic", "ROIC", CUR], ["roe", "ROE", "#9b6cdc"]].filter(function (k) { return Q.some(function (r) { return V(r, k[0]) != null; }); }), { fmt: function (v) { return pct(v, 0); }, label: "ROIC and ROE" }) + "</section></div>" +
      '<section class="ed-p"><div class="ed-ph2"><div><h3>Capital efficiency</h3><small>Hover a figure for its source or formula</small></div></div>' +
      tbl(A, [["capex", "CAPEX", mm], ["capexr", "CAPEX % of revenue", pp], ["da", "Depreciation & amortization", mm], ["capexda", "CAPEX ÷ D&A", x2], ["acq", "Acquisitions (cash)", mm], ["rnd", "R&D", mm], ["fcf", "Free cash flow after CAPEX", mm], ["fcfm", "FCF margin", pp], ["roic", "ROIC (TTM, at year end)", pp], ["at", "Asset turnover (TTM)", x2]]) +
      (verdict.length ? '<ul class="ed-int">' + verdict.map(function (v) { return "<li>" + v + ' <small>[interpretation]</small></li>'; }).join("") + "</ul>" : "") +
      '<p class="ed-n">Maintenance vs growth CAPEX is not split in the filings. As an <b>estimate</b>, D&amp;A stands in for maintenance spending, so growth CAPEX ≈ CAPEX − D&amp;A' + (last && V(last, "capex") != null && V(last, "da") != null ? " = " + money(V(last, "capex") - V(last, "da"), 1) + " in " + esc(last.label) : "") + " (estimate).</p></section>" + segH + "</div>";
  }

  /* ----- Earnings quality & financial health ----- */
  function qualityCard(M) {
    var A = rows(M, "a"), Q = rows(M, "q"), T = rows(M, "ttm"), lt = T[T.length - 1];
    var hd = head(M, "Earnings quality & financial health", "Cash backing, working capital, debt, liquidity and one-off items");
    var mm = function (v) { return money(v, 1); }, pp = function (v) { return pct(v); }, dd = function (v) { return v.toFixed(0) + " d"; };
    var tbl = function (L, keys) { return '<div class="tbl-scroll"><table class="ed-tb no-nf"><thead><tr><th></th>' + L.map(function (r) { return "<th>" + esc(r.label) + "</th>"; }).join("") + "</tr></thead><tbody>" +
      keys.map(function (k) { if (!L.some(function (r) { return V(r, k[0]) != null; })) return ""; return "<tr><th>" + k[1] + "</th>" + L.map(function (r) { var v = V(r, k[0]); return '<td title="' + esc(srcOf(r.m[k[0]])) + '">' + (v == null ? "" : k[2](v)) + "</td>"; }).join("") + "</tr>"; }).join("") + "</tbody></table></div>"; };
    var acc = lt && V(lt, "ni") != null && V(lt, "cfo") != null && V(lt, "assets") ? (V(lt, "ni") - V(lt, "cfo")) / V(lt, "assets") * 100 : null;
    var gwA = lt && V(lt, "gw") != null && V(lt, "assets") ? V(lt, "gw") / V(lt, "assets") * 100 : null;
    var dil = (function () { var q = Q[Q.length - 1], y = Q[Q.length - 5]; return q && y && V(q, "sh_d") && V(y, "sh_d") ? (V(q, "sh_d") / V(y, "sh_d") - 1) * 100 : null; })();
    var pts = [];
    if (lt && V(lt, "cfoni") != null) pts.push([V(lt, "cfoni") >= 1 ? "g" : V(lt, "cfoni") >= 0.8 ? "n" : "b", "Cash conversion (TTM operating cash flow ÷ net income): <b>" + x2(V(lt, "cfoni")) + "</b>"]);
    if (acc != null) pts.push([Math.abs(acc) < 5 ? "g" : acc > 10 ? "b" : "n", "Accruals ratio (TTM net income − operating cash flow, ÷ total assets): <b>" + pct(acc) + "</b> — high positive accruals mean profit is running ahead of cash"]);
    if (gwA != null) pts.push([gwA > 40 ? "b" : "n", "Goodwill is <b>" + pct(gwA) + "</b> of total assets"]);
    if (dil != null) pts.push([dil > 2 ? "b" : dil < -1 ? "g" : "n", Math.abs(dil) < 0.05 ? "Diluted share count unchanged over the year" : "Diluted share count " + (dil >= 0 ? "up " : "down ") + pct(Math.abs(dil)) + " in a year" + (dil < 0 ? " (buybacks)" : " (dilution)")]);
    if (lt && V(lt, "nd_ebitda") != null) pts.push([V(lt, "nd_ebitda") > 3 ? "b" : V(lt, "nd_ebitda") < 1.5 ? "g" : "n", "Net debt ÷ TTM EBITDA: <b>" + x2(V(lt, "nd_ebitda")) + "</b>"]);
    if (lt && V(lt, "int_cov") != null) pts.push([V(lt, "int_cov") < 3 ? "b" : V(lt, "int_cov") > 8 ? "g" : "n", "Interest cover (TTM EBIT ÷ interest): <b>" + x2(V(lt, "int_cov")) + "</b>"]);
    var W = E.warnings(M).filter(function (w) { return w.status === "ACTIVE"; });
    return '<div class="ed no-nf">' + hd + '<section class="ed-p"><div class="ed-ph2"><div><h3>Quality checks</h3><small>' + (lt ? esc(lt.label) : "") + " · calculated from filed figures</small></div></div>" +
      '<ul class="ed-chk">' + pts.map(function (p) { return '<li class="' + p[0] + '">' + p[1] + "</li>"; }).join("") + "</ul>" +
      (W.length ? '<h4 class="ed-tt">Active early-warning rules</h4><ul class="ed-chk">' + W.map(function (w) { return '<li class="b"><b>' + esc(w.title) + "</b> — " + esc(w.text || "") + " <small>[" + esc(w.severity) + ", " + w.persistence + " qtr]</small></li>"; }).join("") + "</ul>" : "") + "</section>" +
      '<div class="ed-main2"><section class="ed-p"><div class="ed-ph2"><div><h3>Cash vs reported earnings</h3><small>Annual</small></div></div>' + gbars(A, [["ni", "Net income", "#9b6cdc"], ["cfo", "Operating cash flow", CUR]], { label: "Net income and operating cash flow" }) + "</section>" +
      '<section class="ed-p"><div class="ed-ph2"><div><h3>Working-capital days</h3><small>Quarterly</small></div></div>' + multiLine(Q, [["dso", "Receivable days", CUR], ["dio", "Inventory days", "#e3a33b"], ["dpo", "Payable days", PRI]].filter(function (k) { return Q.some(function (r) { return V(r, k[0]) != null; }); }), { fmt: function (v) { return v.toFixed(0) + "d"; }, label: "Working capital days" }) + "</section></div>" +
      '<section class="ed-p"><div class="ed-ph2"><div><h3>Health table</h3><small>Annual · hover for the source</small></div></div>' +
      tbl(A, [["ni", "Net income", mm], ["cfo", "Operating cash flow", mm], ["cfoni", "Cash conversion", x2], ["ar", "Receivables (year end)", mm], ["inv", "Inventory (year end)", mm], ["gdebt", "Gross debt", mm], ["ndebt", "Net debt", mm], ["intexp", "Interest expense", mm], ["int_cov", "Interest cover", x2], ["cr", "Current ratio", x2], ["qr", "Quick ratio", x2], ["gw", "Goodwill", mm], ["impair", "Impairments", mm], ["restr", "Restructuring charges", mm], ["sbc", "Share-based pay", mm], ["sh_d", "Diluted shares", function (v) { return (v / 1e6).toFixed(0) + "M"; }]]) + "</section></div>";
  }

  /* ----- Management accountability ----- */
  function scoreCard(M) {
    var P = prLoad(M, 8), hd = head(M, "Management & accountability", "Statements from the company’s earnings releases (8-K exhibit 99.1) set against the filed results");
    if (P.loading && !P.list.length) return '<div class="ed no-nf">' + hd + '<section class="ed-p"><div class="ed-ph"><i class="ux-spin"></i> Reading up to 8 earnings releases…</div></section></div>';
    if (!P.list.length) return '<div class="ed no-nf">' + hd + '<section class="ed-p"><div class="ed-ph">' + esc(P.err || "No earnings releases could be read.") + "</div></section></div>";
    var R = scoreRows(M), tally = { g: 0, b: 0, n: 0 }; R.forEach(function (r) { tally[(STTXT[r.st] || STTXT.na)[1]]++; });
    var Q = [].concat.apply([], P.list.map(function (r) { return r.quotes.map(function (q) { return Object.assign({ date: r.date }, q); }); }));
    var who = {}; Q.forEach(function (q) { var k = q.who; if (!who[k]) who[k] = { role: q.role, n: 0, last: q.date }; who[k].n++; });
    var G = [].concat.apply([], P.list.map(function (r) { return r.guide; }));
    return '<div class="ed no-nf">' + hd + '<section class="ed-p"><div class="ed-ph2"><div><h3>Accountability scorecard</h3><small>' + P.list.length + " releases read (" + esc(P.list[P.list.length - 1].date) + " to " + esc(P.list[0].date) + ") · " + tally.g + " favourable · " + tally.b + " unfavourable · " + tally.n + " neutral or pending</small></div></div>" +
      '<div class="tbl-scroll"><table class="ed-sc"><thead><tr><th>Management commitment</th><th>What is measured</th><th>Commitment (company’s words)</th><th>Target</th><th>Actual (filed)</th><th>Status</th></tr></thead><tbody>' +
      R.map(function (r) { return "<tr><th>" + esc(r.t) + "</th><td>" + esc(r.m) + '</td><td class="q">' + (r.raw ? r.c : esc(r.c)) + (r.src ? "<small>" + esc(r.src) + "</small>" : "") + (r.note ? "<small>" + esc(r.note) + "</small>" : "") +
        (r.next ? "<small>Open target: “" + esc(r.next.s.slice(0, 160)) + (r.next.s.length > 160 ? "…" : "") + "” (" + esc(r.next.date) + ")</small>" : "") + "</td><td>" + esc(r.tgt || "") + "</td><td>" + esc(r.a || "") + "</td><td>" + stChip(r.st) + "</td></tr>"; }).join("") + "</tbody></table></div>" +
      '<p class="ed-n">Targets are read by rule from the release text; actuals are the GAAP figures in the 10-K / 10-Q. Adjusted (non-GAAP) targets are not judged against GAAP results. Strategic milestones are the company’s own statements and cannot be verified from filings.</p></section>' +
      '<div class="ed-main2"><section class="ed-p"><div class="ed-ph2"><div><h3>Leadership on the record</h3><small>Quoted in the releases</small></div></div>' +
      (Object.keys(who).length ? '<ul class="ed-who">' + Object.keys(who).map(function (k) { return "<li><b>" + esc(k) + "</b><span>" + esc(who[k].role) + "</span><small>quoted in " + who[k].n + " release" + (who[k].n > 1 ? "s" : "") + ", latest " + esc(who[k].last) + "</small></li>"; }).join("") + "</ul>" : '<div class="ed-ph">No attributed quotes found.</div>') +
      Q.slice(0, 4).map(function (q) { return '<blockquote class="ed-q">“' + esc(q.q.length > 420 ? q.q.slice(0, 419) + "…" : q.q) + "”<cite>— " + esc(q.who) + ", " + esc(q.role) + " · release of " + esc(q.date) + "</cite></blockquote>"; }).join("") + "</section>" +
      '<section class="ed-p"><div class="ed-ph2"><div><h3>Guidance history</h3><small>Every numeric outlook statement found, newest first</small></div></div>' +
      (G.length ? '<ul class="ed-gh">' + G.slice(0, 14).map(function (g) { var j = judge(M, g); return "<li>" + stChip(j.st) + " <b>" + esc(g.metric.toUpperCase()) + "</b> " + esc(g.s.slice(0, 260)) + (g.s.length > 260 ? "…" : "") + " <small>" + esc(g.date) + (j.act != null ? " · actual " + esc(fmtG(j.act, g, j.unit)) + " (" + esc(j.lab) + ")" : "") + "</small></li>"; }).join("") + "</ul>" : '<div class="ed-ph">No numeric guidance statements in the releases read.</div>') + "</section></div></div>";
  }

  /* ----- Final research summary ----- */
  function summaryCard(M) {
    var hd = head(M, "Investment research summary", "Reported facts, calculations, management guidance and interpretation kept apart");
    var A = rows(M, "a"), T = rows(M, "ttm"), lt = T[T.length - 1], la = A[A.length - 1], pa = A[A.length - 2], sv = segView(M), S = sv.state === "ok" ? segSummary(M, sv.M, "a") : null;
    var P = prLoad(M, 8), tag = function (t) { return ' <span class="ed-tag ' + t + '">' + { f: "Reported fact", c: "Calculated", g: "Management guidance", i: "Interpretation" }[t] + "</span>"; };
    var src = function (r, k) { var m = r && r.m[k]; return m && m.src && m.src.a ? ' <small class="ed-sr">' + esc((m.src.f || "") + " · " + m.src.a) + "</small>" : ""; };
    var Qs = [];
    /* 1 strongest / weakest segments */
    if (S && S.L.length > 1) { var bym = S.L.filter(function (x) { return x.m != null; }).sort(function (a, b) { return b.m - a.m; });
      Qs.push(["Strongest and weakest segments", bym.length ? "<p><b>" + esc(bym[0].name) + "</b> has the highest " + esc(S.profName.toLowerCase()) + " margin (" + pct(bym[0].m) + ") and <b>" + esc(bym[bym.length - 1].name) + "</b> the lowest (" + pct(bym[bym.length - 1].m) + ") in " + esc(S.lab(S.e)) + "." + tag("c") + "</p>" : "<p>Segment profit is not tagged.</p>"]); }
    else Qs.push(["Strongest and weakest segments", "<p>" + (sv.state === "loading" ? "Segment tables are loading…" : sv.state === "service" ? "Segment figures need the data-service update." : "Single reportable segment, or no segment table in the filings.") + "</p>"]);
    /* 2 sources of growth */
    var g2 = [];
    if (la && pa) { var rg = yoy(la, pa, "rev"), ng = yoy(la, pa, "ni"); if (rg != null) g2.push("Revenue " + (rg >= 0 ? "grew " : "fell ") + pct(Math.abs(rg)) + " in " + esc(la.label) + " to " + money(V(la, "rev"), 1) + "." + src(la, "rev") + tag("f")); if (ng != null) g2.push("Net income " + (ng >= 0 ? "rose " : "fell ") + pct(Math.abs(ng)) + "." + tag("c")); }
    if (S) { var inc = S.L.filter(function (x) { return x.drev != null; }).sort(function (a, b) { return b.drev - a.drev; }); if (inc.length) g2.push("Largest contributor to revenue change: <b>" + esc(inc[0].name) + "</b> (" + (inc[0].drev >= 0 ? "+" : "−") + money(Math.abs(inc[0].drev), 1) + ")." + tag("c"));
      var incp = S.L.filter(function (x) { return x.dop != null; }).sort(function (a, b) { return b.dop - a.dop; }); if (incp.length) g2.push("Largest contributor to profit change: <b>" + esc(incp[0].name) + "</b> (" + (incp[0].dop >= 0 ? "+" : "−") + money(Math.abs(incp[0].dop), 1) + ")." + tag("c")); }
    Qs.push(["Main sources of revenue and profit growth", g2.length ? "<p>" + g2.join("</p><p>") + "</p>" : "<p>Two full years are needed.</p>"]);
    /* 3 margins & capital efficiency */
    var g3 = []; if (lt && V(lt, "opm") != null) g3.push("Consolidated operating margin " + pct(V(lt, "opm")) + " (" + esc(lt.label) + ")." + tag("c")); if (lt && V(lt, "roic") != null) g3.push("ROIC " + pct(V(lt, "roic")) + "." + tag("c"));
    if (S) { var ra = S.L.filter(function (x) { return x.roa != null; }).sort(function (a, b) { return b.roa - a.roa; }); if (ra.length) g3.push("Best return on segment assets: <b>" + esc(ra[0].name) + "</b> (" + pct(ra[0].roa) + ")." + tag("c")); }
    Qs.push(["Best margins and capital efficiency", "<p>" + (g3.join("</p><p>") || "Not enough tagged data.") + "</p>"]);
    /* 4 capex effectiveness */
    var cg = cagr(A, "capex"), rc = cagr(A, "rev"), g4 = [];
    if (la && V(la, "capexda") != null) g4.push("CAPEX was " + x2(V(la, "capexda")) + " depreciation in " + esc(la.label) + "." + tag("c"));
    if (cg && rc) g4.push("CAPEX compound growth " + pct(cg.v) + " a year vs revenue " + pct(rc.v) + " (" + esc(cg.from) + "–" + esc(cg.to) + ")." + tag("c") + (rc.v >= cg.v ? " Investment is translating into sales at least as fast as it grows." : " Spending is growing faster than sales — the return is still to show.") + tag("i"));
    var capG = P.list.length ? [].concat.apply([], P.list.slice(0, 2).map(function (r) { return r.guide; })).filter(function (g) { return g.metric === "capex"; })[0] : null; if (capG) g4.push("“" + esc(capG.s) + "”" + tag("g") + ' <small class="ed-sr">release ' + esc(capG.date) + "</small>");
    Qs.push(["CAPEX effectiveness and future investment needs", "<p>" + (g4.join("</p><p>") || "Not enough tagged data.") + "</p>"]);
    /* 5 management */
    var SR = P.list.length ? scoreRows(M) : [], GD = SR.filter(function (r) { return /^(met|beat|miss|over|under)$/.test(r.st); }), met = GD.filter(function (r) { return r.st === "met" || r.st === "beat" || r.st === "under"; }).length, miss = GD.length - met,
      up = SR.filter(function (r) { return r.st === "up"; }).length, dn = SR.filter(function (r) { return r.st === "down"; }).length, pend = SR.filter(function (r) { return r.st === "pending"; }).length;
    Qs.push(["Management execution and credibility", P.loading && !P.list.length ? "<p>Reading the releases…</p>" : SR.length ? "<p>Guidance that can be checked: " + met + " delivered, " + miss + " missed" + (pend ? ", " + pend + " still open" : "") + "; measured trends: " + up + " improving, " + dn + " worsening." + tag("c") + " " +
      (!GD.length ? "No past target has come due in the releases read, so credibility cannot be scored yet." : miss === 0 ? "Management has delivered what it guided." : miss > met ? "More targets were missed than met — treat the next guide with caution." : "A mixed record on guidance.") + tag("i") + "</p>" : "<p>No releases could be read.</p>"]);
    /* 6 risks & opportunities */
    var W = E.warnings(M).filter(function (w) { return w.status === "ACTIVE"; });
    Qs.push(["Key financial risks and growth opportunities", "<p>" + (W.length ? W.slice(0, 3).map(function (w) { return "<b>" + esc(w.title) + "</b>: " + esc(w.text || ""); }).join("</p><p>") + tag("c") : "No early-warning rule is active." + tag("c")) + "</p>"]);
    /* 7 sustainability */
    var g7 = []; if (lt && V(lt, "cfoni") != null) g7.push("TTM cash conversion " + x2(V(lt, "cfoni")) + (V(lt, "cfoni") >= 1 ? " — earnings are cash-backed." : " — part of earnings has not yet turned into cash.") + tag("c"));
    if (la && (V(la, "impair") || V(la, "restr"))) g7.push("One-off charges in " + esc(la.label) + ": " + [V(la, "impair") ? "impairments " + money(V(la, "impair"), 1) : "", V(la, "restr") ? "restructuring " + money(V(la, "restr"), 1) : ""].filter(Boolean).join(", ") + "." + tag("f"));
    var fg = P.list.length ? [].concat.apply([], P.list.slice(0, 1).map(function (r) { return r.guide; })).filter(function (g) { return g.metric === "eps" || g.metric === "revenue"; })[0] : null; if (fg) g7.push("Forward driver — “" + esc(fg.s) + "”" + tag("g"));
    Qs.push(["Earnings sustainability and forward drivers", "<p>" + (g7.join("</p><p>") || "Not enough data.") + "</p>"]);
    return '<div class="ed no-nf">' + hd + '<section class="ed-p"><ol class="ed-sum">' + Qs.map(function (q) { return "<li><h4>" + q[0] + "</h4>" + q[1] + "</li>"; }).join("") + "</ol>" +
      '<p class="ed-n">Every statement is tagged: <span class="ed-tag f">Reported fact</span> as filed with the SEC, <span class="ed-tag c">Calculated</span> from filed figures, <span class="ed-tag g">Management guidance</span> quoted from an earnings release, <span class="ed-tag i">Interpretation</span> by fixed rule. Not investment advice.</p></section></div>';
  }

  /* ---------------- events ---------------- */
  doc.addEventListener("click", function (ev) {
    var b = ev.target.closest && ev.target.closest("[data-edv],[data-eda],[data-edsv]"); if (!b) return;
    if (b.hasAttribute("data-edv")) { ST.v = b.getAttribute("data-edv"); ST.i = null; }
    if (b.hasAttribute("data-eda")) ST.ana = b.getAttribute("data-eda");
    if (b.hasAttribute("data-edsv")) ST.sv = b.getAttribute("data-edsv");
    save(); rerender();
  });
  doc.addEventListener("change", function (ev) { var s = ev.target; if (!s || !s.hasAttribute || !s.hasAttribute("data-edi")) return; ST.i = +s.value; ST.lab = s.options[s.selectedIndex].text; rerender(); });

  var css = doc.createElement("style");
  css.textContent = [
    ".ed{display:flex;flex-direction:column;gap:12px;min-width:0}",
    ".ed-hd{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px 16px;align-items:center;padding:12px 16px;border-radius:12px;background:linear-gradient(120deg,#162d52,#1d3b66 60%,#24467a);color:#fff}",
    ".ed-ht b{display:block;font-size:22px;font-weight:700;letter-spacing:-.01em;line-height:1.15}.ed-ht span{font-size:12.5px;color:#c8d6ee}",
    ".ed-ctl{display:flex;gap:8px;align-items:center;flex-wrap:wrap;justify-content:flex-end}.ed-seg{display:inline-flex;border:1px solid rgba(255,255,255,.25);border-radius:8px;overflow:hidden}",
    ".ed-seg button{background:transparent;border:0;color:#dbe6f7;padding:6px 12px;font-weight:600;font-size:12.5px;font-family:inherit;cursor:pointer}.ed-seg button[aria-pressed=true]{background:#fff;color:#16294a}",
    ".ed-sel{background:#fff;color:#16294a;border:0;border-radius:7px;padding:6px 8px;font-weight:600;font-size:12.5px;font-family:inherit}",
    ".ed-leg{grid-column:1/-1;display:flex;flex-wrap:wrap;gap:4px 16px;font-size:12px;color:#c8d6ee}.ed-leg span{display:inline-flex;align-items:center;gap:6px}.ed-leg i{width:10px;height:10px;border-radius:50%;display:inline-block}",
    ".ed-leg i.c{background:" + CUR + "}.ed-leg i.p{background:" + PRI + "}.ed-leg i.g{background:" + GOOD + "}.ed-leg i.b{background:" + BAD + "}.ed-leg em{margin-left:auto;font-style:normal;opacity:.85}",
    ".ed-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px}",
    ".ed-k{position:relative;display:flex;flex-direction:column;align-items:flex-start;gap:2px;text-align:left;padding:12px 14px 8px;border-radius:12px;border:1px solid var(--edb,rgba(130,170,230,.16));background:var(--edc,rgba(14,22,36,.65));color:inherit;font-family:inherit;cursor:pointer;min-width:0}",
    ".ed-k:hover{border-color:rgba(79,143,232,.55)}.ed-kl{font-size:12.5px;font-weight:700;letter-spacing:.02em;color:var(--edm,#aebbd0)}.ed-kv{font-size:26px;font-weight:700;line-height:1.1;font-variant-numeric:tabular-nums;color:var(--edt,#f2f6fc)}",
    ".ed-kc{position:absolute;top:10px;right:12px;font-size:10px;color:#e3a33b}.ed-kd{font-size:12.5px}.ed-sp{width:100%;height:40px;margin-top:4px}",
    ".ed-ch{font-weight:700;font-variant-numeric:tabular-nums}.ed-ch.g,.g{color:" + GOOD + "}.ed-ch.b,.b{color:" + BAD + "}.ed-ch.n{color:" + NEU + ";font-weight:600}",
    ".ed-main{display:grid;grid-template-columns:minmax(0,1.75fr) minmax(280px,1fr);gap:12px}.ed-main2{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,420px),1fr));gap:12px}",
    ".ed-low{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,320px),1fr));gap:12px}",
    "@media (max-width:1100px){.ed-main{grid-template-columns:minmax(0,1fr)}}",
    ".ed-p{min-width:0;padding:12px 14px;border-radius:12px;border:1px solid var(--edb,rgba(130,170,230,.16));background:var(--edc,rgba(14,22,36,.65))}.ed-p[data-cocard]{cursor:pointer}.ed-p[data-cocard]:hover{border-color:rgba(79,143,232,.45)}",
    ".ed-ph2{display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap;margin-bottom:8px}.ed-ph2 h3{margin:0;font-size:15px;font-weight:700;color:var(--edt,#f2f6fc)}.ed-ph2 small{font-size:12px;color:var(--edm,#93a1b8)}",
    ".ed-vw{display:inline-flex;gap:4px;flex-wrap:wrap}.ed-vw button{background:transparent;border:1px solid rgba(130,170,230,.25);color:var(--edm,#c3cfe0);border-radius:7px;padding:4px 9px;font-weight:600;font-size:12px;font-family:inherit;cursor:pointer}.ed-vw button[aria-selected=true]{border-color:" + CUR + ";color:#fff;background:rgba(79,143,232,.2)}",
    ".ed-ban{margin:2px auto 4px;width:fit-content;padding:5px 16px;border-radius:6px;background:rgba(47,191,113,.16);color:var(--edt,#f2f6fc);font-weight:700;font-size:13.5px}.ed-ban span{margin-left:8px}",
    ".ed-ch-svg{width:100%;height:auto;display:block}.ed-gl{stroke:rgba(150,170,200,.16)}.ed-gl.z{stroke:rgba(150,170,200,.45)}.ed-cn{stroke:rgba(200,210,225,.5);stroke-dasharray:2 2}",
    ".ed-ax{font-size:11px;fill:var(--edm,#93a1b8)}.ed-xl{font-size:11px;fill:var(--edm,#aab6c8)}.ed-vl{font-size:11.5px;font-weight:700;fill:var(--edt,#e9eef6)}.ed-avg{font-size:10.5px;font-weight:700}.ed-bl{font-size:10.5px;font-weight:700;fill:var(--edt,#fff)}",
    ".ed-lg{display:flex;flex-wrap:wrap;gap:4px 14px;font-size:12px;color:var(--edm,#aab6c8);margin-top:4px}.ed-lg span{display:inline-flex;align-items:center;gap:6px}.ed-lg i{width:10px;height:10px;border-radius:2px;display:inline-block}",
    ".ed table th,.ed table td{text-transform:none!important;letter-spacing:0!important}",
    ".ed-pill{width:100%;height:150px;display:block}.ed-cs{width:100%;border-collapse:collapse;font-size:13px;margin-top:6px}.ed-cs th,.ed-cs td{padding:6px 6px;border-bottom:1px solid rgba(130,170,230,.12);text-align:right;font-variant-numeric:tabular-nums}",
    ".ed-cs th:first-child,.ed-cs tbody th{text-align:left;font-weight:600;color:var(--edt,#e3eaf4)}.ed-cs thead th{font-size:11.5px;color:var(--edm,#93a1b8);font-weight:600}",
    ".ed-rings{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px}.ed-ring{display:flex;flex-direction:column;align-items:center;padding:10px 6px 8px;border-radius:12px;border:1px solid var(--edb,rgba(130,170,230,.16));background:var(--edc,rgba(14,22,36,.65));position:relative}",
    ".ed-ring svg{width:96px;height:96px}.ed-rt{fill:none;stroke:rgba(150,170,200,.18);stroke-width:10}.ed-rl{font-size:13px;font-weight:700;color:var(--edt,#e3eaf4)}.ed-rv{position:absolute;top:66px;font-size:17px;font-weight:700;font-variant-numeric:tabular-nums}.ed-rn{font-size:11.5px}",
    ".ed-hb{display:flex;flex-direction:column;gap:6px}.ed-hr{display:grid;grid-template-columns:minmax(90px,38%) 1fr auto;gap:8px;align-items:center;font-size:12.5px}.ed-hl{color:var(--edt,#dbe4f0)}.ed-ht{height:10px;border-radius:5px;background:rgba(150,170,200,.12);overflow:hidden}.ed-ht i{display:block;height:100%;border-radius:5px}.ed-hr b{font-variant-numeric:tabular-nums}",
    ".ed-ro{display:grid;grid-template-columns:1fr 1fr;gap:10px}.ed-ro h4{margin:0 0 4px;font-size:13px}.ed-ro p{margin:0 0 6px;font-size:12.5px;line-height:1.45}.ed-ro small{color:var(--edm,#93a1b8)}",
    ".ed-n{font-size:12.5px;line-height:1.45;color:var(--edm,#aab6c8);margin:8px 0 0}.ed-src{font-size:11.5px;color:var(--edm,#8a96aa);margin:0}.ed-ph{padding:14px;font-size:13px;color:var(--edm,#aab6c8)}",
    ".ed-st{display:inline-block;padding:2px 8px;border-radius:5px;font-size:11.5px;font-weight:700;color:#fff;background:#55657c;white-space:nowrap}.ed-st.g{background:#1f8f5a}.ed-st.b{background:#c0392b}",
    ".ed-sc{width:100%;border-collapse:collapse;font-size:13px;table-layout:auto}.ed-sc td,.ed-sc th{white-space:normal!important;overflow-wrap:anywhere}.ed-sc td.q{min-width:260px}.ed-sc th,.ed-sc td{padding:8px;border-bottom:1px solid rgba(130,170,230,.12);vertical-align:top;text-align:left}.ed-sc thead th{font-size:11.5px;color:var(--edm,#93a1b8)}.ed-sc td.q{max-width:420px;line-height:1.45}.ed-sc small{display:block;color:var(--edm,#8a96aa);margin-top:3px}.ed-sc.mini th{font-weight:600}.ed-sc.mini td{text-align:right}",
    ".ed-tb{border-collapse:collapse;font-size:12.5px;width:100%}.ed-tb th,.ed-tb td{padding:5px 8px;border-bottom:1px solid rgba(130,170,230,.1);text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}.ed-tb tbody th{text-align:left;font-weight:600}.ed-tb thead th{color:var(--edm,#93a1b8);font-size:11.5px}.ed-tb tr.rc th,.ed-tb tr.rc td{color:var(--edm,#93a1b8);font-style:normal}",
    ".ed-tt{margin:12px 0 4px;font-size:13px}.ed-lead{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:6px 14px}.ed-lead li{font-size:13px}.ed-lead span{display:block;font-size:11.5px;color:var(--edm,#93a1b8)}",
    ".ed-chk{margin:0;padding:0 0 0 2px;list-style:none;display:flex;flex-direction:column;gap:6px}.ed-chk li{font-size:13px;padding-left:16px;position:relative;line-height:1.45}.ed-chk li:before{content:'';position:absolute;left:0;top:6px;width:8px;height:8px;border-radius:50%;background:" + NEU + "}.ed-chk li.g:before{background:" + GOOD + "}.ed-chk li.b:before{background:" + BAD + "}.ed-chk li{color:inherit}",
    ".ed-int{margin:10px 0 0;padding-left:18px;font-size:13px;line-height:1.45}.ed-who{list-style:none;margin:0 0 8px;padding:0;display:grid;gap:6px}.ed-who b{display:block}.ed-who span{font-size:12px;color:var(--edm,#aab6c8)}.ed-who small{display:block;font-size:11.5px;color:var(--edm,#8a96aa)}",
    ".ed-q{margin:8px 0;padding:8px 12px;border-left:3px solid " + CUR + ";font-size:13px;line-height:1.5;background:rgba(79,143,232,.07)}.ed-q cite{display:block;font-style:normal;font-size:11.5px;color:var(--edm,#93a1b8);margin-top:4px}",
    ".ed-gh{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:8px;font-size:12.5px;line-height:1.45}.ed-gh small{color:var(--edm,#8a96aa)}",
    ".ed-sum{margin:0;padding-left:20px;display:flex;flex-direction:column;gap:12px}.ed-sum h4{margin:0 0 4px;font-size:14px}.ed-sum p{margin:0 0 4px;font-size:13px;line-height:1.5}.ed-sr{color:var(--edm,#8a96aa)}",
    ".ed-tag{display:inline-block;margin-left:4px;padding:0 6px;border-radius:4px;font-size:10.5px;font-weight:700;vertical-align:1px;color:#fff}.ed-tag.f{background:#2f6bd6}.ed-tag.c{background:#55657c}.ed-tag.g{background:#b7791f}.ed-tag.i{background:#7a4fc4}",
    "html[data-theme=light] .ed{--edc:#fff;--edb:#d9e0ea;--edt:#14213a;--edm:#5a6880}html[data-theme=light] .ed-k,html[data-theme=light] .ed-p,html[data-theme=light] .ed-ring{box-shadow:0 1px 2px rgba(20,40,80,.06)}",
    "html[data-theme=light] .ed-bl{fill:#14213a}html[data-theme=light] .ed-vl{fill:#14213a}",
    "@media (max-width:640px){.ed-hd{grid-template-columns:1fr}.ed-ctl{justify-content:flex-start}.ed-ro{grid-template-columns:1fr}.ed-kv{font-size:22px}}"
  ].join("");
  doc.head.appendChild(css);
  root.EDASH = { dash: dash, seg: segCard, capeff: capexCard, quality: qualityCard, score: scoreCard, summary: summaryCard, _rows: rows, _seg: SEG, _pr: PR, _read: readRelease, _judge: judge, _bridge: bridgeSteps };
})(window);

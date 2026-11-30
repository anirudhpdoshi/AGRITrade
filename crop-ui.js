/* crop-ui.js — Intelligence › Crop progress (owner, Nov 30 2026): the USDA NASS weekly Crop Progress report, tracked.
   Data: crop.json on the `crop` branch (scripts/crop.py — the report's own national rows, archived per release).
   Shows, per crop: condition (good/excellent, change on the week and on the year, poor/very poor), the planting /
   development / harvest stages against last week, last year and the 5-year average, the season's condition path vs last
   year, and a rule-based market read (labelled inference). No trade-estimate numbers: those are not public data. */
(function (root) {
  var doc = root.document; if (!doc) return;
  var REPO = (root.LIVE_CONFIG && root.LIVE_CONFIG.liveRepo) || "anirudhpdoshi/AGRITrade";
  var API = "https://api.github.com/repos/" + REPO + "/contents/crop.json?ref=crop", RAW = "https://raw.githubusercontent.com/" + REPO + "/crop/crop.json";
  var D = null, ORDER = ["corn", "soybeans", "winter_wheat", "spring_wheat"], NM = { corn: "Corn", soybeans: "Soybeans", winter_wheat: "Winter wheat", spring_wheat: "Spring wheat" };
  function esc(s) { return DeskCore.esc(s); }
  function dt(d, y) { var x = new Date(d + "T12:00:00Z"); return isNaN(x) ? d : x.toLocaleDateString("en-US", { timeZone: "UTC", month: "short", day: "numeric", year: y ? "numeric" : undefined }); }
  function sg(v) { return v == null ? "" : (v > 0 ? "+" : v < 0 ? "−" : "±") + Math.abs(v); }
  function cls(v, inv) { return v == null || v === 0 ? "" : (v > 0) !== !!inv ? "up" : "dn"; }

  function lastProg(R, c) { for (var i = R.length - 1; i >= 0; i--) if (R[i].prog[c] && Object.keys(R[i].prog[c]).length) return R[i]; return null; }
  var ST = ["planted", "emerged", "headed", "jointed", "silking", "blooming", "setting pods", "dough", "dented", "coloring", "dropping leaves", "mature", "harvested"];
  function mainStage(P) { var k = Object.keys(P || {}); if (!k.length) return null; k.sort(function (a, b) { return ST.indexOf(a) - ST.indexOf(b); }); var s = k[k.length - 1]; return [s, P[s]]; }
  function lastCond(R, c) { for (var i = R.length - 1; i >= 0; i--) if (R[i].cond[c]) return R[i]; return null; }
  function spark(R, c) {
    var yr = (R[R.length - 1] || {}).released ? R[R.length - 1].released.slice(0, 4) : "";
    var P = R.filter(function (r) { return r.cond[c] && r.released.slice(0, 4) === yr; }); if (P.length < 3) return "";
    var W = 260, H = 70, lo = 100, hi = 0;
    P.forEach(function (r) { [r.cond[c].ge, r.cond[c].ge_yr].forEach(function (v) { if (v != null) { lo = Math.min(lo, v); hi = Math.max(hi, v); } }); });
    lo = Math.floor(lo / 5) * 5 - 2; hi = Math.ceil(hi / 5) * 5 + 2;
    var x = function (i) { return 6 + i * (W - 12) / (P.length - 1); }, y = function (v) { return H - 14 - (v - lo) / (hi - lo) * (H - 22); };
    var line = function (k, col, dash) { var pts = P.map(function (r, i) { var v = r.cond[c][k]; return v == null ? null : x(i).toFixed(1) + "," + y(v).toFixed(1); }).filter(Boolean); return pts.length > 1 ? '<polyline fill="none" stroke="' + col + '" stroke-width="' + (dash ? 1.2 : 1.8) + '"' + (dash ? ' stroke-dasharray="3 3"' : "") + ' points="' + pts.join(" ") + '"/>' : ""; };
    return '<svg class="cp-sp" data-cpx-open="' + c + '" title="Open the season explorer" viewBox="0 0 ' + W + " " + H + '" preserveAspectRatio="none" role="img" aria-label="' + NM[c] + ' good/excellent by week, ' + yr + ' vs previous year">' + line("ge_yr", "rgba(214,222,235,.45)", 1) + line("ge", "#6ed2eb") +
      '<text x="6" y="' + (H - 2) + '">' + dt(P[0].week) + '</text><text x="' + (W - 6) + '" y="' + (H - 2) + '" text-anchor="end">' + dt(P[P.length - 1].week) + "</text></svg>" +
      '<div class="cp-lg"><i class="a"></i>' + yr + ' G/E <i class="b"></i>previous year</div>';
  }
  function card(R, c) {
    var L = R[R.length - 1], cr = lastCond(R, c), C = cr && cr.cond[c], pr = lastProg(R, c), P = (pr && pr.prog[c]) || {}, rd = (L.read || {})[c] || { lean: "neutral", notes: [] };
    if (!C && !Object.keys(P).length) return "";
    var pstale = pr && pr !== L;
    var stale = C && cr !== L;
    var stages = Object.keys(P).map(function (s) { var v = P[s], q = function (x) { return x == null ? '<span class="note">NA</span>' : x + "%"; }; return '<tr><td>' + esc(s.charAt(0).toUpperCase() + s.slice(1)) + "</td><td><b>" + v.tw + "%</b></td><td>" + q(v.lw) + "</td><td>" + q(v.ly) + "</td><td>" + q(v.avg) + '</td><td class="' + cls(v.avg == null ? null : v.tw - v.avg) + '">' + (v.avg == null ? "" : sg(v.tw - v.avg)) + "</td></tr>"; }).join("");
    return '<div class="cp-c"><div class="cp-h"><b>' + NM[c] + ' <span class="cp-open" data-cpx-open="' + c + '" role="button" tabindex="0">Chart ↗</span></b><span class="cp-lean ' + (rd.lean === "supportive" ? "up" : rd.lean === "pressure" ? "dn" : "") + '">' + (rd.lean === "supportive" ? "Supportive" : rd.lean === "pressure" ? "Pressure" : "Neutral") + "</span></div>" +
      (C ? '<div class="cp-ge"><b>' + C.ge + '%</b><span>good / excellent' + (stale ? " · last rating, week ended " + dt(cr.week) : "") + '</span></div><div class="cp-ch"><span class="' + cls(C.ge_wk == null ? null : C.ge - C.ge_wk) + '">' + sg(C.ge_wk == null ? null : C.ge - C.ge_wk) + " pts w/w</span>" +
        (C.ge_yr != null ? ' <span class="' + cls(C.ge - C.ge_yr) + '">' + sg(C.ge - C.ge_yr) + " vs last year (" + C.ge_yr + "%)</span>" : "") + ' <span class="note">poor/very poor ' + C.pvp + "%</span></div>" + spark(R, c) : "") +
      (stages ? (pstale ? '<div class="cp-fin">Final stage reading of the season · week ended ' + dt(pr.week) + "</div>" : "") + '<table class="cp-t"><thead><tr><th>Stage</th><th>This wk</th><th>Last wk</th><th>Last yr</th><th>5-yr avg</th><th>vs avg</th></tr></thead><tbody>' + stages + "</tbody></table>" : "") +
      (rd.notes.length ? '<div class="cp-n">' + rd.notes.map(esc).join(" · ") + "</div>" : "") + "</div>";
  }
  /* ---------------- season explorer (owner, Nov 30 2026): click a crop's chart ----------------
     Every season in the archive on one axis (date of the season), this year bold, last year dashed, older years faint,
     and the 5-year average: USDA's own published average for stages; for condition (USDA publishes none) the mean of
     the five previous seasons at the same week, computed here and labelled so. Then the weekly above/below table,
     yields by year (USDA PSD; this year = USDA's latest estimate) and the production table. */
  var X = { c: null, m: "ge", hover: null };
  try { var xs = JSON.parse(localStorage.getItem("desk.cp.x") || "{}"); if (xs.c) X.c = xs.c; if (xs.m) X.m = xs.m; } catch (e) {}
  function xsave() { try { localStorage.setItem("desk.cp.x", JSON.stringify({ c: X.c, m: X.m })); } catch (e) {} }
  var YK = { corn: "corn", soybeans: "soybeans", winter_wheat: "wheat", spring_wheat: "wheat" };
  /* winter wheat is sown in autumn for next summer's harvest: its season (crop year) runs September to August */
  function cyOf(d, c) { var t = new Date(d + "T12:00:00Z"), y = t.getUTCFullYear(); return c === "winter_wheat" && t.getUTCMonth() >= 8 ? y + 1 : y; }
  function doy(d, c) { var t = Date.parse(d + "T12:00:00Z"), y = cyOf(d, c); return Math.round((t - (c === "winter_wheat" ? Date.UTC(y - 1, 8, 1) : Date.UTC(y, 0, 1))) / 864e5); }
  function val(r, c, m) { if (m === "ge") return r.cond[c] ? r.cond[c].ge : null; var p = r.prog[c] && r.prog[c][m]; return p ? p.tw : null; }
  function seasons(R, c, m) {
    var S = {};
    R.forEach(function (r) { var v = val(r, c, m); if (v == null) return; var y = cyOf(r.week, c); (S[y] = S[y] || []).push({ d: doy(r.week, c), v: v, w: r.week, r: r }); });
    return S;
  }
  function avgLine(R, c, m, S, cy) {
    if (m !== "ge") {   /* USDA's own 5-year average, as printed in this season's reports */
      return R.filter(function (r) { return cyOf(r.week, c) === cy && r.prog[c] && r.prog[c][m] && r.prog[c][m].avg != null; }).map(function (r) { return { d: doy(r.week, c), v: r.prog[c][m].avg, src: "usda" }; });
    }
    var yrs = Object.keys(S).map(Number).filter(function (y) { return y < cy && y >= cy - 5; }); if (yrs.length < 3) return [];
    var base = (S[cy] || []).length ? S[cy] : S[Math.max.apply(null, yrs)];
    return base.map(function (p) {
      var vs = yrs.map(function (y) { var q = (S[y] || []).filter(function (z) { return Math.abs(z.d - p.d) <= 3; })[0]; return q ? q.v : null; }).filter(function (v) { return v != null; });
      return vs.length >= 3 ? { d: p.d, v: Math.round(vs.reduce(function (a, b) { return a + b; }, 0) / vs.length * 10) / 10, n: vs.length, src: "desk" } : null;
    }).filter(Boolean);
  }
  function stagesOf(R, c) { var o = {}; R.forEach(function (r) { Object.keys(r.prog[c] || {}).forEach(function (s) { o[s] = 1; }); }); return ST.filter(function (s) { return o[s]; }); }
  function near(A, d) { return (A || []).filter(function (p) { return Math.abs(p.d - d) <= 3; })[0]; }
  function chartSVG(R, c, m) {
    var S = seasons(R, c, m), yrs = Object.keys(S).map(Number).sort(), cy = yrs[yrs.length - 1]; if (!yrs.length) return "";
    var A = avgLine(R, c, m, S, cy), all = [], W = 900, H = 300, L = 40, Rt = 12, T = 14, B = 26;
    yrs.forEach(function (y) { S[y].forEach(function (p) { all.push(p); }); });
    var d0 = Math.min.apply(null, all.map(function (p) { return p.d; })), d1 = Math.max.apply(null, all.map(function (p) { return p.d; }));
    var lo = m === "ge" ? Math.max(0, Math.floor(Math.min.apply(null, all.map(function (p) { return p.v; }).concat(A.map(function (p) { return p.v; }))) / 10) * 10 - 5) : 0, hi = m === "ge" ? Math.min(100, Math.ceil(Math.max.apply(null, all.map(function (p) { return p.v; })) / 10) * 10 + 5) : 100;
    var x = function (d) { return L + (d - d0) / Math.max(1, d1 - d0) * (W - L - Rt); }, y = function (v) { return T + (hi - v) / (hi - lo) * (H - T - B); };
    var pl = function (P) { return P.map(function (p) { return x(p.d).toFixed(1) + "," + y(p.v).toFixed(1); }).join(" "); };
    var g = "", k;
    for (k = lo; k <= hi; k += (hi - lo > 50 ? 20 : 10)) g += '<line x1="' + L + '" x2="' + (W - Rt) + '" y1="' + y(k) + '" y2="' + y(k) + '" class="cx-g"/><text x="' + (L - 6) + '" y="' + (y(k) + 3) + '" text-anchor="end" class="cx-a">' + k + "%</text>";
    for (var mo = 0; mo < 12; mo++) { var mm = c === "winter_wheat" ? (mo + 8) % 12 : mo, yy = c === "winter_wheat" && mm >= 8 ? 2020 : 2021, dm = doy(yy + "-" + ("0" + (mm + 1)).slice(-2) + "-01", c);
      if (dm >= d0 && dm <= d1) g += '<text x="' + x(dm) + '" y="' + (H - 8) + '" text-anchor="middle" class="cx-a">' + ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][mm] + "</text>"; }
    var lines = yrs.map(function (yr) { var cur = yr === cy, last = yr === cy - 1;
      return '<polyline class="cx-l ' + (cur ? "cur" : last ? "last" : "old") + '" points="' + pl(S[yr]) + '"/>' + (cur || last ? '<text class="cx-yl ' + (cur ? "cur" : "") + '" x="' + (x(S[yr][S[yr].length - 1].d) + 4) + '" y="' + (y(S[yr][S[yr].length - 1].v) + 3) + '">' + yr + "</text>" : ""); }).join("");
    var av = A.length > 1 ? '<polyline class="cx-l avg" points="' + pl(A) + '"/>' : "";
    var pts = (S[cy] || []).map(function (p) { return '<circle class="cx-p" cx="' + x(p.d).toFixed(1) + '" cy="' + y(p.v).toFixed(1) + '" r="2.6"/>'; }).join("");
    var hv = "";
    if (X.hover != null) { var hd = X.hover, hx = x(hd);
      hv = '<line class="cx-h" x1="' + hx + '" x2="' + hx + '" y1="' + T + '" y2="' + (H - B) + '"/>'; }
    var leg = '<div class="cx-leg"><span><i class="cur"></i>' + cy + '</span><span><i class="last"></i>' + (cy - 1) + '</span><span><i class="old"></i>' + (cy - 5) + "–" + (cy - 2) + '</span>' + (A.length ? '<span><i class="avg"></i>5-yr average' + (m === "ge" ? " (desk-computed: mean of the 5 prior seasons at the same week)" : " (USDA, as published)") + "</span>" : "") + "</div>";
    return { svg: '<svg class="cx-svg" viewBox="0 0 ' + W + " " + H + '" data-d0="' + d0 + '" data-d1="' + d1 + '" data-l="' + L + '" data-r="' + Rt + '">' + g + lines + av + pts + hv + "</svg>", leg: leg, S: S, A: A, cy: cy };
  }
  function readout(o, m) {
    if (X.hover == null) return '<div class="cx-ro note">Hover the chart for each season at that week.</div>';
    var yrs = Object.keys(o.S).map(Number).sort().reverse(), a = near(o.A, X.hover), cur = near(o.S[o.cy], X.hover);
    var cells = yrs.map(function (y) { var p = near(o.S[y], X.hover); return p ? "<span" + (y === o.cy ? ' class="cur"' : "") + "><b>" + y + "</b> " + p.v + "%" + (a ? ' <small class="' + cls(p.v - a.v) + '">' + sg(Math.round((p.v - a.v) * 10) / 10) + "</small>" : "") + "</span>" : ""; }).join("");
    return '<div class="cx-ro">' + (cur ? "<em>Week ended " + dt(cur.w, true) + "</em>" : "") + (a ? '<span class="avg"><b>5-yr avg</b> ' + a.v + "%</span>" : "") + cells + "</div>";
  }
  function abTable(o) {
    var C = (o.S[o.cy] || []).slice().reverse(); if (!C.length) return "";
    return '<div class="tbl-scroll"><table class="cp-t cx-ab"><thead><tr><th>Week ended</th><th>' + o.cy + "</th><th>" + (o.cy - 1) + "</th><th>5-yr avg</th><th>vs avg</th><th>vs last year</th></tr></thead><tbody>" + C.map(function (p) {
      var ly = near(o.S[o.cy - 1], p.d), a = near(o.A, p.d);
      return "<tr><td>" + dt(p.w, true) + "</td><td><b>" + p.v + "%</b></td><td>" + (ly ? ly.v + "%" : "—") + "</td><td>" + (a ? a.v + "%" : "—") + '</td><td class="' + (a ? cls(p.v - a.v) : "") + '">' + (a ? sg(Math.round((p.v - a.v) * 10) / 10) + " pts" : "—") + '</td><td class="' + (ly ? cls(p.v - ly.v) : "") + '">' + (ly ? sg(p.v - ly.v) + " pts" : "—") + "</td></tr>"; }).join("") + "</tbody></table></div>";
  }
  function yieldSVG(c) {
    var Y = (D.yields || {})[YK[c]]; if (!Y || Y.length < 4) return "";
    var unit = "bu/ac", W = 900, H = 230, L = 40, T = 22, B = 28, n = Y.length, bw = (W - L - 10) / n;
    var lo = Math.floor(Math.min.apply(null, Y.map(function (r) { return r.yield; })) * 0.9 / 5) * 5, hi = Math.ceil(Math.max.apply(null, Y.map(function (r) { return r.yield; })) * 1.04 / 5) * 5;
    var y = function (v) { return T + (hi - v) / (hi - lo) * (H - T - B); };
    var last = Y[n - 1], prev5 = Y.slice(Math.max(0, n - 6), n - 1), avg5 = prev5.reduce(function (a, r) { return a + r.yield; }, 0) / prev5.length;
    var bars = Y.map(function (r, i) { var cur = i === n - 1, x0 = L + i * bw + bw * 0.18, w = bw * 0.64;
      return '<rect class="cx-b' + (cur ? " cur" : "") + '" x="' + x0.toFixed(1) + '" y="' + y(r.yield).toFixed(1) + '" width="' + w.toFixed(1) + '" height="' + (H - B - y(r.yield)).toFixed(1) + '" rx="2"/>' +
        '<text class="cx-bl' + (cur ? " cur" : "") + '" x="' + (x0 + w / 2).toFixed(1) + '" y="' + (y(r.yield) - 5).toFixed(1) + '" text-anchor="middle">' + r.yield + "</text>" +
        '<text class="cx-a" x="' + (x0 + w / 2).toFixed(1) + '" y="' + (H - 9) + '" text-anchor="middle">' + r.my + "</text>"; }).join("");
    var al = '<line class="cx-l avg" x1="' + (L + (n - 6) * bw) + '" x2="' + (W - 10) + '" y1="' + y(avg5) + '" y2="' + y(avg5) + '"/><text class="cx-yl avgt" x="' + (L + (n - 6) * bw - 4) + '" y="' + (y(avg5) + 3) + '" text-anchor="end">5-yr avg ' + avg5.toFixed(1) + "</text>";
    var E = (D.usda_est || {})[YK[c]];
    var d5 = last.yield - avg5, dl = n > 1 ? last.yield - Y[n - 2].yield : null;
    return '<h3 class="cp-sub">' + (YK[c] === "wheat" ? "All wheat" : NM[c]) + " yield by marketing year · " + unit + '</h3><svg class="cx-svg cx-y" viewBox="0 0 ' + W + " " + H + '">' + bars + al + "</svg>" +
      '<div class="cx-ab2"><span>' + last.my + ' (USDA latest' + (E ? ", " + esc(E.report) : "") + "): <b>" + last.yield + " " + unit + '</b></span><span class="' + cls(d5) + '">' + sg(Math.round(d5 * 10) / 10) + " vs 5-yr avg (" + avg5.toFixed(1) + ')</span>' + (dl != null ? '<span class="' + cls(dl) + '">' + sg(Math.round(dl * 10) / 10) + " vs " + Y[n - 2].my + " (" + Y[n - 2].yield + ")</span>" : "") +
      (E && E.yield ? '<span class="' + cls(E.yield[1] - E.yield[0]) + '">' + sg(Math.round((E.yield[1] - E.yield[0]) * 10) / 10) + " vs USDA " + esc(E.prior_report) + " (" + E.yield[0] + ")</span>" : "") + "</div>";
  }
  function prodTable(R) {
    var rows = ["corn", "soybeans", "wheat"].map(function (k) {
      var Y = (D.yields || {})[k]; if (!Y || Y.length < 2) return "";
      var n = Y.length, cur = Y[n - 1], ly = Y[n - 2], p5 = Y.slice(Math.max(0, n - 6), n - 1), a5 = p5.reduce(function (a, r) { return a + r.yield; }, 0) / p5.length;
      var E = (D.usda_est || {})[k], dp = cur.prod != null && ly.prod != null ? cur.prod - ly.prod : null;
      var cc = k === "wheat" ? "winter_wheat" : k, CS = R.filter(function (r) { return r.cond[cc] && cyOf(r.week, cc) === cur.year; });
      var pk = CS.reduce(function (a, r) { return !a || r.cond[cc].ge > a.cond[cc].ge ? r : a; }, null), fin = CS[CS.length - 1];
      var lost = pk && fin ? fin.cond[cc].ge - pk.cond[cc].ge : null;
      return "<tr><td><b>" + (k === "wheat" ? "Wheat (all)" : NM[k]) + "</b> <small>" + cur.my + "</small></td><td>" + cur.yield + '</td><td class="' + cls(cur.yield - a5) + '">' + sg(Math.round((cur.yield - a5) * 10) / 10) + "</td><td>" + (cur.area != null ? cur.area : "—") + "</td><td>" + (cur.prod != null ? cur.prod.toLocaleString("en-US") : "—") + '</td><td class="' + cls(dp) + '">' + (dp != null ? sg(dp).replace(/(\d)(?=(\d{3})+$)/g, "$1,") + " (" + sg(Math.round(dp / ly.prod * 1000) / 10) + "%)" : "—") + "</td>" +
        '<td class="' + (E && E.prod ? cls(E.prod[1] - E.prod[0]) : "") + '">' + (E && E.prod ? sg(Math.round(E.prod[1] - E.prod[0])) + " <small>vs " + esc(E.prior_report) + "</small>" : "—") + "</td>" +
        '<td class="' + cls(lost) + '">' + (lost != null ? pk.cond[cc].ge + "% (" + dt(pk.week) + ") → " + fin.cond[cc].ge + "% · " + sg(lost) + " pts" : "—") + "</td></tr>"; }).join("");
    if (!rows) return "";
    return '<h3 class="cp-sub">Production — change and loss · million bushels, million acres, bu/ac</h3><div class="tbl-scroll"><table class="cp-t cx-pt"><thead><tr><th>Crop</th><th>Yield</th><th>vs 5-yr avg</th><th>Area harv.</th><th>Production</th><th>vs last year</th><th>Latest USDA revision</th><th>Condition: season peak → latest (G/E)</th></tr></thead><tbody>' + rows + "</tbody></table></div>" +
      '<div class="note cx-n">Production, yield and area: USDA PSD (FAS), US units; the current year is USDA\'s latest WASDE estimate. "Latest USDA revision" is the change from the previous WASDE. Condition loss is the drop from the season\'s highest good/excellent rating to its latest one (wheat: the winter wheat crop harvested that summer). No yield model or analyst estimate is used.</div>';
  }
  /* ---------------- the season roller (owner, Nov 30 2026) ----------------
     One week at a time through this season: the line draws to the roller, a marker carries the value, the band behind it
     is the range of the five previous seasons and the gold line their average; under the chart, each week's distance
     from that average. The side panel reads the rolled week: the condition mix (very poor → excellent), where it ranks
     against the earlier seasons, and its moves. Play replays the season; ← / → step a week. */
  X.wk = null; var PLAY = null;
  var RAMP = [["vp", "Very poor", "#8e4a3a"], ["p", "Poor", "#c27a45"], ["f", "Fair", "#cbb06a"], ["g", "Good", "#6fae74"], ["e", "Excellent", "#2f8f6a"]];
  function model(R, c, m) {
    var S = seasons(R, c, m), yrs = Object.keys(S).map(Number).sort(function (a, b) { return a - b; }); if (!yrs.length) return null;
    var cy = yrs[yrs.length - 1], C = S[cy], A = avgLine(R, c, m, S, cy), prior = yrs.filter(function (y) { return y < cy && y >= cy - 5; });
    var band = C.map(function (p) { var v = prior.map(function (y) { var q = near(S[y], p.d); return q ? q.v : null; }).filter(function (v) { return v != null; }); return v.length >= 2 ? { d: p.d, lo: Math.min.apply(null, v), hi: Math.max.apply(null, v) } : null; }).filter(Boolean);
    return { S: S, yrs: yrs, cy: cy, C: C, A: A, band: band, prior: prior };
  }
  function at(M) { var n = M.C.length; var i = X.wk == null || X.wk >= n ? n - 1 : Math.max(0, X.wk); return i; }
  function stageSVG(M, c, m) {
    var C = M.C, i = at(M), cur = C[i], W = 900, H = 330, L = 40, Rt = 54, T = 16, CH = 228, SB = 252, SH = 46;
    var all = []; [M.cy, M.cy - 1].forEach(function (y) { (M.S[y] || []).forEach(function (p) { all.push(p.d); }); }); M.band.forEach(function (b) { all.push(b.d); });
    var d0 = Math.min.apply(null, all), d1 = Math.max.apply(null, all);
    var vals = []; C.forEach(function (p) { vals.push(p.v); }); (M.S[M.cy - 1] || []).forEach(function (p) { vals.push(p.v); }); M.band.forEach(function (b) { vals.push(b.lo, b.hi); }); M.A.forEach(function (a) { vals.push(a.v); });
    var lo = m === "ge" ? Math.max(0, Math.floor(Math.min.apply(null, vals) / 10) * 10 - 5) : 0, hi = m === "ge" ? Math.min(100, Math.ceil(Math.max.apply(null, vals) / 10) * 10 + 5) : 100;
    var x = function (d) { return L + (d - d0) / Math.max(1, d1 - d0) * (W - L - Rt); }, y = function (v) { return T + (hi - v) / (hi - lo) * (CH - T); };
    var pl = function (P, k) { return P.map(function (p) { return x(p.d).toFixed(1) + "," + y(p[k || "v"]).toFixed(1); }).join(" "); };
    var g = '<defs><linearGradient id="cxFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6ed2eb" stop-opacity=".34"/><stop offset="1" stop-color="#6ed2eb" stop-opacity="0"/></linearGradient>' +
      '<filter id="cxGlow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3.2" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>';
    for (var k = lo; k <= hi; k += (hi - lo > 50 ? 20 : 10)) g += '<line class="cx-g" x1="' + L + '" x2="' + (W - Rt) + '" y1="' + y(k) + '" y2="' + y(k) + '"/><text class="cx-a" x="' + (L - 7) + '" y="' + (y(k) + 3) + '" text-anchor="end">' + k + "%</text>";
    for (var mo = 0; mo < 12; mo++) { var mm = c === "winter_wheat" ? (mo + 8) % 12 : mo, yy = c === "winter_wheat" && mm >= 8 ? 2020 : 2021, dm = doy(yy + "-" + ("0" + (mm + 1)).slice(-2) + "-01", c);
      if (dm >= d0 && dm <= d1) g += '<line class="cx-mt" x1="' + x(dm) + '" x2="' + x(dm) + '" y1="' + (SB + SH) + '" y2="' + (SB + SH + 4) + '"/><text class="cx-a" x="' + (x(dm) + 4) + '" y="' + (H - 4) + '">' + ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][mm] + "</text>"; }
    /* envelope of the previous five seasons */
    if (M.band.length > 1) g += '<polygon class="cx-band" points="' + M.band.map(function (b) { return x(b.d).toFixed(1) + "," + y(b.hi).toFixed(1); }).join(" ") + " " + M.band.slice().reverse().map(function (b) { return x(b.d).toFixed(1) + "," + y(b.lo).toFixed(1); }).join(" ") + '"/>';
    if (M.A.length > 1) g += '<polyline class="cx-l avg" points="' + pl(M.A) + '"/>';
    var LY = M.S[M.cy - 1]; if (LY && LY.length > 1) g += '<polyline class="cx-l last" points="' + pl(LY) + '"/><text class="cx-yl" x="' + (x(LY[LY.length - 1].d) + 5) + '" y="' + (y(LY[LY.length - 1].v) + 3) + '">' + (M.cy - 1) + "</text>";
    /* this season: drawn to the roller, the rest as a ghost */
    var done = C.slice(0, i + 1), rest = C.slice(i);
    if (rest.length > 1) g += '<polyline class="cx-l ghost" points="' + pl(rest) + '"/>';
    if (done.length > 1) g += '<polygon fill="url(#cxFill)" points="' + x(done[0].d).toFixed(1) + "," + y(lo) + " " + pl(done) + " " + x(cur.d).toFixed(1) + "," + y(lo) + '"/><polyline class="cx-l cur" points="' + pl(done) + '"/>';
    done.forEach(function (p) { g += '<circle class="cx-p" cx="' + x(p.d).toFixed(1) + '" cy="' + y(p.v).toFixed(1) + '" r="2"/>'; });
    var a = near(M.A, cur.d), hx = x(cur.d), hy = y(cur.v);
    g += '<line class="cx-h" x1="' + hx + '" x2="' + hx + '" y1="' + T + '" y2="' + (SB + SH) + '"/>';
    g += '<circle class="cx-halo" cx="' + hx + '" cy="' + hy + '" r="9"/><circle class="cx-head" cx="' + hx + '" cy="' + hy + '" r="4.6" filter="url(#cxGlow)"/>';
    var tag = cur.v + "%" + (a ? "  " + sg(Math.round((cur.v - a.v) * 10) / 10) : ""), tw = 14 + tag.length * 6.6, tx = Math.min(hx + 10, W - tw - 4), ty = Math.max(T + 2, hy - 30);
    g += '<g class="cx-tag"><rect x="' + tx + '" y="' + ty + '" width="' + tw + '" height="20" rx="10"/><text x="' + (tx + tw / 2) + '" y="' + (ty + 14) + '" text-anchor="middle">' + tag + "</text></g>";
    g += '<text class="cx-yl cur" x="' + (x(C[C.length - 1].d) + 5) + '" y="' + (y(C[C.length - 1].v) + 3) + '">' + M.cy + "</text>";
    /* above / below the average, every week of this season */
    var dv = C.map(function (p) { var q = near(M.A, p.d); return q ? { d: p.d, v: p.v - q.v } : null; }), mx = Math.max(4, Math.max.apply(null, dv.filter(Boolean).map(function (z) { return Math.abs(z.v); })));
    var zc = SB + SH / 2, bw = Math.max(3, Math.min(14, (W - L - Rt) / Math.max(1, C.length) * 0.62));
    g += '<line class="cx-zero" x1="' + L + '" x2="' + (W - Rt) + '" y1="' + zc + '" y2="' + zc + '"/><text class="cx-a" x="' + (L - 7) + '" y="' + (zc + 3) + '" text-anchor="end">avg</text>';
    dv.forEach(function (z, j) { if (!z) return; var h = Math.abs(z.v) / mx * (SH / 2 - 2), up = z.v >= 0;
      g += '<rect class="cx-dv ' + (up ? "up" : "dn") + (j === i ? " on" : j > i ? " fut" : "") + '" x="' + (x(z.d) - bw / 2).toFixed(1) + '" y="' + (up ? zc - h : zc).toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + Math.max(1, h).toFixed(1) + '" rx="1.5"/>'; });
    g += '<text class="cx-a" x="' + (W - Rt + 6) + '" y="' + (SB + 9) + '">above</text><text class="cx-a" x="' + (W - Rt + 6) + '" y="' + (SB + SH - 2) + '">below</text>';
    return '<svg class="cx-svg cx-main" viewBox="0 0 ' + W + " " + H + '" data-d0="' + d0 + '" data-d1="' + d1 + '" data-l="' + L + '" data-r="' + Rt + '" role="img" aria-label="' + esc(NM[c]) + " " + M.cy + ' season, week by week">' + g + "</svg>";
  }
  function panel(M, c, m) {
    var C = M.C, i = at(M), cur = C[i], a = near(M.A, cur.d), ly = near(M.S[M.cy - 1], cur.d), pw = i > 0 ? C[i - 1] : null, r = cur.r;
    var chip = function (lab, dv, unit) { return dv == null ? "" : '<span class="cx-chip ' + cls(dv) + '"><b>' + sg(Math.round(dv * 10) / 10) + (unit || "") + "</b>" + lab + "</span>"; };
    var rank = M.yrs.filter(function (y) { return y >= M.cy - 5; }).map(function (y) { var q = near(M.S[y], cur.d); return q ? { y: y, v: q.v } : null; }).filter(Boolean);
    var lowerSince = null, higherSince = null;
    for (var y = M.cy - 1; y >= M.cy - 5; y--) { var q = near(M.S[y], cur.d); if (!q) continue; if (lowerSince == null && q.v <= cur.v) lowerSince = y; if (higherSince == null && q.v >= cur.v) higherSince = y; }
    var sorted = rank.slice().sort(function (p, q) { return q.v - p.v; }), pos = sorted.findIndex(function (z) { return z.y === M.cy; }) + 1;
    var ctx = rank.length >= 3 ? (pos === rank.length ? (lowerSince ? "Lowest for this week since " + lowerSince : "Lowest for this week in " + rank.length + " seasons") : pos === 1 ? (higherSince ? "Highest for this week since " + higherSince : "Highest for this week in " + rank.length + " seasons") : "Ranks " + pos + " of " + rank.length + " seasons for this week") : "";
    var mix = "";
    if (m === "ge" && r.cond[c]) { var K = r.cond[c];
      mix = '<div class="cx-mix" role="img" aria-label="Condition mix">' + RAMP.map(function (z) { var v = K[z[0]] || 0; return v ? '<span style="flex:' + v + ";background:" + z[2] + '" title="' + z[1] + " " + v + '%">' + (v >= 7 ? v : "") + "</span>" : ""; }).join("") + "</div>" +
        '<div class="cx-mixl">' + RAMP.map(function (z) { return '<span><i style="background:' + z[2] + '"></i>' + z[1] + "</span>"; }).join("") + "</div>"; }
    else if (m !== "ge") { var P = r.prog[c] && r.prog[c][m];
      mix = '<div class="cx-pb">' + [[M.cy + "", cur.v, "cur"], ["5-yr avg", P && P.avg, "avg"], [(M.cy - 1) + "", P && P.ly, "ly"]].map(function (z) { return z[1] == null ? "" : '<div><span>' + z[0] + '</span><em><i class="' + z[2] + '" style="width:' + z[1] + '%"></i></em><b>' + z[1] + "%</b></div>"; }).join("") + "</div>"; }
    return '<div class="cx-pan"><div class="cx-wk">Week ended ' + dt(cur.w, true) + '</div><div class="cx-big"><b>' + cur.v + "%</b><span>" + (m === "ge" ? "good / excellent" : esc(m)) + "</span></div>" +
      (ctx ? '<div class="cx-ctx">' + esc(ctx) + "</div>" : "") +
      '<div class="cx-chips">' + chip(" vs 5-yr avg", a ? cur.v - a.v : null, " pts") + chip(" vs " + (M.cy - 1), ly ? cur.v - ly.v : null, " pts") + chip(" on the week", pw && (cur.d - pw.d) < 10 ? cur.v - pw.v : null, " pts") + "</div>" + mix +
      '<div class="cx-runs">' + rank.slice().reverse().map(function (z) { return '<span class="' + (z.y === M.cy ? "on" : "") + '"><em>' + z.y + "</em><b>" + z.v + "%</b></span>"; }).join("") + "</div></div>";
  }
  function roller(M) {
    var C = M.C, i = at(M);
    return '<div class="cx-roll"><button type="button" class="cx-play" data-cpx-play aria-label="' + (PLAY ? "Pause" : "Replay the season") + '">' + (PLAY ? "❚❚" : "▶") + '</button>' +
      '<button type="button" class="cx-step" data-cpx-step="-1" aria-label="Previous week">‹</button>' +
      '<div class="cx-track"><input type="range" min="0" max="' + (C.length - 1) + '" value="' + i + '" step="1" data-cpx-wk aria-label="Season week" style="--p:' + (C.length > 1 ? i / (C.length - 1) * 100 : 100) + '%">' +
      '<div class="cx-ticks">' + C.map(function (p, j) { return '<i class="' + (j <= i ? "on" : "") + '"></i>'; }).join("") + "</div></div>" +
      '<button type="button" class="cx-step" data-cpx-step="1" aria-label="Next week">›</button><span class="cx-rl">' + dt(C[0].w) + " – " + dt(C[C.length - 1].w) + "</span></div>";
  }
  function stageView(R, c, m) {
    var M = model(R, c, m); if (!M || !M.C.length) return '<div class="note">No weekly series for this crop and measure.</div>';
    var leg = '<div class="cx-leg"><span><i class="cur"></i>' + M.cy + '</span><span><i class="last"></i>' + (M.cy - 1) + "</span>" + (M.band.length ? '<span><i class="band"></i>range ' + (M.cy - 5) + "–" + (M.cy - 1) + "</span>" : "") +
      (M.A.length ? '<span><i class="avg"></i>5-yr average' + (m === "ge" ? " (computed: mean of the 5 prior seasons at the same week)" : " (USDA, as published)") + "</span>" : "") + "</div>";
    return '<div id="cpx-stage" class="cx-stage"><div class="cx-chart">' + stageSVG(M, c, m) + leg + roller(M) + "</div>" + panel(M, c, m) + "</div>";
  }
  function paintStage() {
    var el = doc.getElementById("cpx-stage"); if (!el || !D) { paint(); return; }
    var t = doc.createElement("div"); t.innerHTML = stageView(D.reports || [], X.c, X.m); el.replaceWith(t.firstChild);
  }
  function stop() { if (PLAY) { clearInterval(PLAY); PLAY = null; } }
  function play() {
    var M = model(D.reports || [], X.c, X.m); if (!M) return;
    if (PLAY) { stop(); paintStage(); return; }
    if (X.wk == null || X.wk >= M.C.length - 1) X.wk = 0;
    PLAY = setInterval(function () { var n = M.C.length; X.wk = Math.min(n - 1, (X.wk == null ? 0 : X.wk) + 1); if (X.wk >= n - 1) { stop(); } paintStage(); }, 520);
    paintStage();
  }
  doc.addEventListener("input", function (ev) { var t = ev.target; if (!t.matches || !t.matches("[data-cpx-wk]")) return; stop(); X.wk = +t.value; paintStage(); var n = doc.querySelector("[data-cpx-wk]"); if (n) n.focus(); });
  doc.addEventListener("click", function (ev) {
    var t = ev.target.closest && ev.target.closest("[data-cpx-play],[data-cpx-step]"); if (!t || !t.closest("#cpx")) return;
    if (t.hasAttribute("data-cpx-play")) { play(); return; }
    stop(); var M = model(D.reports || [], X.c, X.m); X.wk = Math.max(0, Math.min(M.C.length - 1, at(M) + (+t.getAttribute("data-cpx-step")))); paintStage();
  });
  doc.addEventListener("keydown", function (ev) {
    if (!doc.getElementById("cpx-stage") || (ev.key !== "ArrowLeft" && ev.key !== "ArrowRight") || (ev.target.matches && ev.target.matches("input:not([data-cpx-wk]),textarea"))) return;
    if (!ev.target.closest || !ev.target.closest("#cpx")) return;
    ev.preventDefault(); stop(); var M = model(D.reports || [], X.c, X.m); X.wk = Math.max(0, Math.min(M.C.length - 1, at(M) + (ev.key === "ArrowRight" ? 1 : -1))); paintStage();
    var n = doc.querySelector("[data-cpx-wk]"); if (n) n.focus();
  });
  function explorer(R) {
    if (!X.c) return "";
    var c = X.c, st = stagesOf(R, c), ms = (R.some(function (r) { return r.cond[c]; }) ? [["ge", "Condition (G/E)"]] : []).concat(st.map(function (s) { return [s, s.charAt(0).toUpperCase() + s.slice(1)]; }));
    if (!ms.some(function (x) { return x[0] === X.m; })) X.m = ms.length ? ms[0][0] : "ge";
    var o = chartSVG(R, c, X.m);
    var gaps = []; for (var gi = 1; gi < R.length; gi++) { var g0 = Date.parse(R[gi - 1].week), g1 = Date.parse(R[gi].week), dd = (g1 - g0) / 864e5; if (dd > 10 && dd < 100) gaps.push(dt(R[gi - 1].week, true) + " → " + dt(R[gi].week, true)); }
    var gapN = gaps.length ? '<div class="note cx-n">USDA published no Crop Progress report between ' + gaps.join("; ") + " (weeks ended); those weeks have no value, and the 5-year average there uses the seasons that do (at least 3).</div>" : "";
    return '<div class="cx" id="cpx"><div class="cx-hd"><b>' + NM[c] + ' — season explorer</b><span class="cx-x" role="button" tabindex="0" data-cpx-close title="Close">×</span></div>' +
      '<div class="cx-tabs">' + ORDER.map(function (k) { return '<button type="button" data-cpx-c="' + k + '" aria-pressed="' + (k === c) + '">' + NM[k] + "</button>"; }).join("") + '<span class="cx-sep"></span>' +
      ms.map(function (x) { return '<button type="button" data-cpx-m="' + x[0] + '" aria-pressed="' + (x[0] === X.m) + '">' + esc(x[1]) + "</button>"; }).join("") + "</div>" +
      (o ? stageView(R, c, X.m) + gapN + '<h3 class="cp-sub">' + esc(X.m === "ge" ? "Condition, good/excellent" : X.m.charAt(0).toUpperCase() + X.m.slice(1)) + " — above / below by week</h3>" + abTable(o) : '<div class="note">No weekly series for this crop and measure.</div>') +
      yieldSVG(c) + prodTable(R) + "</div>";
  }
  function html() {
    if (!D) return '<div class="tile wide"><div class="note">Loading USDA Crop Progress…</div></div>';
    var R = D.reports || []; if (!R.length) return '<div class="tile wide"><div class="note">No Crop Progress report archived yet.</div></div>';
    var L = R[R.length - 1], cards = ORDER.map(function (c) { return card(R, c); }).join("");
    var take = ORDER.filter(function (c) { return L.read && L.read[c] && (L.cond[c] || L.prog[c]); }).map(function (c) { var r = L.read[c]; return "<li><b>" + NM[c] + ":</b> " + (r.lean === "supportive" ? "supportive" : r.lean === "pressure" ? "pressure" : "neutral") + (r.notes.length ? " — " + esc(r.notes.join("; ")) : " — no change large enough to move the read") + "</li>"; }).join("");
    var hist = R.slice(-16).reverse().map(function (r) { return "<tr><td>" + dt(r.week, true) + "</td>" + ORDER.map(function (c) {
      var C = r.cond[c], M = mainStage(r.prog[c]), a = C ? '<span class="cp-ge2">G/E ' + C.ge + '% <small class="' + cls(C.ge_wk == null ? null : C.ge - C.ge_wk) + '">' + sg(C.ge_wk == null ? null : C.ge - C.ge_wk) + "</small></span>" : "",
        b = M ? '<span class="cp-st">' + esc(M[0]) + " " + M[1].tw + "%" + (M[1].avg != null ? ' <small class="' + cls(M[1].tw - M[1].avg) + '">' + sg(M[1].tw - M[1].avg) + " vs avg</small>" : "") + "</span>" : "";
      return "<td>" + (a || b ? a + b : '<span class="note">not reported</span>') + "</td>"; }).join("") + "</tr>"; }).join("");
    return '<div class="tile wide cp"><h2>USDA Crop Progress <span class="h2note">week ended ' + dt(L.week, true) + " · released " + dt(L.released) + ", 4:00 PM ET · " + esc(D.release_rule || "") + "</span></h2>" +
      '<div class="cp-g">' + cards + "</div>" + explorer(R) +
      (take ? '<div class="obs-box"><b>MARKET READ · rule-based, not a signal</b><ul>' + take + "</ul></div>" : "") +
      '<h3 class="cp-sub">By week · condition (G/E, change w/w) and the stage under way</h3><div class="note cp-gap">USDA rates corn and soybean condition until harvest is well along (mid-October), then reports harvest progress only; winter wheat is rated from autumn. "Not reported" means USDA did not publish that crop that week.</div><div class="tbl-scroll"><table class="cp-t cp-hist"><thead><tr><th>Week ended</th>' + ORDER.map(function (c) { return "<th>" + NM[c] + "</th>"; }).join("") + "</tr></thead><tbody>" + hist + "</tbody></table></div>" +
      '<div class="note cp-src">Source: <a href="' + (root.safeUrl ? safeUrl(L.url || "https://esmis.nal.usda.gov/publication/crop-progress") : "#") + '" target="_blank" rel="noopener">USDA NASS Crop Progress</a>, national (18-state) rows as published. ' + esc(D.method || "") + " Trade-estimate surveys are not public data and are not shown.</div></div>";
  }
  function paint() { var B = doc.getElementById("itBody"), P = doc.getElementById("panel-intel"); if (!B || !P || !P.classList.contains("it-on-crop")) return; var h = html(); if (B._cp !== h) { B.innerHTML = h; B._cp = h; } }
  doc.addEventListener("click", function (ev) {
    var t = ev.target.closest && ev.target.closest("[data-cpx-open],[data-cpx-c],[data-cpx-m],[data-cpx-close]"); if (!t || !t.closest("#itBody")) return;
    if (PLAY) { clearInterval(PLAY); PLAY = null; } X.wk = null;
    if (t.hasAttribute("data-cpx-open")) { X.c = t.getAttribute("data-cpx-open"); X.hover = null; }
    else if (t.hasAttribute("data-cpx-c")) { X.c = t.getAttribute("data-cpx-c"); X.hover = null; }
    else if (t.hasAttribute("data-cpx-m")) { X.m = t.getAttribute("data-cpx-m"); X.hover = null; }
    else X.c = null;
    xsave(); paint();
    var e = doc.getElementById("cpx"); if (e && t.hasAttribute("data-cpx-open")) e.scrollIntoView({ behavior: "smooth", block: "start" });
  });
  doc.addEventListener("mousemove", function (ev) {   /* hovering the chart moves the roller */
    var sv = ev.target.closest && ev.target.closest("#cpx .cx-main"); if (!sv || PLAY) return;
    var r = sv.getBoundingClientRect(), vb = 900, px = (ev.clientX - r.left) / r.width * vb, L = +sv.getAttribute("data-l"), Rt = +sv.getAttribute("data-r"), d0 = +sv.getAttribute("data-d0"), d1 = +sv.getAttribute("data-d1");
    var d = d0 + (px - L) / (vb - L - Rt) * (d1 - d0), M = model(D.reports || [], X.c, X.m); if (!M) return;
    var bi = 0; M.C.forEach(function (p, j) { if (Math.abs(p.d - d) < Math.abs(M.C[bi].d - d)) bi = j; });
    if (bi !== at(M)) { X.wk = bi; paintStage(); }
  });
  function load() {
    fetch(API, { headers: { Accept: "application/vnd.github.raw" }, cache: "no-store" }).then(function (r) { if (!r.ok) throw r.status; return r.json(); })
      .catch(function () { return fetch(RAW + "?t=" + Date.now(), { cache: "no-store" }).then(function (r) { if (!r.ok) throw r.status; return r.json(); }); })
      .then(function (j) { D = j; paint(); }).catch(function () { D = D || { reports: [] }; paint(); });
  }
  var css = doc.createElement("style");
  css.textContent = ".cp-g{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:12px;margin-bottom:12px}.cp-c{border:1px solid rgba(255,255,255,.06);border-radius:10px;padding:12px 14px;background:rgba(255,255,255,.015)}" +
    ".cp-h{display:flex;justify-content:space-between;align-items:center}.cp-h b{font:600 14px 'IBM Plex Sans',sans-serif}.cp-lean{font:600 10px 'IBM Plex Mono',monospace;letter-spacing:.08em;text-transform:uppercase;padding:2px 7px;border-radius:5px;border:1px solid rgba(255,255,255,.12);color:var(--muted)}" +
    ".cp-lean.up{color:var(--green);border-color:rgba(116,201,156,.4)}.cp-lean.dn{color:var(--red);border-color:rgba(236,143,136,.4)}.cp-ge{margin-top:8px}.cp-ge b{font:600 26px 'IBM Plex Mono',monospace}.cp-ge span{margin-left:8px;font-size:12px;color:var(--faint)}" +
    ".cp-ch{font-size:12.5px;margin:2px 0 6px}.cp-ch span{margin-right:8px}.cp-sp{width:100%;height:70px;display:block;margin-top:4px}.cp-sp text{fill:var(--faint,#8592a6);font:10px 'IBM Plex Mono',monospace}" +
    ".cp-lg{font-size:10.5px;color:var(--faint);margin-bottom:6px}.cp-lg i{display:inline-block;width:12px;height:2px;vertical-align:middle;margin:0 4px 0 8px}.cp-lg i.a{background:#6ed2eb}.cp-lg i.b{background:rgba(214,222,235,.45)}" +
    ".cp-t{width:100%;border-collapse:collapse;font-size:12.5px;margin-top:6px}.cp-t th,.cp-t td{padding:4px 6px;text-align:right}.cp-t th:first-child,.cp-t td:first-child{text-align:left}.cp-n{font-size:12px;color:var(--muted);margin-top:6px}" +
    ".cp-sp[data-cpx-open]{cursor:zoom-in}.cp-open{font:500 10.5px 'IBM Plex Mono',monospace;color:#6ed2eb;margin-left:8px;cursor:pointer;letter-spacing:.04em}" +
    ".cx{border:1px solid rgba(110,210,235,.25);border-radius:12px;padding:12px 14px;margin:4px 0 14px;background:rgba(110,210,235,.02)}.cx-hd{display:flex;justify-content:space-between;align-items:center;margin-bottom:8px}.cx-hd b{font:600 14px 'IBM Plex Sans',sans-serif}.cx-x{cursor:pointer;font-size:20px;color:var(--faint);padding:0 6px}" +
    ".cx-tabs{display:flex;flex-wrap:wrap;gap:4px;margin-bottom:8px}.cx-tabs button{appearance:none;border:1px solid rgba(255,255,255,.08);background:transparent;color:var(--muted);font:500 12px 'IBM Plex Sans',sans-serif;padding:4px 10px;border-radius:6px;cursor:pointer}.cx-tabs button[aria-pressed=true]{border-color:rgba(110,210,235,.6);color:#d6f1f8;background:rgba(110,210,235,.08)}.cx-sep{width:1px;background:rgba(255,255,255,.1);margin:0 4px}" +
    ".cx-svg{width:100%;height:auto;display:block}.cx-g{stroke:rgba(255,255,255,.06)}.cx-a{fill:var(--faint,#8592a6);font:10.5px 'IBM Plex Mono',monospace}.cx-l{fill:none;stroke-width:1.2}.cx-l.old{stroke:rgba(214,222,235,.22)}.cx-l.last{stroke:rgba(214,222,235,.65);stroke-dasharray:4 3}.cx-l.cur{stroke:#6ed2eb;stroke-width:2.4}.cx-l.avg{stroke:#d9b46a;stroke-width:1.6;stroke-dasharray:6 4}" +
    ".cx-p{fill:#6ed2eb}.cx-h{stroke:rgba(255,255,255,.35);stroke-dasharray:2 3}.cx-yl{fill:rgba(214,222,235,.7);font:600 10.5px 'IBM Plex Mono',monospace}.cx-yl.cur{fill:#6ed2eb}.cx-yl.avgt{fill:#d9b46a}" +
    ".cx-leg{display:flex;flex-wrap:wrap;gap:14px;font-size:11.5px;color:var(--faint);margin:4px 0}.cx-leg i{display:inline-block;width:16px;height:0;border-top:2px solid;vertical-align:middle;margin-right:5px}.cx-leg i.cur{border-color:#6ed2eb}.cx-leg i.last{border-top:2px dashed rgba(214,222,235,.65)}.cx-leg i.old{border-color:rgba(214,222,235,.22)}.cx-leg i.avg{border-top:2px dashed #d9b46a}" +
    ".cx-ro{display:flex;flex-wrap:wrap;gap:12px;font:12px 'IBM Plex Mono',monospace;margin:6px 0;min-height:18px}.cx-ro em{font-style:normal;color:var(--muted)}.cx-ro span.cur b{color:#6ed2eb}.cx-ro span.avg b{color:#d9b46a}.cx-ro small{font-size:10.5px}" +
    ".cx-b{fill:rgba(214,222,235,.18)}.cx-b.cur{fill:rgba(110,210,235,.55)}.cx-bl{fill:var(--muted);font:600 10.5px 'IBM Plex Mono',monospace}.cx-bl.cur{fill:#d6f1f8}.cx-ab2{display:flex;flex-wrap:wrap;gap:14px;font-size:12.5px;margin:4px 0 6px}.cx-n{font-size:11.5px;margin-top:6px}.cx-pt td:last-child{white-space:nowrap}" +
    ".cx-stage{display:grid;grid-template-columns:minmax(0,1fr) 260px;gap:16px;align-items:start}@media(max-width:900px){.cx-stage{grid-template-columns:1fr}}" +
    ".cx-main .cx-band{fill:rgba(214,222,235,.07)}.cx-l.ghost{stroke:rgba(110,210,235,.22);stroke-dasharray:2 4}.cx-l.cur{stroke-linejoin:round;stroke-linecap:round}.cx-mt{stroke:rgba(255,255,255,.18)}.cx-zero{stroke:rgba(217,180,106,.45);stroke-dasharray:3 3}" +
    ".cx-head{fill:#e9fbff;stroke:#6ed2eb;stroke-width:2}.cx-halo{fill:rgba(110,210,235,.16);animation:cxPulse 1.8s ease-out infinite;transform-box:fill-box;transform-origin:center}@keyframes cxPulse{0%{opacity:.9;transform:scale(.6)}100%{opacity:0;transform:scale(2.1)}}" +
    ".cx-tag rect{fill:#0f2a33;stroke:rgba(110,210,235,.55)}.cx-tag text{fill:#e9fbff;font:600 11px 'IBM Plex Mono',monospace}.cx-dv.up{fill:#74c99c}.cx-dv.dn{fill:#ec8f88}.cx-dv.fut{opacity:.22}.cx-dv.on{stroke:#fff;stroke-width:1}" +
    ".cx-leg i.band{height:8px;border:0;background:rgba(214,222,235,.14);border-radius:2px}" +
    ".cx-roll{display:flex;align-items:center;gap:8px;margin-top:8px;padding:8px 10px;border:1px solid rgba(255,255,255,.07);border-radius:10px;background:rgba(255,255,255,.02)}" +
    ".cx-play{width:34px;height:34px;border-radius:50%;border:1px solid rgba(110,210,235,.55);background:radial-gradient(circle at 35% 30%,rgba(110,210,235,.35),rgba(110,210,235,.08));color:#e9fbff;font:600 12px sans-serif;cursor:pointer;flex:0 0 auto}.cx-play:hover{box-shadow:0 0 0 4px rgba(110,210,235,.12)}" +
    ".cx-step{width:26px;height:26px;border-radius:6px;border:1px solid rgba(255,255,255,.1);background:transparent;color:var(--muted);font-size:16px;line-height:1;cursor:pointer;flex:0 0 auto}.cx-step:hover{color:#fff;border-color:rgba(110,210,235,.5)}" +
    ".cx-track{position:relative;flex:1;min-width:120px;height:28px}.cx-track input{position:absolute;inset:0;width:100%;margin:0;appearance:none;-webkit-appearance:none;background:transparent;z-index:2;cursor:pointer}" +
    ".cx-track input::-webkit-slider-runnable-track{height:4px;border-radius:4px;background:linear-gradient(90deg,#6ed2eb var(--p),rgba(255,255,255,.1) var(--p))}.cx-track input::-moz-range-track{height:4px;border-radius:4px;background:linear-gradient(90deg,#6ed2eb var(--p),rgba(255,255,255,.1) var(--p))}" +
    ".cx-track input::-webkit-slider-thumb{-webkit-appearance:none;width:16px;height:16px;margin-top:-6px;border-radius:50%;background:#e9fbff;border:3px solid #6ed2eb;box-shadow:0 0 10px rgba(110,210,235,.7)}.cx-track input::-moz-range-thumb{width:12px;height:12px;border-radius:50%;background:#e9fbff;border:3px solid #6ed2eb}" +
    ".cx-track input:focus-visible::-webkit-slider-thumb{outline:2px solid #d9b46a}.cx-ticks{position:absolute;left:8px;right:8px;top:19px;display:flex;justify-content:space-between;pointer-events:none}.cx-ticks i{width:2px;height:5px;background:rgba(255,255,255,.15);border-radius:1px}.cx-ticks i.on{background:rgba(110,210,235,.6)}" +
    ".cx-rl{font:500 11px 'IBM Plex Mono',monospace;color:var(--faint);white-space:nowrap}" +
    ".cx-pan{border:1px solid rgba(110,210,235,.18);border-radius:12px;padding:14px 14px 12px;background:linear-gradient(180deg,rgba(110,210,235,.06),rgba(110,210,235,0) 60%)}.cx-wk{font-size:12px;color:var(--muted)}" +
    ".cx-big{display:flex;align-items:baseline;gap:8px;margin:2px 0 4px}#cpx .cx-big b{font:600 44px/1 'IBM Plex Mono',monospace!important;color:#e9fbff!important;letter-spacing:-.02em}.cx-big span{font-size:12px;color:var(--faint)}" +
    ".cx-ctx{font:500 13px 'IBM Plex Sans',sans-serif;color:#e9d3a2;margin:6px 0 8px}.cx-chips{display:flex;flex-direction:column;gap:4px;margin-bottom:10px}.cx-chip{font-size:12px;color:var(--muted)}.cx-chip b{font:600 13px 'IBM Plex Mono',monospace;margin-right:4px}.cx-chip.up b{color:var(--green)}.cx-chip.dn b{color:var(--red)}" +
    ".cx-mix{display:flex;height:22px;border-radius:6px;overflow:hidden;gap:1px}.cx-mix span{display:flex;align-items:center;justify-content:center;font:600 10.5px 'IBM Plex Mono',monospace;color:rgba(10,14,18,.85);transition:flex .45s ease}" +
    ".cx-mixl{display:flex;flex-wrap:wrap;gap:3px 10px;margin-top:5px;font-size:10.5px;color:var(--faint)}.cx-mixl i{display:inline-block;width:8px;height:8px;border-radius:2px;margin-right:4px;vertical-align:middle}" +
    ".cx-pb div{display:grid;grid-template-columns:62px 1fr 40px;align-items:center;gap:6px;font-size:11.5px;color:var(--muted);margin:4px 0}.cx-pb em{height:8px;border-radius:4px;background:rgba(255,255,255,.06);overflow:hidden}.cx-pb em i{display:block;height:100%;border-radius:4px;transition:width .45s ease}.cx-pb i.cur{background:#6ed2eb}.cx-pb i.avg{background:#d9b46a}.cx-pb i.ly{background:rgba(214,222,235,.5)}.cx-pb b{font:600 12px 'IBM Plex Mono',monospace;text-align:right;color:var(--ink)}" +
    ".cx-runs{display:flex;flex-wrap:wrap;gap:4px;margin-top:12px}.cx-runs span{display:flex;flex-direction:column;align-items:center;padding:4px 7px;border-radius:7px;border:1px solid rgba(255,255,255,.06);min-width:44px}.cx-runs span.on{border-color:rgba(110,210,235,.55);background:rgba(110,210,235,.08)}.cx-runs em{font-style:normal;font-size:10px;color:var(--faint)}.cx-runs b{font:600 12px 'IBM Plex Mono',monospace}" +
    "@media (prefers-reduced-motion:reduce){.cx-halo{animation:none}.cx-mix span,.cx-pb em i{transition:none}}" +
    ".cp-sub{font:600 11.5px 'IBM Plex Mono',monospace;letter-spacing:.08em;text-transform:uppercase;color:#cdb07a;margin:14px 0 6px}.cp-hist td small{font-size:10.5px;margin-left:3px}.cp-hist td span{display:inline}.cp-hist td .cp-ge2,.cp-hist td .cp-st{display:block;white-space:nowrap}.cp-hist td{text-align:right;vertical-align:top}.cp-st{font-size:11.5px;color:var(--muted)}.cp-fin{font-size:11px;color:var(--faint);margin-top:8px}.cp-gap{font-size:11.5px;margin:-2px 0 6px}.cp-src{margin-top:10px;font-size:11.5px}";
  doc.head.appendChild(css);
  root.CROP_UI = { html: html, paint: paint };
  load(); setInterval(load, 15 * 60 * 1000);
})(typeof window !== "undefined" ? window : this);

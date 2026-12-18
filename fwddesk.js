/* fwddesk.js — USD/CAD Forward & Swap Desk (owner, Dec 18 2026: Bloomberg FXFA / EBS-style terminal with a Tiles view and an
   Institutional Ladder view). Rendered into #fx-fwdmx (FX & Rates › Forwards) by fwd.js on every repricing.
   Numbers: the desk's covered-interest-parity forwards (fwd.js) — spot × DF_USD ÷ DF_CAD from US Treasury and Government of
   Canada yields. Theoretical, not dealer quotes. Nothing here is sample data.
     Days            ACT/365 from the spot value date (T+1)
     Swap points     (Outright − Spot) × 10,000 pips
     DoD             today's points − the points priced from the previous official close (its spot, yields and trade date)
     Ann. carry      ((Outright − Spot) / Spot) × 365 / Days — the implied rate differential (×100 = bps)
     Roll / mo       forward-forward points to the next value date, per 30.4 days
     Broken date     priced exactly from the same curves (not interpolated); the two surrounding tenors and the linear
                     interpolation between them are shown for reference
     Two-tenor calc  pin two tenors (tile or row click): forward-forward spread, day gap, implied differential A→B
   CAD/USD inverse: every outright and spot is 1 ÷ rate and points / DoD / carry are re-measured on that basis. */
(function (root) {
  "use strict";
  var doc = root.document, MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"], DAY = 864e5;
  var FD = { view: "tiles", hero: "out", inv: false, hz: "all", sk: "days", sd: 1, pins: [], hov: null, bd: "", open: true };
  try { var s = JSON.parse(localStorage.getItem("desk.fxd") || "null"); if (s) Object.assign(FD, s); else { FD.view = localStorage.getItem("desk.fwdview") === "feed" ? "ladder" : "tiles"; FD.inv = localStorage.getItem("desk.fwdinv") === "1"; } } catch (e) {}
  FD.pins = []; FD.hov = null;
  function save() { try { localStorage.setItem("desk.fxd", JSON.stringify({ view: FD.view, hero: FD.hero, inv: FD.inv, hz: FD.hz, sk: FD.sk, sd: FD.sd, bd: FD.bd, open: FD.open })); } catch (e) {} }
  var LAST = null, PREV = {};
  function sg(v, d, u) { return v == null || !isFinite(v) ? "—" : (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v).toFixed(d) + (u || ""); }
  function md(d) { return MON[d.getUTCMonth()] + " " + d.getUTCDate() + " \u2019" + String(d.getUTCFullYear()).slice(2); }
  function mon(d) { return MON[d.getUTCMonth()] + " \u2019" + String(d.getUTCFullYear()).slice(2); }
  function iso(d) { return d.toISOString().slice(0, 10); }
  /* interbank pip hierarchy: muted big figure, bold 2-digit pips, superscript pipette */
  function pip(x) { if (x == null || !isFinite(x)) return "—"; var s = x.toFixed(5), i = s.indexOf(".");
    return '<span class="px"><span class="bf">' + s.slice(0, i + 3) + '</span><b class="pp">' + s.slice(i + 3, i + 5) + '</b><sup class="pt">' + s.slice(i + 5) + "</sup></span>"; }
  function lab(t) { return t === "1Y" ? "12M" : t === "2Y" ? "24M" : t; }
  var KEY = { "1W": 1, "1M": 1, "3M": 1, "6M": 1, "12M": 1, "24M": 1 };
  function months(t) { var m = /^(\d+)M$/.exec(t); return m ? +m[1] : null; }
  function inHz(t) { var m = months(t);
    if (FD.hz === "key") return !!KEY[t]; if (FD.hz === "y1") return m == null || m <= 12; if (FD.hz === "y2") return m != null && m >= 13; return true; }
  function alpha(dod) { var a = Math.abs(dod); if (!(a >= 0.3)) return 0; return 0.06 + 0.14 * Math.min(1, (a - 0.3) / (4.5 - 0.3)); }

  /* one row per tenor, on the chosen quoting basis */
  function model(res, h1) {
    var S = res.spot, inv = FD.inv, S0 = inv ? 1 / S : S, yS = h1 && h1.spot > 0 ? (inv ? 1 / h1.spot : h1.spot) : null;
    var legs = (res.legs || []).filter(function (l) { return /^(1W|10D|EOM|\d+M|1Y|2Y)$/.test(l.t); }).sort(function (a, b) { return a.vd - b.vd; });
    var rows = legs.map(function (l) {
      var r = { t: lab(l.t), raw: l.t, vd: l.vd, days: l.days, F: null, pts: null, dod: null, carry: null, rU: l.rUSD, rC: l.rCAD };
      if (l.F == null) return r;
      r.F = inv ? 1 / l.F : l.F; r.pts = (r.F - S0) * 1e4; r.carry = (r.F / S0 - 1) * 365 / l.days * 100;
      var y = h1 && h1.by && h1.by[l.t];
      if (y && y.F != null && yS) r.dod = r.pts - ((inv ? 1 / y.F : y.F) - yS) * 1e4;
      return r;
    });
    rows.forEach(function (r, i) { var n = null; for (var j = i + 1; j < rows.length; j++) if (rows[j].days > r.days && rows[j].pts != null) { n = rows[j]; break; } if (n && r.pts != null) { r.roll = (n.pts - r.pts) / (n.days - r.days) * 30.4167; r.rollRaw = n.pts - r.pts; r.next = n.t; } });
    var mx = Math.max.apply(null, rows.map(function (r) { return Math.abs(r.pts || 0); }).concat([1]));
    rows.forEach(function (r) { r.depth = r.pts == null ? 0 : Math.abs(r.pts) / mx; });
    return { S: S0, spotDod: yS ? (S0 - yS) * 1e4 : null, h1: h1, rows: rows, by: rows.reduce(function (o, r) { o[r.t] = r; return o; }, {}), spotDate: res.spotDate };
  }

  /* ---------- shell (built once; inputs survive repricing) ---------- */
  function shell(box) {
    box.className = "fxd no-nf rl-off";   /* the desk colours its own numbers; no auto sign-colouring or chart value tags */
    box.innerHTML = '<div class="fxd-bar"></div>' +
      '<div class="fxd-ctl">' +
        '<span class="fxd-sw" role="group" aria-label="View"><button type="button" data-fxd="view" data-v="tiles">Tiles</button><button type="button" data-fxd="view" data-v="ladder">Ladder</button></span>' +
        '<span class="fxd-sw" role="group" aria-label="Hero metric"><button type="button" data-fxd="hero" data-v="out">Outright rate</button><button type="button" data-fxd="hero" data-v="pts">Swap points</button></span>' +
        '<span class="fxd-sw" role="group" aria-label="Quote"><button type="button" data-fxd="inv" data-v="0">USD/CAD</button><button type="button" data-fxd="inv" data-v="1">CAD/USD inverse</button></span>' +
        '<span class="fxd-pills" role="group" aria-label="Horizon"></span>' +
      "</div>" +
      '<details class="fxd-an"' + (FD.open ? " open" : "") + '><summary>Curve analytics &amp; calculators</summary><div class="fxd-an-g">' +
        '<div class="fxd-chart" data-ch="out"></div><div class="fxd-chart" data-ch="diff"></div>' +
        '<div class="fxd-tools"><div class="fxd-tool"><h4>Broken-date pricer</h4><div class="fxd-bdi"><button type="button" data-fxd-bdstep="-1" aria-label="One day earlier">−</button>' +
          '<input type="date" data-fxd-bd aria-label="Settlement date"><button type="button" data-fxd-bdstep="1" aria-label="One day later">+</button></div><div class="fxd-bdo"></div></div>' +
          '<div class="fxd-tool"><h4>Two-tenor spread <small>· click two tiles or rows to pin legs A and B</small></h4><div class="fxd-ffo"></div></div></div>' +
      "</div></details>" +
      '<div class="fxd-main"></div><p class="fxd-note"></p>';
    return box;
  }

  function barHTML(M, res, st) {
    var r12 = M.by["12M"], r24 = M.by["24M"], pair = FD.inv ? "CAD/USD" : "USD/CAD";
    var kv = function (k, v, s) { return '<div class="fxd-kv"><span>' + k + "</span><b>" + v + "</b>" + (s ? "<small>" + s + "</small>" : "") + "</div>"; };
    return '<div class="fxd-ttl"><b>' + pair + ' FORWARD &amp; SWAP DESK</b><span class="fxd-chip ' + (st ? st.k : "") + '">' + (st ? st.chip : "") + "</span></div>" +
      '<div class="fxd-kvs">' +
      kv("Spot reference", pip(M.S), M.spotDod == null ? "" : '<span class="' + (M.spotDod > 0 ? "up" : M.spotDod < 0 ? "dn" : "") + '">' + sg(M.spotDod, 1) + " pips " + (M.spotDod > 0 ? "▲" : M.spotDod < 0 ? "▼" : "") + "</span> vs " + (M.h1 ? M.h1.date : "prior close")) +
      kv("12M outright / points", r12 && r12.F != null ? pip(r12.F) : "—", r12 && r12.pts != null ? sg(r12.pts, 1) + " pts" : "") +
      kv("24M outright / points", r24 && r24.F != null ? pip(r24.F) : "—", r24 && r24.pts != null ? sg(r24.pts, 1) + " pts" : "") +
      kv("Implied 1Y rate spread", r12 && r12.carry != null ? sg(r12.carry * 100, 0) + " bps" : "—", r12 && r12.rU != null ? "USD " + r12.rU.toFixed(2) + "% · CAD " + r12.rC.toFixed(2) + "%" : "") +
      "</div>";
  }
  function pinOf(t) { var i = FD.pins.indexOf(t); return i < 0 ? "" : i === 0 ? "A" : "B"; }
  function heat(r) { var a = alpha(r.dod); return a ? ' style="--fa:' + a.toFixed(3) + '"' : ""; }
  function dir(r) { return r.dod == null || Math.abs(r.dod) < 0.3 ? "h-flat" : r.dod > 0 ? "h-up" : "h-dn"; }   /* heat class (row / tile background) */
  function dodHTML(r) { if (r.dod == null) return '<span class="fxd-dod">—</span>'; var d = dir(r).slice(2); return '<span class="fxd-dod ' + d + '">' + sg(r.dod, 1) + (d === "up" ? " ▲" : d === "dn" ? " ▼" : "") + "</span>"; }

  function tilesHTML(M) {
    return '<div class="fxd-tiles">' + M.rows.filter(function (r) { return inHz(r.t); }).map(function (r) {
      var p = pinOf(r.t), f = PREV[r.t], fl = f != null && r.F != null && Math.abs(r.F - f) > 5e-7 ? (r.F > f ? " fl-u" : " fl-d") : "";
      if (r.F == null) return '<div class="fxd-c h-flat"><div class="fxd-ch"><b>' + r.t + "</b><span>" + md(r.vd) + "</span><em>" + r.days + 'd</em></div><div class="fxd-hero">—</div><div class="fxd-sec">rate input unavailable</div></div>';
      var hero = FD.hero === "pts" ? '<span class="fxd-pts">' + sg(r.pts, 1) + "<small> pts</small></span>" : pip(r.F), sec = FD.hero === "pts" ? r.F.toFixed(5) : sg(r.pts, 1) + " pts";
      return '<button type="button" class="fxd-c ' + dir(r) + fl + (p ? " pin" : "") + (FD.hov === r.t ? " hov" : "") + '"' + heat(r) + ' data-fxd-t="' + r.t + '" aria-pressed="' + !!p + '" title="' + r.t + " · value " + iso(r.vd) + " · USD " + (r.rU != null ? r.rU.toFixed(3) : "—") + "% · CAD " + (r.rC != null ? r.rC.toFixed(3) : "—") + '%">' +
        (p ? '<i class="fxd-pin">' + p + "</i>" : "") +
        '<div class="fxd-ch"><b>' + r.t + "</b><span>" + md(r.vd) + "</span><em>" + r.days + "d</em></div>" +
        '<div class="fxd-hero">' + hero + '</div><div class="fxd-sec"><span>' + sec + "</span>" + dodHTML(r) + "</div>" +
        '<div class="fxd-ft"><span>Carry <b>' + sg(r.carry, 2, "%") + "</b></span><span>Roll <b>" + (r.roll == null ? "—" : sg(r.roll, 1)) + "</b>/mo</span></div>" +
        '<i class="fxd-depth" style="width:' + (r.depth * 100).toFixed(1) + '%"></i></button>';
    }).join("") + "</div>";
  }
  var COLS = [["t", "Tenor"], ["vd", "Value date"], ["days", "Days (ACT/365)"], ["F", "Outright rate"], ["pts", "Swap points"], ["dod", "DoD chg (pts)"], ["roll", "Fwd-fwd roll /mo"], ["carry", "Ann. carry %"], ["depth", "Curve depth"]];
  function ladderHTML(M) {
    var rows = M.rows.filter(function (r) { return inHz(r.t); }).slice(), k = FD.sk, s = FD.sd;
    rows.sort(function (a, b) { var A = k === "t" || k === "vd" ? a.days : a[k], B = k === "t" || k === "vd" ? b.days : b[k];
      if (A == null) return 1; if (B == null) return -1; return (A - B) * s; });
    var th = COLS.map(function (c) { var on = FD.sk === c[0] || (c[0] === "vd" && FD.sk === "days") && false;
      return '<th class="' + (c[0] === "t" || c[0] === "vd" ? "" : "n") + '"><button type="button" data-fxd-sort="' + c[0] + '" aria-sort="' + (FD.sk === c[0] ? (FD.sd > 0 ? "ascending" : "descending") : "none") + '">' + c[1] + (FD.sk === c[0] ? (FD.sd > 0 ? " ▴" : " ▾") : "") + "</button></th>"; }).join("");
    var spot = '<tr class="fxd-spot"><td><b>SPOT</b></td><td>' + (M.spotDate ? md(M.spotDate) : "—") + '</td><td class="n">0</td><td class="n">' + pip(M.S) + '</td><td class="n">—</td><td class="n">' +
      (M.spotDod == null ? "—" : '<span class="fxd-dod ' + (M.spotDod > 0 ? "up" : M.spotDod < 0 ? "dn" : "flat") + '">' + sg(M.spotDod, 1) + " pips</span>") + '</td><td class="n">—</td><td class="n">—</td><td></td></tr>';
    return '<div class="fxd-lw"><table class="fxd-l"><thead><tr>' + th + "</tr></thead><tbody>" + spot + rows.map(function (r) {
      var p = pinOf(r.t), f = PREV[r.t], fl = f != null && r.F != null && Math.abs(r.F - f) > 5e-7 ? (r.F > f ? " fl-u" : " fl-d") : "";
      return '<tr class="' + dir(r) + fl + (p ? " pin" : "") + (FD.hov === r.t ? " hov" : "") + '"' + heat(r) + ' data-fxd-t="' + r.t + '" tabindex="0" aria-selected="' + !!p + '">' +
        "<td><b>" + r.t + "</b>" + (p ? '<i class="fxd-pin">' + p + "</i>" : "") + " <small>" + mon(r.vd) + "</small></td><td>" + md(r.vd) + '</td><td class="n">' + r.days + "</td>" +
        '<td class="n">' + pip(r.F) + '</td><td class="n">' + sg(r.pts, 1) + '</td><td class="n">' + dodHTML(r) + '</td><td class="n">' + (r.roll == null ? "—" : sg(r.roll, 1)) + "</td>" +
        '<td class="n">' + sg(r.carry, 2, "%") + '</td><td><i class="fxd-dbar"><i style="width:' + (r.depth * 100).toFixed(1) + '%"></i></i></td></tr>';
    }).join("") + "</tbody></table></div>";
  }

  /* ---------- analytics ---------- */
  function chartHTML(M, kind) {
    var R = M.rows.filter(function (r) { return r.F != null; }); if (!R.length) return "";
    var W = 460, H = 200, L = kind === "out" ? 58 : 50, Rt = 14, T = 22, B = 26, pw = W - L - Rt, ph = H - T - B, maxD = R[R.length - 1].days;
    var val = function (r) { return kind === "out" ? r.F : r.carry * 100; };
    var vs = R.map(val).concat(kind === "out" ? [M.S] : []), lo = Math.min.apply(null, vs), hi = Math.max.apply(null, vs), pad = (hi - lo) * 0.1 || Math.abs(hi) * 0.01 || 1; lo -= pad; hi += pad;
    var X = function (d) { return L + pw * d / maxD; }, Y = function (v) { return T + ph * (1 - (v - lo) / (hi - lo)); }, g = "";
    for (var i = 0; i <= 3; i++) { var v = lo + (hi - lo) * i / 3; g += '<line x1="' + L + '" x2="' + (W - Rt) + '" y1="' + Y(v).toFixed(1) + '" y2="' + Y(v).toFixed(1) + '" class="g"/><text x="' + (L - 5) + '" y="' + (Y(v) + 3.5).toFixed(1) + '" class="ax" text-anchor="end">' + (kind === "out" ? v.toFixed(4) : v.toFixed(0)) + "</text>"; }
    if (kind === "out") g += '<line x1="' + L + '" x2="' + (W - Rt) + '" y1="' + Y(M.S).toFixed(1) + '" y2="' + Y(M.S).toFixed(1) + '" stroke="#38bdf8" stroke-dasharray="5 4"/><text x="' + (W - Rt) + '" y="' + (Y(M.S) - 4).toFixed(1) + '" class="ax" text-anchor="end" style="fill:#38bdf8">SPOT ' + M.S.toFixed(5) + "</text>";
    var d = (kind === "out" ? "M" + X(0).toFixed(1) + "," + Y(M.S).toFixed(1) + " L" : "M") + R.map(function (r) { return X(r.days).toFixed(1) + "," + Y(val(r)).toFixed(1); }).join(" L");
    g += '<path d="' + d + '" fill="none" stroke="' + (kind === "out" ? "#e2e8f0" : "#f59e0b") + '" stroke-width="1.8"/>';
    R.forEach(function (r) { var on = FD.hov === r.t || FD.pins.indexOf(r.t) >= 0;
      g += '<circle cx="' + X(r.days).toFixed(1) + '" cy="' + Y(val(r)).toFixed(1) + '" r="' + (on ? 5 : 3) + '" class="pt' + (on ? " on" : "") + '" data-fxd-t="' + r.t + '" fill="' + (kind === "out" ? "#e2e8f0" : "#f59e0b") + '"><title>' + r.t + " · " + iso(r.vd) + " · " + (kind === "out" ? r.F.toFixed(5) + " · " + sg(r.pts, 1) + " pts" : sg(r.carry * 100, 1) + " bps") + "</title></circle>"; });
    ["1M", "6M", "12M", "18M", "24M"].forEach(function (t) { var r = M.by[t]; if (r && r.F != null) g += '<text x="' + X(r.days).toFixed(1) + '" y="' + (H - 8) + '" class="ax" text-anchor="middle">' + t + "</text>"; });
    var t1 = kind === "out" ? "Outright forward curve vs spot" : "Implied rate differential (bps)";
    return '<div class="fxd-cht">' + t1 + "</div>" + '<svg viewBox="0 0 ' + W + " " + H + '" class="fxd-svg" role="img" aria-label="' + t1 + '">' + g + "</svg>";
  }
  function priceAt(vd) {   /* exact CIP price for any value date, same curves and day count as the tenors */
    var A = LAST; if (!A || !A.I || !A.res.spotDate) return null;
    var days = Math.round((vd - A.res.spotDate) / DAY); if (days < 1) return null;
    var T = days / 365, C = root.FWD, rU = C.rateAt(A.I.us, T), rC = C.rateAt(A.I.ca, T); if (rU == null || rC == null) return null;
    var F = A.res.spot * C.df(rU, T) / C.df(rC, T); return { days: days, F: F, rU: rU, rC: rC };
  }
  function bdHTML(M) {
    var sd = M.spotDate; if (!sd) return "";
    if (!FD.bd) { var dflt = new Date(sd.getTime() + 105 * DAY); FD.bd = iso(dflt); }
    var vd = new Date(FD.bd + "T00:00:00Z"), last = M.rows[M.rows.length - 1];
    if (!(vd > sd)) return '<p class="fxd-mu">Pick a date after the spot date (' + md(sd) + ").</p>";
    if (last && vd > last.vd) return '<p class="fxd-mu">The curve runs to ' + md(last.vd) + " (24M).</p>";
    var P = priceAt(vd); if (!P) return '<p class="fxd-mu">No rate input for that date.</p>';
    var F = FD.inv ? 1 / P.F : P.F, pts = (F - M.S) * 1e4, carry = (F / M.S - 1) * 365 / P.days * 100;
    var a = null, b = null; M.rows.forEach(function (r) { if (r.F == null) return; if (r.vd <= vd) a = r; if (!b && r.vd >= vd) b = r; });
    var lin = a && b && b.days > a.days ? a.pts + (b.pts - a.pts) * (P.days - a.days) / (b.days - a.days) : a && b ? a.pts : null;
    var biz = root.FWD.isBiz(vd);
    return '<div class="fxd-kv2"><span>Value date</span><b>' + md(vd) + (biz ? "" : ' <small class="dn">not a NY + Toronto business day</small>') + "</b>" +
      "<span>Between</span><b>" + (a ? a.t : "spot") + " – " + (b ? b.t : "—") + "</b><span>Days (ACT/365)</span><b>" + P.days + "</b>" +
      "<span>Outright</span><b>" + pip(F) + "</b><span>Swap points</span><b>" + sg(pts, 1) + "</b>" +
      "<span>Ann. carry · diff</span><b>" + sg(carry, 2, "%") + " · " + sg(carry * 100, 0) + " bps</b>" +
      (lin != null ? "<span>Linear interp. ref.</span><b>" + sg(lin, 1) + " pts <small>(" + sg(pts - lin, 1) + " vs exact)</small></b>" : "") + "</div>";
  }
  function ffHTML(M) {
    if (FD.pins.length < 2) return '<p class="fxd-mu">' + (FD.pins.length ? "Leg A = " + FD.pins[0] + " — pick leg B." : "No legs pinned.") + "</p>";
    var A = M.by[FD.pins[0]], B = M.by[FD.pins[1]]; if (!A || !B || A.F == null || B.F == null) return '<p class="fxd-mu">A pinned leg is unavailable.</p>';
    if (B.days < A.days) { var t = A; A = B; B = t; }
    var dd = B.days - A.days, ff = B.pts - A.pts, imp = dd ? (B.F / A.F - 1) * 365 / dd * 1e4 : null;
    return '<div class="fxd-kv2"><span>Leg A · ' + A.t + "</span><b>" + pip(A.F) + " <small>" + md(A.vd) + "</small></b><span>Leg B · " + B.t + "</span><b>" + pip(B.F) + " <small>" + md(B.vd) + "</small></b>" +
      "<span>Fwd-fwd spread</span><b>" + sg(ff, 1) + " pips</b><span>Day count gap</span><b>" + dd + " days</b>" +
      "<span>Implied diff A→B</span><b>" + (imp == null ? "—" : sg(imp, 0) + " bps ann.") + "</b><span>Per month</span><b>" + (dd ? sg(ff / dd * 30.4167, 1) + " pips" : "—") + "</b></div>" +
      '<button type="button" class="fxd-clr" data-fxd-clear>Clear legs</button>';
  }

  /* ---------- render ---------- */
  function render(res, h1, I, st) {
    var box = doc.getElementById("fx-fwdmx"); if (!box || !res) return;
    LAST = { res: res, h1: h1, I: I, st: st };
    if (!box.querySelector(".fxd-main")) shell(box);
    var M = model(res, h1);
    box.querySelector(".fxd-bar").innerHTML = barHTML(M, res, st);
    [].forEach.call(box.querySelectorAll("[data-fxd]"), function (b) { var k = b.getAttribute("data-fxd"), v = b.getAttribute("data-v");
      b.setAttribute("aria-pressed", String(k === "view" ? FD.view === v : k === "hero" ? FD.hero === v : FD.inv === (v === "1"))); });
    var cnt = function (h) { var o = FD.hz; FD.hz = h; var n = M.rows.filter(function (r) { return inHz(r.t); }).length; FD.hz = o; return n; };
    box.querySelector(".fxd-pills").innerHTML = [["all", "All"], ["key", "Key benchmarks"], ["y1", "Year 1 (≤12M)"], ["y2", "Year 2 (13M–24M)"]].map(function (h) {
      return '<button type="button" data-fxd-hz="' + h[0] + '" aria-pressed="' + (FD.hz === h[0]) + '">' + h[1] + " <small>" + cnt(h[0]) + "</small></button>"; }).join("");
    var hero = box.querySelector('[data-fxd="hero"][data-v="pts"]'); if (hero) hero.parentNode.style.visibility = FD.view === "tiles" ? "" : "hidden";
    var main = box.querySelector(".fxd-main"), lw = main.querySelector(".fxd-lw"), sc = lw ? lw.scrollTop : 0;
    main.innerHTML = FD.view === "ladder" ? ladderHTML(M) : tilesHTML(M);
    if (sc) { var nl = main.querySelector(".fxd-lw"); if (nl) nl.scrollTop = sc; }
    if (FD.open) { box.querySelector('[data-ch="out"]').innerHTML = chartHTML(M, "out"); box.querySelector('[data-ch="diff"]').innerHTML = chartHTML(M, "diff"); }
    var bi = box.querySelector("[data-fxd-bd]"); if (bi && doc.activeElement !== bi) { bdHTML(M); bi.value = FD.bd; if (M.spotDate) { bi.min = iso(new Date(M.spotDate.getTime() + DAY)); var lr = M.rows[M.rows.length - 1]; if (lr) bi.max = iso(lr.vd); } }
    box.querySelector(".fxd-bdo").innerHTML = bdHTML(M);
    box.querySelector(".fxd-ffo").innerHTML = ffHTML(M);
    box.querySelector(".fxd-note").innerHTML = "Covered-interest-parity forwards from US Treasury (" + esc(I && I.usDate || "?") + ") and Government of Canada (" + esc(I && I.caDate || "?") + ") yields — theoretical, not dealer quotes. " +
      "Outrights reprice with every live spot tick; swap points and the DoD heat colours (vs the " + (h1 ? esc(h1.date) : "previous") + " close, priced from that day's spot and yields) move when the yields update. " +
      "Days ACT/365 from the spot date " + (M.spotDate ? md(M.spotDate) : "") + " (T+1). Roll /mo = forward-forward points to the next value date per 30.4 days. Carry = ((F − S) / S) × 365 / days, which is also the implied rate differential (× 100 = bps).";
    PREV = {}; M.rows.forEach(function (r) { if (r.F != null) PREV[r.t] = r.F; });
  }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function again() { if (LAST) { PREV = {}; render(LAST.res, LAST.h1, LAST.I, LAST.st); } }

  /* ---------- interaction ---------- */
  doc.addEventListener("click", function (e) {
    var box = e.target.closest && e.target.closest("#fx-fwdmx"); if (!box) return;
    var b = e.target.closest("[data-fxd]");
    if (b) { var k = b.getAttribute("data-fxd"), v = b.getAttribute("data-v"); if (k === "view") FD.view = v; else if (k === "hero") FD.hero = v; else FD.inv = v === "1"; save(); again(); return; }
    var h = e.target.closest("[data-fxd-hz]"); if (h) { FD.hz = h.getAttribute("data-fxd-hz"); save(); again(); return; }
    var s = e.target.closest("[data-fxd-sort]"); if (s) { var c = s.getAttribute("data-fxd-sort"); if (FD.sk === c) FD.sd = -FD.sd; else { FD.sk = c; FD.sd = c === "t" || c === "vd" || c === "days" ? 1 : -1; } save(); again(); return; }
    if (e.target.closest("[data-fxd-clear]")) { FD.pins = []; again(); return; }
    var st = e.target.closest("[data-fxd-bdstep]"); if (st) { var d = new Date((FD.bd || "2027-01-01") + "T00:00:00Z"); d = new Date(d.getTime() + (+st.getAttribute("data-fxd-bdstep")) * DAY); FD.bd = iso(d); save(); again(); return; }
    var t = e.target.closest("[data-fxd-t]"); if (t && !e.target.closest("svg")) { var tn = t.getAttribute("data-fxd-t"), i = FD.pins.indexOf(tn);
      if (i >= 0) FD.pins.splice(i, 1); else { FD.pins.push(tn); if (FD.pins.length > 2) FD.pins.shift(); } again(); }
  });
  doc.addEventListener("keydown", function (e) { if ((e.key === "Enter" || e.key === " ") && e.target.matches && e.target.matches("#fx-fwdmx tr[data-fxd-t]")) { e.preventDefault(); e.target.click(); } });
  doc.addEventListener("change", function (e) { var t = e.target; if (t.matches && t.matches("[data-fxd-bd]") && /^\d{4}-\d{2}-\d{2}$/.test(t.value)) { FD.bd = t.value; save(); t.blur(); again(); } });
  doc.addEventListener("toggle", function (e) { if (e.target.matches && e.target.matches("#fx-fwdmx .fxd-an")) { FD.open = e.target.open; save(); if (FD.open) again(); } }, true);
  /* hover cross-highlighting: a tenor lights up in the ladder / tiles and on both curve charts */
  doc.addEventListener("mouseover", function (e) {
    var t = e.target.closest && e.target.closest("#fx-fwdmx [data-fxd-t]"), tn = t ? t.getAttribute("data-fxd-t") : null;
    if (!e.target.closest || !e.target.closest("#fx-fwdmx")) tn = null;
    if (tn === FD.hov) return; FD.hov = tn;
    var box = doc.getElementById("fx-fwdmx"); if (!box) return;
    [].forEach.call(box.querySelectorAll("[data-fxd-t]"), function (el) { var on = el.getAttribute("data-fxd-t") === tn; el.classList.toggle("hov", on);
      if (el.tagName === "circle") el.setAttribute("r", on || FD.pins.indexOf(el.getAttribute("data-fxd-t")) >= 0 ? 5 : 3); });
  });

  var css = doc.createElement("style"); css.id = "fxd-css";
  css.textContent =
    "#fx-fwdmx.fxd{display:block!important;--bg:#070b14;--ln:#1e293b;--mu:#94a3b8;--hi:#f8fafc;--up:16,185,129;--dn:244,63,94;font-variant-numeric:tabular-nums;color:var(--hi)}" +
    ".fxmx-tile:has(#fx-fwdmx.fxd)>.fxmx-head{display:none}.fxmx-tile:has(#fx-fwdmx.fxd)>.stamp{display:none}" +
    ".fxd .px{white-space:nowrap;font-family:'IBM Plex Mono',monospace;font-variant-numeric:tabular-nums}.fxd .bf{color:var(--mu)}.fxd .pp{color:var(--hi);font-weight:700}.fxd .pt{font-size:.6em;color:var(--mu);vertical-align:.55em;line-height:0;margin-left:1px}" +
    ".fxd .up{color:rgb(var(--up))}.fxd .dn{color:rgb(var(--dn))}.fxd .fxd-dod.flat{color:var(--mu)}" +
    ".fxd-bar{display:flex;flex-wrap:wrap;gap:10px 18px;align-items:center;justify-content:space-between;padding:10px 12px;border:1px solid var(--ln);border-radius:8px;background:var(--bg);margin-bottom:10px}" +
    ".fxd-ttl{display:flex;align-items:center;gap:10px}.fxd-ttl b{font:700 13px 'IBM Plex Sans',sans-serif;letter-spacing:.08em}.fxd-chip{font:700 10px 'IBM Plex Mono',monospace;letter-spacing:.06em;padding:2px 7px;border-radius:4px;border:1px solid var(--ln);color:var(--mu)}.fxd-chip.live{color:#34d399;border-color:rgba(52,211,153,.5)}.fxd-chip.closed,.fxd-chip.stale,.fxd-chip.down{color:#fbbf24;border-color:rgba(251,191,36,.45)}" +
    ".fxd-kvs{display:flex;flex-wrap:wrap;gap:8px 26px}.fxd-kv>span{display:block;font-size:10.5px;color:var(--mu);text-transform:uppercase;letter-spacing:.05em}.fxd-kv>b{display:block;font-size:19px;font-weight:500}.fxd-kv>small{font-size:11px;color:var(--mu)}" +
    ".fxd-ctl{display:flex;flex-wrap:wrap;gap:8px 12px;align-items:center;margin-bottom:10px}.fxd-sw,.fxd-pills{display:inline-flex;border:1px solid var(--ln);border-radius:7px;overflow:hidden}" +
    ".fxd-sw button,.fxd-pills button{all:unset;cursor:pointer;padding:5px 12px;font:600 12px 'IBM Plex Sans',sans-serif;color:var(--mu)}.fxd-pills button small{opacity:.7;font-family:'IBM Plex Mono',monospace}" +
    ".fxd-sw button[aria-pressed=true],.fxd-pills button[aria-pressed=true]{background:#e2e8f0;color:#070b14}.fxd-sw button:focus-visible,.fxd-pills button:focus-visible{outline:2px solid #38bdf8;outline-offset:-2px}" +
    ".fxd-an{border:1px solid var(--ln);border-radius:8px;background:var(--bg);margin-bottom:10px}.fxd-an summary{cursor:pointer;padding:8px 12px;font:600 12px 'IBM Plex Sans',sans-serif;color:var(--mu)}" +
    ".fxd-an-g{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr) minmax(250px,.8fr);gap:10px;padding:0 12px 12px}.fxd-cht{font-size:11px;color:var(--mu);margin-bottom:2px}.fxd-svg{width:100%;height:auto;display:block}" +
    ".fxd-svg .g{stroke:#1e293b}.fxd-svg .ax{font:500 10px 'IBM Plex Mono',monospace;fill:#64748b}.fxd-svg .pt{cursor:pointer;stroke:#070b14;stroke-width:1}.fxd-svg .pt.on,.fxd-svg .pt.hov{fill:#38bdf8;r:5}" +
    ".fxd-tools{display:flex;flex-direction:column;gap:10px}.fxd-tool{border:1px solid var(--ln);border-radius:7px;padding:8px 10px}.fxd-tool h4{margin:0 0 6px;font:700 11.5px 'IBM Plex Sans',sans-serif;color:var(--hi)}.fxd-tool h4 small{font-weight:500;color:var(--mu)}" +
    ".fxd-bdi{display:flex;align-items:center;gap:4px;margin-bottom:6px}.fxd-bdi button{all:unset;cursor:pointer;width:24px;text-align:center;border:1px solid var(--ln);border-radius:5px;color:var(--mu)}.fxd-bdi input{background:#0b1220;color:var(--hi);border:1px solid var(--ln);border-radius:5px;padding:3px 6px;font:600 12px 'IBM Plex Mono',monospace;color-scheme:dark}" +
    ".fxd-kv2{display:grid;grid-template-columns:auto 1fr;gap:3px 12px;font-size:12px}.fxd-kv2 span{color:var(--mu)}.fxd-kv2 b{text-align:right;font-weight:600;font-family:'IBM Plex Mono',monospace}.fxd-kv2 small{color:var(--mu);font-weight:400}.fxd-mu{color:var(--mu);font-size:12px;margin:2px 0}" +
    ".fxd-clr{all:unset;cursor:pointer;margin-top:6px;font:600 11px 'IBM Plex Sans',sans-serif;color:#38bdf8}" +
    ".fxd-tiles{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:6px}" +
    ".fxd-c{all:unset;box-sizing:border-box;position:relative;display:block;cursor:pointer;border:1px solid var(--ln);border-radius:6px;padding:8px 9px 10px;background:var(--bg);overflow:hidden;min-width:0;transition:border-color .15s}" +
    ".fxd-c.h-up{background:linear-gradient(180deg,rgba(var(--up),var(--fa,0)),rgba(var(--up),calc(var(--fa,0)*.45))),var(--bg);border-color:rgba(var(--up),calc(.25 + var(--fa,0)*2))}" +
    ".fxd-c.h-dn{background:linear-gradient(180deg,rgba(var(--dn),var(--fa,0)),rgba(var(--dn),calc(var(--fa,0)*.45))),var(--bg);border-color:rgba(var(--dn),calc(.25 + var(--fa,0)*2))}" +
    ".fxd-c.hov,.fxd-c:hover{border-color:#64748b}.fxd-c.pin{outline:1.5px solid #38bdf8;outline-offset:-1.5px}.fxd-c:focus-visible{outline:2px solid #38bdf8}" +
    ".fxd-ch{display:flex;align-items:baseline;gap:6px;font-size:10.5px;color:var(--mu)}.fxd-ch b{color:var(--hi);font:700 12.5px 'IBM Plex Sans',sans-serif}.fxd-ch em{margin-left:auto;font-style:normal;font-family:'IBM Plex Mono',monospace}" +
    ".fxd-hero{font-size:clamp(17px,1.55vw,22px);margin:5px 0 2px;white-space:nowrap}.fxd-pts{font:700 1em 'IBM Plex Mono',monospace}.fxd-pts small{font-size:.55em;color:var(--mu);font-weight:500}" +
    ".fxd-sec{display:flex;justify-content:space-between;gap:6px;font:500 11.5px 'IBM Plex Mono',monospace;color:var(--mu)}.fxd-dod{font:700 11px 'IBM Plex Mono',monospace;padding:0 4px;border-radius:3px}.fxd-dod.up{background:rgba(var(--up),.14)}.fxd-dod.dn{background:rgba(var(--dn),.14)}.fxd-dod.flat{color:var(--mu)}" +
    ".fxd-ft{display:flex;justify-content:space-between;gap:6px;margin-top:6px;padding-top:5px;border-top:1px solid rgba(148,163,184,.12);font-size:10px;color:var(--mu)}.fxd-ft b{color:#cbd5e1;font-family:'IBM Plex Mono',monospace;font-weight:600}" +
    ".fxd-depth{position:absolute;left:0;bottom:0;height:2px;background:linear-gradient(90deg,#38bdf8,#818cf8)}.fxd-pin{position:absolute;right:6px;bottom:8px;font:700 10px 'IBM Plex Mono',monospace;font-style:normal;color:#070b14;background:#38bdf8;border-radius:3px;padding:0 4px}" +
    ".fxd-lw{max-height:min(72vh,980px);overflow:auto;border:1px solid var(--ln);border-radius:8px;background:var(--bg)}" +
    ".fxd-l{width:100%;border-collapse:separate;border-spacing:0;font-size:12.5px}.fxd-l thead th{position:sticky;top:0;z-index:2;background:#0b1220;border-bottom:1px solid var(--ln);padding:0;text-align:left}" +
    ".fxd-l thead th button{all:unset;cursor:pointer;display:block;padding:8px 10px;font:700 10.5px 'IBM Plex Sans',sans-serif;letter-spacing:.04em;text-transform:uppercase;color:var(--mu);white-space:nowrap}.fxd-l thead th.n button{text-align:right}" +
    ".fxd-l thead th button[aria-sort=ascending],.fxd-l thead th button[aria-sort=descending]{color:var(--hi)}.fxd-l td{padding:6px 10px;border-bottom:1px solid rgba(30,41,59,.7);white-space:nowrap}.fxd-l td.n{text-align:right;font-family:'IBM Plex Mono',monospace}" +
    ".fxd-l td small{color:var(--mu)}.fxd-l tbody tr{cursor:pointer}.fxd-l tbody tr.h-up{background:rgba(var(--up),var(--fa,0))}.fxd-l tbody tr.h-dn{background:rgba(var(--dn),var(--fa,0))}" +
    ".fxd-l tbody tr.hov td,.fxd-l tbody tr:hover td{background:rgba(56,189,248,.08)}.fxd-l tbody tr.pin td:first-child{box-shadow:inset 3px 0 0 #38bdf8}.fxd-l tbody tr:focus-visible{outline:2px solid #38bdf8;outline-offset:-2px}" +
    ".fxd-l .fxd-pin{position:static;margin-left:5px}.fxd-l .fxd-spot td{background:#0b1220;font-weight:600}.fxd-l .px{font-size:14px}" +
    ".fxd-dbar{display:inline-block;width:90px;height:6px;border-radius:3px;background:rgba(148,163,184,.12);vertical-align:middle}.fxd-dbar i{display:block;height:100%;border-radius:3px;background:linear-gradient(90deg,#38bdf8,#818cf8)}" +
    ".fxd .fl-u{animation:fxdU 1s ease-out}.fxd .fl-d{animation:fxdD 1s ease-out}@keyframes fxdU{0%{box-shadow:inset 0 0 0 999px rgba(var(--up),.3)}100%{box-shadow:inset 0 0 0 999px rgba(var(--up),0)}}@keyframes fxdD{0%{box-shadow:inset 0 0 0 999px rgba(var(--dn),.3)}100%{box-shadow:inset 0 0 0 999px rgba(var(--dn),0)}}" +
    ".fxd-note{font-size:11px;color:var(--mu);margin:10px 0 0;line-height:1.5}" +
    "html[data-theme=light] #fx-fwdmx.fxd{--bg:#fff;--ln:#d8dee8;--mu:#5b6676;--hi:#0f172a}html[data-theme=light] .fxd-l thead th,html[data-theme=light] .fxd-l .fxd-spot td{background:#f1f5f9}html[data-theme=light] .fxd-bdi input{background:#fff;color-scheme:light}" +
    "html[data-theme=light] .fxd-sw button[aria-pressed=true],html[data-theme=light] .fxd-pills button[aria-pressed=true]{background:#0f172a;color:#fff}html[data-theme=light] .fxd-ft b{color:#334155}" +
    "@media (max-width:1400px){.fxd-tiles{grid-template-columns:repeat(6,minmax(0,1fr))}}@media (max-width:1150px){.fxd-tiles{grid-template-columns:repeat(4,minmax(0,1fr))}.fxd-an-g{grid-template-columns:1fr 1fr}.fxd-tools{grid-column:1/-1;flex-direction:row;flex-wrap:wrap}.fxd-tool{flex:1;min-width:250px}}" +
    "@media (max-width:700px){.fxd-tiles{grid-template-columns:repeat(2,minmax(0,1fr))}.fxd-an-g{grid-template-columns:1fr}.fxd-kv>b{font-size:16px}}" +
    "@media (prefers-reduced-motion:reduce){.fxd .fl-u,.fxd .fl-d{animation:none}}";
  doc.head.appendChild(css);
  root.FWDDESK = { render: render, model: model, state: FD };
})(window);

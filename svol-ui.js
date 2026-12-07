/* svol-ui.js — US Markets › Stock volatility (owner, Dec 4 2026: "S&P 500 Individual Stocks – Dynamic Volatility Cone Engine").
   Data: svol.json (scripts/svol.py — screener rows, sector and index cones, backtest) and svol_cones.json (each stock's cone,
   loaded when a stock is opened). Sections: index read-out (S&P 500 cap- and equal-weight realised vol against VIX / VIXEQ),
   sector heatmap (median member percentile per horizon), top-20 highest / lowest, the screener with filters, the stock detail
   (cone, estimators, implied term structure, earnings), the sector cone (equal vs cap weight) and the backtest.
   Missing implied vol, IV percentile or earnings data is shown as unavailable — never filled in. */
(function (root) {
  "use strict";
  var doc = root.document, D = null, CN = null, LOAD = null, LOADC = null;
  var ST = { lb: "5y", sort: "rk", dir: -1, q: "", sec: "", reg: "", earn: false, ivon: false, all: false, sel: null, sc: null, scw: "cw" };
  try { var sv = JSON.parse(localStorage.getItem("desk.svol") || "{}"); ["lb", "sort", "dir", "sec", "scw"].forEach(function (k) { if (sv[k] != null) ST[k] = sv[k]; }); } catch (e) {}
  function save() { try { localStorage.setItem("desk.svol", JSON.stringify({ lb: ST.lb, sort: ST.sort, dir: ST.dir, sec: ST.sec, scw: ST.scw })); } catch (e) {} }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function f(v, d) { return v == null || v !== v ? "—" : (+v).toLocaleString("en-US", { minimumFractionDigits: d == null ? 1 : d, maximumFractionDigits: d == null ? 1 : d }); }
  function na(t) { return '<span class="sv-na">' + (t || "n/a") + "</span>"; }
  function load() { if (D) return Promise.resolve(D); if (LOAD) return LOAD;
    LOAD = fetch("svol.json?t=" + Math.floor(Date.now() / 6e5), { cache: "no-store" }).then(function (r) { return r.json(); }).then(function (j) { D = j; return j; }).catch(function () { LOAD = null; return null; }); return LOAD; }
  function loadC() { if (CN) return Promise.resolve(CN); if (LOADC) return LOADC;
    LOADC = fetch("svol_cones.json?t=" + Math.floor(Date.now() / 6e5), { cache: "no-store" }).then(function (r) { return r.json(); }).then(function (j) { CN = j; return j; }).catch(function () { LOADC = null; return null; }); return LOADC; }
  function rk(x, h) { var r = x.rk && x.rk[ST.lb]; return r ? r[h || "1M"] : null; }
  function heat(p) { if (p == null) return ""; var t = Math.max(0, Math.min(100, p)) / 100; /* blue (low) → neutral → amber/red (high) */
    var c = t < 0.5 ? [59, 130, 246, (0.5 - t) * 0.9] : [234, t > 0.85 ? 88 : 140, 12, (t - 0.5) * 0.9]; return "background:rgba(" + c.join(",") + ")"; }
  var COLS = [["s", "Ticker"], ["co", "Company"], ["sec", "Sector"], ["rv21", "21D RV"], ["rv63", "63D RV"], ["rv252", "252D RV"], ["rk", "RV pct"], ["iv30", "30D IV"], ["ivpct", "IV pct"], ["spread", "IV − RV"], ["edays", "Earnings"], ["regime", "Regime"]];
  function val(x, k) { return k === "rv21" ? x.rv["21"] : k === "rv63" ? x.rv["63"] : k === "rv252" ? x.rv["252"] : k === "rk" ? rk(x) : k === "iv30" ? (x.iv || {})["30"] : x[k]; }
  function rows() {
    var q = ST.q.trim().toUpperCase();
    var R = D.rows.filter(function (x) { return (!q || x.s.indexOf(q) === 0 || x.co.toUpperCase().indexOf(q) >= 0) && (!ST.sec || x.sec === ST.sec) && (!ST.reg || x.regime === ST.reg) &&
      (!ST.earn || (x.edays != null && x.edays >= 0 && x.edays <= 30)) && (!ST.ivon || (x.iv && x.iv["30"] != null)); });
    R.sort(function (a, b) { var va = val(a, ST.sort), vb = val(b, ST.sort); if (va == null && vb == null) return 0; if (va == null) return 1; if (vb == null) return -1; return (va < vb ? -1 : va > vb ? 1 : 0) * ST.dir; });
    return R;
  }
  function idxBlock() {
    var I = D.index || {}, cw = I.cw && I.cw.rv, eq = I.eq && I.eq.rv, spx = I.spx && I.spx.rv;
    var t = function (l, v, s) { return '<div class="sv-k"><span>' + l + "</span><b>" + v + "</b>" + (s ? "<small>" + s + "</small>" : "") + "</div>"; };
    return '<div class="sv-kpis">' + t("S&amp;P 500 realised 21D <i>cap-weighted, from members</i>", cw ? f(cw["21"]) + "%" : na(), spx ? "index (^GSPC) 20D " + f(spx["20"]) + "%" : "") +
      t("VIX", I.vix ? f(I.vix.val, 2) : na("not on Yahoo"), I.vix ? I.vix.date + (cw && cw["21"] ? " · VIX − RV21 " + (I.vix.val - cw["21"] >= 0 ? "+" : "−") + f(Math.abs(I.vix.val - cw["21"])) : "") : "") +
      t("Equal-weight realised 21D", eq ? f(eq["21"]) + "%" : na(), "all " + (D.universe || {}).used + " members, equal weights") +
      t("VIXEQ <i>Cboe S&amp;P 500 constituent vol</i>", I.vixeq ? f(I.vixeq.val, 2) : na("not on Yahoo"), I.vixeq ? I.vixeq.date : "Yahoo has no VIXEQ series — not substituted") +
      t("Median stock 21D RV", I.med && I.med.rv21 != null ? f(I.med.rv21) + "%" : na(), "63D " + f(I.med && I.med.rv63) + "% · 252D " + f(I.med && I.med.rv252) + "%") +
      t("Median stock 30D IV", I.med && I.med.iv30 != null ? f(I.med.iv30) + "%" : na("pending"), I.med && I.med.spread != null ? "median IV − RV " + (I.med.spread >= 0 ? "+" : "−") + f(Math.abs(I.med.spread)) + " pts" : "") + "</div>";
  }
  function heatBlock() {
    var H = D.horizons || [], S = D.sectors || {};
    var hd = "<tr><th>Sector</th><th>n</th>" + H.map(function (h) { return "<th>" + h + "</th>"; }).join("") + "<th>Med 21D RV</th><th>Med 30D IV</th><th>Med IV − RV</th></tr>";
    var body = Object.keys(S).sort().map(function (k) { var s = S[k]; return '<tr data-svsec="' + esc(k) + '"' + (ST.sec === k ? ' class="on"' : "") + '><td><a href="#">' + esc(k) + "</a></td><td>" + s.n + "</td>" +
      H.map(function (h) { var p = s.heat && s.heat[h]; return '<td class="hm" style="' + heat(p) + '">' + (p == null ? "—" : Math.round(p)) + "</td>"; }).join("") +
      "<td>" + f(s.med.rv21) + "</td><td>" + (s.med.iv30 == null ? na() : f(s.med.iv30)) + "</td><td>" + (s.med.spread == null ? na() : (s.med.spread >= 0 ? "+" : "−") + f(Math.abs(s.med.spread))) + "</td></tr>"; }).join("");
    var I = D.index || {};
    body += '<tr class="sv-all"><td>S&amp;P 500 (all)</td><td>' + ((D.universe || {}).used || "") + "</td>" + H.map(function (h) { var p = I.heat && I.heat[h]; return '<td class="hm" style="' + heat(p) + '">' + (p == null ? "—" : Math.round(p)) + "</td>"; }).join("") +
      "<td>" + f(I.med && I.med.rv21) + "</td><td>" + (I.med && I.med.iv30 != null ? f(I.med.iv30) : na()) + "</td><td>" + (I.med && I.med.spread != null ? (I.med.spread >= 0 ? "+" : "−") + f(Math.abs(I.med.spread)) : na()) + "</td></tr>";
    return '<div class="tile wide"><h2>Sector heatmap <span class="h2note">— median member realised-vol percentile (5Y cone) at each horizon · blue = calm vs own history, amber/red = stretched · click a sector to filter</span></h2><div class="tbl-scroll"><table class="sv-hm">' + hd + body + "</table></div></div>";
  }
  function topBlock() {
    var R = D.rows.filter(function (x) { return rk(x) != null; }).sort(function (a, b) { return rk(b) - rk(a); });
    var li = function (x) { return '<li data-svs="' + x.s + '"><b>' + x.s + "</b><span>" + esc(x.co) + "</span><em>" + f(x.rv["21"]) + "%</em><i>" + Math.round(rk(x)) + "</i></li>"; };
    return '<div class="sv-top"><div class="tile"><h2>Top 20 — highest 21D RV percentile <span class="h2note">— ' + ST.lb.toUpperCase() + " cone</span></h2><ol>" + R.slice(0, 20).map(li).join("") + "</ol></div>" +
      '<div class="tile"><h2>Top 20 — lowest 21D RV percentile <span class="h2note">— ' + ST.lb.toUpperCase() + " cone</span></h2><ol>" + R.slice(-20).reverse().map(li).join("") + "</ol></div></div>";
  }
  function screener() {
    var R = rows(), N = ST.all ? R.length : Math.min(50, R.length), secs = Object.keys(D.sectors || {}).sort();
    var flt = '<div class="sv-f"><input type="search" placeholder="Ticker or company" value="' + esc(ST.q) + '" data-svq aria-label="Search">' +
      '<select data-svf="sec" aria-label="Sector"><option value="">All sectors</option>' + secs.map(function (s) { return "<option" + (ST.sec === s ? " selected" : "") + ">" + esc(s) + "</option>"; }).join("") + "</select>" +
      '<select data-svf="reg" aria-label="Regime"><option value="">All regimes</option>' + ["Compressed", "Low", "Normal", "Elevated", "Extreme"].map(function (s) { return "<option" + (ST.reg === s ? " selected" : "") + ">" + s + "</option>"; }).join("") + "</select>" +
      '<label><input type="checkbox" data-svf="earn"' + (ST.earn ? " checked" : "") + "> Earnings ≤ 30 days</label>" +
      '<label><input type="checkbox" data-svf="ivon"' + (ST.ivon ? " checked" : "") + "> Implied vol available</label>" +
      '<span class="rg-sw" role="group" aria-label="Cone window">' + ["2y", "5y", "10y"].map(function (l) { return '<button type="button" data-svlb="' + l + '" aria-pressed="' + (l === ST.lb) + '">' + l.toUpperCase() + "</button>"; }).join("") + "</span>" +
      '<span class="sv-cnt">' + R.length + " of " + D.rows.length + "</span></div>";
    var hd = "<tr>" + COLS.map(function (c) { return '<th data-svsort="' + c[0] + '"' + (ST.sort === c[0] ? ' class="s' + (ST.dir > 0 ? "a" : "d") + '"' : "") + ">" + c[1] + "</th>"; }).join("") + "</tr>";
    var body = R.slice(0, N).map(function (x) { var iv = (x.iv || {})["30"], p = rk(x), e = x.edays;
      return '<tr data-svs="' + x.s + '"' + (ST.sel === x.s ? ' class="on"' : "") + "><td><b>" + x.s + "</b></td><td>" + esc(x.co) + "</td><td>" + esc(x.sec) + "</td><td>" + f(x.rv["21"]) + "</td><td>" + f(x.rv["63"]) + "</td><td>" + f(x.rv["252"]) + "</td>" +
        '<td class="hm" style="' + heat(p) + '">' + (p == null ? "—" : Math.round(p)) + "</td><td>" + (iv == null ? na() : f(iv)) + "</td>" +
        "<td>" + (x.ivpct != null ? Math.round(x.ivpct) : iv == null ? na() : '<span class="sv-na" title="IV percentile needs 60 days of daily IV history">' + x.ivdays + "/60 d</span>") + "</td>" +
        '<td class="' + (x.spread > 0 ? "up" : x.spread < 0 ? "dn" : "") + '">' + (x.spread == null ? na() : (x.spread >= 0 ? "+" : "−") + f(Math.abs(x.spread))) + "</td>" +
        "<td>" + (e != null && e >= 0 && e <= 30 ? '<span class="sv-ef">' + esc(x.earn.next) + " · " + e + "d</span>" : x.earn && x.earn.next ? esc(x.earn.next) : na()) + "</td>" +
        "<td>" + (x.regime ? '<span class="sv-rg r-' + x.regime + '">' + x.regime + "</span>" : "—") + (x.tags || []).filter(function (t) { return t !== "Earnings in 30D"; }).map(function (t) { return ' <span class="sv-tag">' + esc(t) + "</span>"; }).join("") + "</td></tr>"; }).join("");
    return '<div class="tile wide"><h2>Screener <span class="h2note">— realised vol annualised %, percentile within the stock\'s own ' + ST.lb.toUpperCase() + " cone · 30D IV: at-the-money, interpolated from Yahoo option chains · click a row for the stock's cone</span></h2>" + flt +
      '<div class="tbl-scroll"><table class="sv-t">' + hd + body + "</table></div>" + (R.length > 50 ? '<button type="button" class="sv-more" data-svall>' + (ST.all ? "Show top 50" : "Show all " + R.length) + "</button>" : "") + "</div>";
  }
  function detail() {
    if (!ST.sel) return "";
    var x = D.rows.filter(function (r) { return r.s === ST.sel; })[0]; if (!x) return "";
    var c = CN && CN.c && CN.c[x.s], iv = x.iv || {};
    var cone = !CN ? '<p class="sv-na">Loading the cone…</p>' : !c ? '<p class="sv-na">No cone for ' + x.s + ".</p>" :
      (root.RANGES && RANGES.coneSVG ? RANGES.coneSVG({ name: x.co, cone: c, iv: iv["30"] != null ? { val: iv["30"], label: "30D IV", date: x.iv_asof } : null }, ST.lb) : "");
    var est = [["RV 5D", x.rv["5"]], ["RV 10D", x.rv["10"]], ["RV 21D", x.rv["21"]], ["RV 42D", x.rv["42"]], ["RV 63D", x.rv["63"]], ["RV 126D", x.rv["126"]], ["RV 252D", x.rv["252"]], ["EWMA λ0.94", x.ewma], ["Yang–Zhang 21D", x.yz21], ["GARCH(1,1) next 21D", x.garch21], ["RV 63D ex-earnings", x.exrv63]];
    var e = x.earn || {}, ev = x.evt || {};
    var term = [7, 30, 60, 90, 180].map(function (t) { var v = iv[String(t)]; return "<td>" + (v == null ? na() : f(v)) + "</td>"; }).join("");
    return '<div class="tile wide sv-det" id="sv-det"><h2>' + x.s + " — " + esc(x.co) + ' <span class="h2note">— ' + esc(x.sec) + " · " + f(x.last, 2) + " · close " + esc(x.asof) + (x.mcap ? " · mkt cap $" + f(x.mcap, 0) + "B" : "") + '</span><button type="button" class="sv-x" data-svclose aria-label="Close">×</button></h2>' +
      '<div class="rg-grid"><div><div class="rg-h4">Volatility cone — ' + ST.lb.toUpperCase() + ' <span>shaded 5th–95th / 25th–75th · line median · dashed min / max · amber today · ◆ 30D implied</span></div>' + cone + "</div>" +
      '<div><div class="rg-h4">Estimators (annualised %)</div><table class="sv-mini">' + est.map(function (r) { return "<tr><th>" + r[0] + "</th><td>" + (r[1] == null ? na(r[0] === "RV 63D ex-earnings" ? "no report in window" : "n/a") : f(r[1])) + "</td></tr>"; }).join("") + "</table>" +
      '<div class="rg-h4">Tail (EVT, 5Y daily)</div><table class="sv-mini"><tr><th>1-day loss, 99 %</th><td>' + (ev.q99 == null ? na() : f(ev.q99, 2) + "%") + "</td></tr><tr><th>1-day loss, 99.9 %</th><td>" + (ev.q999 == null ? na() : f(ev.q999, 2) + "%") + "</td></tr><tr><th>Tail index ξ</th><td>" + (ev.xi == null ? na() : f(ev.xi, 3)) + "</td></tr></table></div></div>" +
      (root.LEVELS && x.ema ? '<div class="rg-h4">Moving averages <span>EMA of the daily close</span></div>' + LEVELS.emaRow({ ema: x.ema, last: x.last }, 2) : "") +
      '<div class="rg-h4">Implied vol term structure <span>' + (x.iv_asof ? "Yahoo option chains · " + esc(x.iv_asof) : "") + '</span></div><table class="sv-mini sv-term"><tr><th></th><th>7D</th><th>30D</th><th>60D</th><th>90D</th><th>180D</th></tr><tr><th>ATM IV</th>' + term + "</tr></table>" +
      (x.iv ? "" : '<p class="sv-na">No two-sided at-the-money option quotes were available from Yahoo for ' + x.s + " — implied vol is not shown rather than estimated.</p>") +
      '<div class="rg-h4">Earnings</div><p class="sv-p">' + (e.next ? "Next report <b>" + esc(e.next) + "</b>" + (e.time ? " (" + esc(e.time) + ")" : "") + (x.edays != null ? " — in " + x.edays + " days" : "") + (x.edays != null && x.edays <= 30 && x.edays >= 0 ? " · inside the 30D implied window, so 30D IV includes the event" : "") : "Next report date " + na("not available")) +
      (e.moves && e.moves.length ? " · last " + e.moves.length + " reaction-day moves: " + e.moves.map(function (m) { return f(m) + "%"; }).join(", ") + " (average " + f(e.avg_move) + "%)" : "") + "</p></div>";
  }
  function sectorCone() {
    var k = ST.sec || null, S = k ? D.sectors[k] : D.index; if (!S || !S[ST.scw]) return "";
    var b = S[ST.scw];
    return '<div class="tile wide"><h2>' + (k ? esc(k) : "S&amp;P 500") + ' cone <span class="h2note">— ' + (ST.scw === "cw" ? "cap-weighted (current shares × prior close)" : "equal-weighted") + " daily returns of the members · " + ST.lb.toUpperCase() + ' window</span><span class="rg-sw" style="margin-left:auto">' +
      [["cw", "Cap-weighted"], ["eq", "Equal-weighted"]].map(function (w) { return '<button type="button" data-svscw="' + w[0] + '" aria-pressed="' + (ST.scw === w[0]) + '">' + w[1] + "</button>"; }).join("") + "</span></h2>" +
      (root.RANGES && RANGES.coneSVG ? RANGES.coneSVG({ name: k || "S&P 500", cone: b.cone, iv: !k && D.index.vix && ST.scw === "cw" ? { val: D.index.vix.val, label: "VIX", date: D.index.vix.date } : null }, ST.lb) : "") +
      '<p class="rg-note">Today: ' + ["5", "21", "63", "252"].map(function (h) { return h + "D " + f(b.rv[h]) + "%"; }).join(" · ") + (S.cw && S.eq ? " · cap- vs equal-weight 21D: " + f(S.cw.rv["21"]) + "% vs " + f(S.eq.rv["21"]) + "%" : "") + "</p></div>";
  }
  function btBlock() {
    var B = D.backtest; if (!B) return "";
    return '<div class="tile wide"><h2>Backtest <span class="h2note">— ' + esc(B.from) + " to " + esc(B.to) + ", every 21 sessions, " + B.obs.toLocaleString() + " stock-months · current members only (survivorship bias)</span></h2>" +
      '<div class="sv-bt"><div><div class="rg-h4">Next-month RV by today\'s 2Y percentile</div><table class="sv-mini"><tr><th>Percentile</th><th>n</th><th>Median next / now</th><th>Share higher</th></tr>' +
      B.quint.map(function (q) { return "<tr><th>" + q.bucket + "</th><td>" + q.n.toLocaleString() + "</td><td>" + f(q.med_ratio, 2) + "×</td><td>" + f(q.up_share) + "%</td></tr>"; }).join("") + "</table></div>" +
      '<div><div class="rg-h4">Forecasting next-month RV</div><table class="sv-mini"><tr><th>Forecast</th><th>RMSE (log)</th><th>Bias</th></tr>' +
      B.fc.map(function (q) { return "<tr><th>" + esc(q.name) + "</th><td>" + f(q.rmse_log, 3) + "</td><td>" + (q.bias >= 0 ? "+" : "−") + f(Math.abs(q.bias)) + "%</td></tr>"; }).join("") + "</table>" +
      '<p class="rg-note">EWMA ±1σ band held the next-month move ' + f(B.ewma_hit68) + "% of the time (68.3% expected). Bias: realised above (+) or below (−) the forecast, median.</p></div></div></div>";
  }
  function html() {
    if (!D) return '<div class="tile wide"><h2>S&amp;P 500 stock volatility</h2><p class="note">Loading…</p></div>';
    if (D.pending || !D.rows || !D.rows.length) return '<div class="tile wide"><h2>S&amp;P 500 stock volatility</h2><p class="note">The first run of the stock volatility engine is in progress — the screener fills in when it lands.</p></div>';
    var U = D.universe || {}, C = D.coverage || {};
    var hd = '<div class="tile wide sv-hd"><h2>S&amp;P 500 stock volatility cones <span class="h2note">— ' + U.used + " of " + U.listed + " members · close " + esc(D.asof) + " · computed " + esc(new Date(D.updated_at).toLocaleString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })) + " ET</span></h2>" +
      '<p class="sv-p">Implied vol for ' + C.iv + " of " + U.used + " stocks (two-sided at-the-money quotes only) · earnings dates for " + C.earn + " · IV percentile needs 60 days of our own daily IV history (" + (C.ivhist_max || 0) + " so far)." + " " + esc(U.note || "") + "</p>" + idxBlock() + "</div>";
    return hd + heatBlock() + topBlock() + detail() + screener() + sectorCone() + btBlock() +
      '<div class="stamp">svol.json · ' + esc(D.source || "") + " · educational, not a trading signal</div>";
  }
  var MOUNTS = [];
  function paint() { MOUNTS = MOUNTS.filter(function (m) { return doc.body.contains(m); }); MOUNTS.forEach(function (m) { var h = html(); if (m._h !== h) { var a = doc.activeElement, q = a && a.hasAttribute && a.hasAttribute("data-svq"), pos = q ? a.selectionStart : 0; m.innerHTML = h; m._h = h; if (q) { var n = m.querySelector("[data-svq]"); n.focus(); n.setSelectionRange(pos, pos); } } }); }
  function open(s) { ST.sel = s; paint(); loadC().then(function () { paint(); var d = doc.getElementById("sv-det"); if (d) d.scrollIntoView({ behavior: "smooth", block: "start" }); }); }
  doc.addEventListener("click", function (e) {
    var t = e.target; if (!t.closest || !t.closest(".svol-mount")) return;
    var b;
    if ((b = t.closest("[data-svsort]"))) { var k = b.getAttribute("data-svsort"); if (ST.sort === k) ST.dir = -ST.dir; else { ST.sort = k; ST.dir = /^(s|co|sec|regime|edays)$/.test(k) ? 1 : -1; } save(); paint(); }
    else if ((b = t.closest("[data-svsec]"))) { e.preventDefault(); var s = b.getAttribute("data-svsec"); ST.sec = ST.sec === s ? "" : s; save(); paint(); }
    else if ((b = t.closest("[data-svlb]"))) { ST.lb = b.getAttribute("data-svlb"); save(); paint(); }
    else if ((b = t.closest("[data-svscw]"))) { ST.scw = b.getAttribute("data-svscw"); save(); paint(); }
    else if (t.closest("[data-svall]")) { ST.all = !ST.all; paint(); }
    else if (t.closest("[data-svclose]")) { ST.sel = null; paint(); }
    else if ((b = t.closest("[data-svs]"))) open(b.getAttribute("data-svs"));
  });
  doc.addEventListener("input", function (e) { var t = e.target; if (!t.closest || !t.closest(".svol-mount")) return;
    if (t.hasAttribute("data-svq")) { ST.q = t.value; paint(); }
    else if (t.hasAttribute("data-svf")) { var k = t.getAttribute("data-svf"); ST[k] = t.type === "checkbox" ? t.checked : t.value; save(); paint(); } });
  var css = doc.createElement("style");
  css.textContent = ".sv-p{font-size:12.5px;color:var(--muted);margin:6px 0}.sv-na{color:var(--faint)}.sv-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px;margin-top:10px}" +
    ".sv-k{border:1px solid var(--line);border-radius:8px;padding:8px 10px}.sv-k span{display:block;font-size:11.5px;color:var(--muted);font-weight:600}.sv-k span i{font-style:normal;font-weight:400;color:var(--faint)}.sv-k b{display:block;font:700 18px 'IBM Plex Mono',monospace;color:var(--ink);margin-top:2px}.sv-k small{display:block;font-size:11px;color:var(--faint)}" +
    ".sv-hm,.sv-t{width:100%;border-collapse:collapse;font-size:12.5px}.sv-hm th,.sv-hm td,.sv-t th,.sv-t td{padding:6px 8px;border-bottom:1px solid var(--line);text-align:right;white-space:nowrap}.sv-hm th:first-child,.sv-hm td:first-child,.sv-t td:nth-child(-n+3),.sv-t th:nth-child(-n+3),.sv-t td:last-child,.sv-t th:last-child{text-align:left}" +
    ".sv-hm th,.sv-t th{color:var(--faint);font-weight:700;position:sticky;top:0;background:var(--panel)}.sv-t th{cursor:pointer}.sv-t th.sa:after{content:' ▲'}.sv-t th.sd:after{content:' ▼'}.sv-hm td.hm,.sv-t td.hm{font-family:'IBM Plex Mono',monospace;color:var(--ink);text-align:center}" +
    ".sv-hm a{color:var(--ink);text-decoration:none;font-weight:600}.sv-hm tr.on td{box-shadow:inset 0 -2px 0 var(--amber)}.sv-hm tr.sv-all td{font-weight:700;border-top:2px solid var(--line2)}.sv-t tbody tr,.sv-t tr[data-svs]{cursor:pointer}.sv-t tr[data-svs]:hover td{background:var(--panel2)}.sv-t tr.on td{background:rgba(232,163,61,.1)}" +
    ".sv-t td{font-variant-numeric:tabular-nums}.sv-t .up{color:var(--green)}.sv-t .dn{color:var(--red)}.sv-t td:nth-child(2){max-width:220px;overflow:hidden;text-overflow:ellipsis}.sv-t td:last-child{white-space:normal;min-width:150px}" +
    ".sv-ef{color:#b45309;font-weight:600}.sv-rg{font-size:11px;font-weight:700;padding:1px 7px;border-radius:999px;border:1px solid currentColor}.sv-rg.r-Compressed,.sv-rg.r-Low{color:#2563eb}.sv-rg.r-Normal{color:#15803d}.sv-rg.r-Elevated{color:#b45309}.sv-rg.r-Extreme{color:#dc2626}.sv-tag{font-size:11px;color:var(--muted);border:1px solid var(--line2);border-radius:4px;padding:0 5px}" +
    ".sv-f{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:8px 0}.sv-f input[type=search],.sv-f select{border:1px solid var(--line2);border-radius:6px;padding:5px 8px;font:13px 'IBM Plex Sans',sans-serif;background:var(--panel);color:var(--ink)}.sv-f label{font-size:12.5px;color:var(--muted);display:flex;gap:4px;align-items:center}.sv-cnt{margin-left:auto;font-size:12px;color:var(--faint)}" +
    ".sv-more{margin-top:8px;border:1px solid var(--line2);background:none;border-radius:6px;padding:6px 12px;font:600 12.5px 'IBM Plex Sans',sans-serif;color:var(--ink);cursor:pointer}" +
    ".sv-top{display:grid;grid-template-columns:1fr 1fr;gap:16px}@media (max-width:900px){.sv-top{grid-template-columns:1fr}}.sv-top ol{margin:6px 0 0;padding:0;list-style:none;counter-reset:n}.sv-top li{display:grid;grid-template-columns:22px 58px 1fr 58px 34px;gap:6px;align-items:center;padding:4px 0;border-bottom:1px solid var(--line);font-size:12.5px;cursor:pointer;counter-increment:n}" +
    ".sv-top li:before{content:counter(n);color:var(--faint);font-size:11px}.sv-top li span{color:var(--muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.sv-top li em,.sv-top li i{font-style:normal;text-align:right;font-family:'IBM Plex Mono',monospace}.sv-top li i{color:var(--amber);font-weight:700}" +
    ".sv-det h2{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap}.sv-x{margin-left:auto;border:0;background:none;font-size:22px;color:var(--muted);cursor:pointer}.sv-mini{border-collapse:collapse;font-size:12.5px;width:100%}.sv-mini th,.sv-mini td{padding:4px 8px;border-bottom:1px solid var(--line);text-align:right}.sv-mini th:first-child{text-align:left;color:var(--muted);font-weight:600}.sv-mini td{font-family:'IBM Plex Mono',monospace}" +
    ".sv-term{max-width:560px}.sv-bt{display:grid;grid-template-columns:1fr 1fr;gap:16px}@media (max-width:900px){.sv-bt{grid-template-columns:1fr}}.svol-mount .tile{margin-bottom:14px}.svol-mount .tile h2 .rg-sw{font-size:12px}";
  doc.head.appendChild(css);
  root.SVOL = {
    html: function () { load().then(function () { paint(); if (ST.sel) loadC().then(paint); }); return '<div class="svol-mount">' + html() + "</div>"; },
    scan: function (scope) { [].forEach.call((scope || doc).querySelectorAll(".svol-mount"), function (el) { if (MOUNTS.indexOf(el) < 0) MOUNTS.push(el); }); load().then(paint); },
    data: function () { return D; }
  };
})(window);

/* range-ui.js — Ranges & volatility cone card (owner, Dec 4 2026, "recommended historical range model").
   Data: ranges.json (scripts/ranges.py, daily after the US close). One card per asset group, mounted with
   RANGES.mount(el, group): US indices, Indian indices, precious metals, grains, oilseeds.
   Shows for the chosen instrument: (1) a labelled volatility cone — 5–95 and 25–75 percentile bands, median, min/max and
   today's realised vol at each horizon with its percentile, implied vol where a published index exists; (2) next session /
   week / month ranges at 68 % / 95 % / 99.92 % with walk-forward coverage and breaches; (3) the realised-vol windows and
   estimators side by side; (4) grains & oilseeds: this time of year in prior years. Every number on the chart is printed as
   text in the SVG (viewBox units), so labels stay attached to their marks at any zoom. Nothing is estimated in the browser. */
(function (root) {
  "use strict";
  var doc = root.document, D = null, LOAD = null, ST = { lb: "5y", sel: {} };
  try { var s = JSON.parse(localStorage.getItem("desk.rng") || "{}"); if (s.lb) ST.lb = s.lb; if (s.sel) ST.sel = s.sel; } catch (e) {}
  function save() { try { localStorage.setItem("desk.rng", JSON.stringify(ST)); } catch (e) {} }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function f(v, d) { return v == null || v !== v ? "—" : (+v).toLocaleString("en-US", { minimumFractionDigits: d == null ? 2 : d, maximumFractionDigits: d == null ? 2 : d }); }
  function pd(last) { return last >= 1000 ? 1 : last >= 100 ? 2 : last >= 10 ? 3 : 4; }
  function load() { if (D) return Promise.resolve(D); if (LOAD) return LOAD;
    LOAD = fetch("ranges.json?t=" + Math.floor(Date.now() / 6e5), { cache: "no-store" }).then(function (r) { return r.json(); }).then(function (j) { D = j; return j; }).catch(function () { LOAD = null; return null; });
    return LOAD; }
  var BAND = { "68": "68.27 %", "95": "95 %", "9992": "99.92 %" }, HZN = { d: "Next session", w: "Next week (5)", m: "Next month (21)" };

  function coneSVG(e, LBX) {
    var LBK = LBX || ST.lb, C = e.cone && e.cone[LBK]; if (!C || C.insufficient) return '<p class="rg-na">Not enough history for a ' + LBK.toUpperCase() + " calibration window (" + (C && C.have || 0) + " sessions).</p>";
    var H = ((D && D.horizons) || ["1W", "2W", "1M", "2M", "1Q", "6M", "1Y"]).filter(function (h) { return C.pct[h]; }); if (!H.length) return '<p class="rg-na">No cone for this window.</p>';
    var W = 920, L = 64, R = 150, T = 30, B = 300, n = H.length, X = function (i) { return L + (n > 1 ? i * (W - L - R) / (n - 1) : 0); };
    var all = [], top = []; H.forEach(function (h) { all = all.concat(C.pct[h]); top = top.concat(C.pct[h].slice(0, 6)); if (C.cur[h] != null) { all.push(C.cur[h]); top.push(C.cur[h]); } }); if (e.iv) { all.push(e.iv.val); top.push(e.iv.val); }
    /* scale to the 95th percentile and today's readings; a historical max beyond that is drawn on the top edge (its value stays in the legend) */
    var lo = Math.max(0, Math.floor(Math.min.apply(null, all) / 5) * 5 - 2), hi = Math.ceil(Math.max.apply(null, top) * 1.15 / 5) * 5, clip = Math.max.apply(null, all) > hi;
    var Y = function (v) { return T + (hi - Math.min(v, hi)) / (hi - lo) * (B - T); };
    var line = function (k, cls) { return '<polyline class="' + cls + '" points="' + H.map(function (h, i) { return X(i).toFixed(1) + "," + Y(C.pct[h][k]).toFixed(1); }).join(" ") + '"/>'; };
    var area = function (a, b, cls) { return '<polygon class="' + cls + '" points="' + H.map(function (h, i) { return X(i).toFixed(1) + "," + Y(C.pct[h][b]).toFixed(1); }).concat(H.slice().reverse().map(function (h, j) { return X(n - 1 - j).toFixed(1) + "," + Y(C.pct[h][a]).toFixed(1); })).join(" ") + '"/>'; };
    var g = "", st = (hi - lo) > 60 ? 20 : (hi - lo) > 30 ? 10 : 5;
    for (var y = Math.ceil(lo / st) * st; y <= hi; y += st) g += '<line class="rg-gl" x1="' + L + '" x2="' + (W - R) + '" y1="' + Y(y).toFixed(1) + '" y2="' + Y(y).toFixed(1) + '"/><text class="rg-ax" x="' + (L - 8) + '" y="' + (Y(y) + 4).toFixed(1) + '" text-anchor="end">' + y + "%</text>";
    var xl = H.map(function (h, i) { return '<text class="rg-tk" x="' + X(i).toFixed(1) + '" y="' + (B + 20) + '" text-anchor="middle">' + h + '</text><text class="rg-rk" x="' + X(i).toFixed(1) + '" y="' + (B + 37) + '" text-anchor="middle">' + (C.rank[h] != null ? "pct " + Math.round(C.rank[h]) : "") + "</text>"; }).join("");
    /* right-edge legend: the seven percentile lines get evenly spaced slots with a leader line to where each line ends,
       so no two labels overlap however narrow the band is at 1Y */
    var lastH = H[n - 1], PK = [[6, "Max"], [5, "95th"], [4, "75th"], [3, "Median"], [2, "25th"], [1, "5th"], [0, "Min"]];
    var ys = PK.map(function (p) { return Y(C.pct[lastH][p[0]]); }), top = Math.max(T, Math.min(ys[0], B - 6 * 22)), slot = Math.max(16, Math.min(22, (Math.max(ys[6], top + 6 * 16) - top) / 6));
    if (top + 6 * slot > B + 8) top = B + 8 - 6 * slot;
    var rl = PK.map(function (p, i) { var ty = top + i * slot, x0 = X(n - 1);
      return '<path class="rg-ld" d="M' + (x0 + 4) + "," + ys[i].toFixed(1) + " L" + (W - R + 6) + "," + ty.toFixed(1) + '"/><text class="rg-rl k' + p[0] + '" x="' + (W - R + 10) + '" y="' + (ty + 4).toFixed(1) + '">' + p[1] + " " + f(C.pct[lastH][p[0]], 1) + "%</text>"; }).join("");
    var cp = H.filter(function (h) { return C.cur[h] != null; });
    var cur = '<polyline class="rg-cur" points="' + cp.map(function (h) { return X(H.indexOf(h)).toFixed(1) + "," + Y(C.cur[h]).toFixed(1); }).join(" ") + '"/>' +
      cp.map(function (h) { var i = H.indexOf(h), yv = Y(C.cur[h]), up = yv > T + 22, endX = i === n - 1;
        return '<circle class="rg-cd" cx="' + X(i).toFixed(1) + '" cy="' + yv.toFixed(1) + '" r="5"><title>' + h + " realised vol " + f(C.cur[h], 1) + "% · percentile " + f(C.rank[h], 0) + " of " + C.n[h] + " readings</title></circle>" +
          '<text class="rg-cv" x="' + (X(i) - (endX ? 9 : 0)).toFixed(1) + '" y="' + (yv + (up ? -11 : 20)).toFixed(1) + '" text-anchor="' + (endX ? "end" : "middle") + '">' + f(C.cur[h], 1) + "</text>"; }).join("");
    var iv = "";
    if (e.iv && e.iv.val != null && H.indexOf("1M") >= 0) { var ix = X(H.indexOf("1M")), iy = Y(e.iv.val);
      iv = '<path class="rg-iv" d="M' + ix + "," + (iy - 7) + " L" + (ix + 7) + "," + iy + " L" + ix + "," + (iy + 7) + " L" + (ix - 7) + "," + iy + ' Z"><title>' + esc(e.iv.label) + " " + f(e.iv.val, 2) + " (" + esc(e.iv.date) + ")</title></path>" +
        '<text class="rg-ivl" x="' + (ix - 11) + '" y="' + (iy + 18) + '" text-anchor="end">' + esc(e.iv.label.split(" ")[0]) + " " + f(e.iv.val, 1) + " (implied)</text>"; }
    return '<svg class="rg-svg rl-off" viewBox="0 0 ' + W + " " + (B + 58) + '" role="img" aria-label="' + esc(e.name) + " volatility cone, " + LBK + ' calibration">' + g +
      area(0, 6, "rg-a0") + area(1, 5, "rg-a1") + area(2, 4, "rg-a2") + line(3, "rg-med") + line(0, "rg-mm") + line(6, "rg-mm") + cur + iv + xl + rl +
      (clip ? '<text class="rg-at" x="' + (L + 6) + '" y="' + (T - 10) + '">▲ historical maximum runs above this scale — its values are in the legend</text>' : "") +
      '<text class="rg-at" x="14" y="' + ((T + B) / 2) + '" transform="rotate(-90 14 ' + ((T + B) / 2) + ')" text-anchor="middle">Annualised realised volatility (%)</text>' +
      '<text class="rg-at" x="' + ((L + W - R) / 2) + '" y="' + (B + 54) + '" text-anchor="middle">Horizon (trading sessions: 1W 5 · 2W 10 · 1M 21 · 2M 42 · 1Q 63 · 6M 126 · 1Y 252)</text></svg>';
  }
  function rangeTable(e) {
    var R = e.ranges || {}, C = e.calib || {}, dp = pd(e.last || 1);
    var cols = ["d", "w", "m"].filter(function (k) { return R[k]; });
    if (!cols.length) return "";
    var head = "<tr><th></th>" + cols.map(function (k) { return "<th>" + HZN[k] + "</th>"; }).join("") + "</tr>";
    var row = function (lab, fn, cls) { return '<tr class="' + (cls || "") + '"><th scope="row">' + lab + "</th>" + cols.map(function (k) { return "<td>" + fn(R[k], C[k], k) + "</td>"; }).join("") + "</tr>"; };
    var rows = row("1σ move", function (r) { return "±" + f(r.sigma_pct, 2) + "%"; }) +
      ["68", "95", "9992"].map(function (b) { return row('<span class="rg-bd b' + b + '"></span>' + BAND[b] + " range", function (r, c) { var x = r.bands[b];
        return '<b>' + f(x[0], dp) + " – " + f(x[1], dp) + "</b>" + (c ? '<small class="' + (b === "9992" ? "" : Math.abs(c.cov[b] - (+BAND[b].replace(/[^\d.]/g, ""))) > 5 ? "off" : "ok") + '">' + (b === "9992" ? "held " + f(c.cov[b], 1) + "% of " + c.n + "<br>≈" + f(c.exp_tail_9992, 1) + " breaches expected — too few to validate" : "held " + f(c.cov[b], 1) + "% of " + c.n + " · ↑" + c.up[b] + " ↓" + c.dn[b]) + "</small>" : ""); }); }).join("") +
      row("Expected high–low", function (r) { return (r.hl_emp_pct != null ? "<b>" + f(r.hl_emp_pct, 2) + "%</b> <small>avg of last 60</small>" : "—") + '<small>Brownian ' + f(r.hl_theo_pct, 2) + "%</small>"; });
    return '<table class="rg-t"><thead>' + head + "</thead><tbody>" + rows + "</tbody></table>" +
      '<p class="rg-note">Close-to-close bands around the last close (' + f(e.last, dp) + " " + esc(e.unit) + ", " + esc(e.asof) + "), σ = mean of the " + e.primary.join(" / ") + "-day realised vol (" + f(e.sigma, 1) + "% annualised). " +
      "“Held” = walk-forward share of closes inside the band since " + esc(C.from || "—") + ", σ from data before each forecast, weekly and monthly windows not overlapping. The bands cover where the period <i>closes</i>; touching a level intraday is a different, larger probability.</p>";
  }
  function rvBlock(e) {
    var items = [["10D", e.rv["10"]], ["20D", e.rv["20"]], ["60D", e.rv["60"]], ["120D", e.rv["120"]], ["252D", e.rv["252"]], ["EWMA λ0.94", e.ewma], ["Parkinson 20", e.park20], ["Yang–Zhang 20", e.yz20], ["Yang–Zhang 60", e.yz60]].filter(function (x) { return x[1] != null; });
    if (e.iv) items.push([e.iv.label.split(" (")[0] + " (implied)", e.iv.val]);
    var mx = Math.max.apply(null, items.map(function (x) { return x[1]; }).concat([1]));
    return '<div class="rg-rv">' + items.map(function (x) { var imp = /implied/.test(x[0]), prim = e.primary.map(function (p) { return p + "D"; }).indexOf(x[0]) >= 0;
      return '<div class="rg-rvr' + (imp ? " iv" : "") + (prim ? " pr" : "") + '"><span>' + esc(x[0]) + (prim ? " <i>primary</i>" : "") + '</span><span class="rg-rvb"><i style="width:' + (x[1] / mx * 100).toFixed(1) + '%"></i></span><b>' + f(x[1], 1) + "%</b></div>"; }).join("") + "</div>" +
      (e.iv ? '<p class="rg-note">' + esc(e.iv.label) + " " + f(e.iv.val, 2) + " on " + esc(e.iv.date) + " vs 1-month realised: " + (e.iv.minus_rv21 > 0 ? "+" : "") + f(e.iv.minus_rv21, 1) + " pts (implied minus realised).</p>" : '<p class="rg-note">No published implied-volatility index for this market, so none is shown.</p>');
  }
  function seasonBlock(e) {
    var S = e.seasonal; if (!S) return "";
    var ys = Object.keys(S.by_year), mx = Math.max.apply(null, ys.map(function (y) { return S.by_year[y]; }).concat([S.cur || 0])) * 1.12, W = 560, Hh = 150, L = 34, bw = (W - L - 10) / (ys.length + 1);
    var Yy = function (v) { return 18 + (1 - v / mx) * (Hh - 40); };
    var bars = ys.map(function (y, i) { var v = S.by_year[y], x = L + i * bw; return '<rect class="rg-sb" x="' + (x + 2) + '" y="' + Yy(v).toFixed(1) + '" width="' + (bw - 4).toFixed(1) + '" height="' + (Hh - 22 - Yy(v)).toFixed(1) + '"/><text class="rg-sv" x="' + (x + bw / 2).toFixed(1) + '" y="' + (Yy(v) - 3).toFixed(1) + '" text-anchor="middle">' + Math.round(v) + '</text><text class="rg-sx" x="' + (x + bw / 2).toFixed(1) + '" y="' + (Hh - 8) + '" text-anchor="middle">' + y.slice(2) + "</text>"; }).join("");
    var cx = L + ys.length * bw;
    bars += '<rect class="rg-sc" x="' + (cx + 2) + '" y="' + Yy(S.cur).toFixed(1) + '" width="' + (bw - 4).toFixed(1) + '" height="' + (Hh - 22 - Yy(S.cur)).toFixed(1) + '"/><text class="rg-scv" x="' + (cx + bw / 2).toFixed(1) + '" y="' + (Yy(S.cur) - 3).toFixed(1) + '" text-anchor="middle">' + Math.round(S.cur) + '</text><text class="rg-sx" x="' + (cx + bw / 2).toFixed(1) + '" y="' + (Hh - 8) + '" text-anchor="middle">now</text>';
    return '<div class="rg-h4">This time of year — 20-day realised vol, same ±10-day window, ' + S.from + "–" + S.to + "</div>" +
      '<svg class="rg-ssv rl-off" viewBox="0 0 ' + W + " " + Hh + '" role="img" aria-label="Seasonal volatility comparison">' + bars + "</svg>" +
      '<p class="rg-note">Now ' + f(S.cur, 1) + "% vs a " + S.years + "-year median of " + f(S.median, 1) + "% (25th–75th " + f(S.p25, 1) + "–" + f(S.p75, 1) + "%) — percentile " + f(S.rank, 0) + ".</p>";
  }
  function card(group, pref) {
    var G = D && D.groups && D.groups[group];
    if (!D || D.pending || !G) return '<div class="tile wide rg-card"><h2>Ranges &amp; volatility cone</h2><p class="rg-na">' + (D && D.pending ? "The range engine is computing its first run — this card fills in when it lands (daily after the US close)." : "Range data has not loaded.") + "</p></div>";
    var keys = G.keys.filter(function (k) { return D.inst[k]; }); if (!keys.length) return '<div class="tile wide rg-card"><h2>Ranges &amp; volatility cone — ' + esc(G.name) + '</h2><p class="rg-na">No instrument in this group was computed on the last run' + (D.errors ? " (" + esc(Object.keys(D.errors).filter(function (k) { return G.keys.indexOf(k) >= 0; }).map(function (k) { return k + ": " + D.errors[k]; }).join("; ")) + ")" : "") + ".</p></div>";
    var want = pref || ST.sel[group], k = keys.indexOf(want) >= 0 ? want : keys[0], e = D.inst[k];
    var chips = '<div class="rg-chips" role="group" aria-label="Instrument">' + keys.map(function (x) { return '<button type="button" data-rgk="' + group + "|" + x + '" aria-pressed="' + (x === k) + '">' + esc(D.inst[x].name) + "</button>"; }).join("") + "</div>";
    var lbs = '<div class="rg-sw" role="group" aria-label="Calibration window">' + (D.lookbacks || []).map(function (l) { var c = e.cone && e.cone[l]; return '<button type="button" data-rglb="' + l + '" aria-pressed="' + (l === ST.lb) + '"' + (c && c.insufficient ? " disabled title=\"Not enough history\"" : "") + ">" + l.toUpperCase() + "</button>"; }).join("") + "</div>";
    var rk = e.regime ? '<span class="rg-reg r-' + e.regime.split(" ")[0] + '">' + esc(e.regime) + " · 1M vol at percentile " + f(e.regime_rank, 0) + " (5Y)</span>" : "";
    return '<div class="tile wide rg-card" data-rg-group="' + group + '"><div class="rg-hd"><h2>Ranges &amp; volatility cone <span class="h2note">— ' + esc(G.name) + "</span></h2>" + lbs + "</div>" + chips +
      '<div class="rg-sub"><b>' + esc(e.name) + "</b> " + f(e.last, pd(e.last || 1)) + " " + esc(e.unit) + " · close " + esc(e.asof) + " · " + e.sessions.toLocaleString() + " sessions since " + esc(e.first) + (e.stale ? ' · <span class="rg-stale">last run failed — showing the previous result</span>' : "") + (e.stale_close ? ' · <span class="rg-stale">⚠ price history ends ' + esc(e.stale_close.have) + ", the " + esc(e.stale_close.expected) + " close is missing — flagged on System health</span>" : "") + " " + rk + "</div>" +
      '<div class="rg-grid"><div class="rg-cone"><div class="rg-h4">Volatility cone — ' + ST.lb.toUpperCase() + ' calibration <span>shaded: 5th–95th and 25th–75th percentile · line: median · dashed: min / max · amber: today · ◆ implied</span></div>' + coneSVG(e) + "</div>" +
      '<div class="rg-side"><div class="rg-h4">Realised-vol windows &amp; estimators</div>' + rvBlock(e) + "</div></div>" +
      '<div class="rg-h4">Range forecast — where the close should land</div>' + rangeTable(e) + '<div class="sdr-m" data-sdr-k="r:' + esc(k) + '"></div>' + (root.LEVELS ? LEVELS.block(k, e, pd(e.last || 1)) : "") + seasonBlock(e) +
      '<div class="stamp">ranges.json · ' + esc(D.source || "") + " · computed " + esc(new Date(D.updated_at).toLocaleString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })) + " ET" +
      (/grains|oilseeds/.test(group) ? " · continuous front-month futures, back-adjusted at each contract roll so the switch never counts as a move" : /metals/.test(group) ? " · continuous front-month futures: a roll day can add an artificial move" : "") + " · educational, not a trading signal</div></div>";
  }
  var MOUNTS = [];
  if (root.LEVELS) LEVELS.onload(function () { paint(); });
  function paint() { MOUNTS = MOUNTS.filter(function (m) { return doc.body.contains(m.el); }); MOUNTS.forEach(function (m) { var h = card(m.g, m.k); if (m.el._h !== h) { m.el.innerHTML = h; m.el._h = h; } }); }
  doc.addEventListener("click", function (ev) {
    var b = ev.target.closest && ev.target.closest("[data-rgk],[data-rglb]"); if (!b) return;
    if (b.hasAttribute("data-rgk")) { var p = b.getAttribute("data-rgk").split("|"); ST.sel[p[0]] = p[1]; MOUNTS.forEach(function (m) { if (m.el.contains(b)) m.k = p[1]; }); } else ST.lb = b.getAttribute("data-rglb");
    save(); paint();
  });
  var css = doc.createElement("style"); css.id = "rg-css";
  css.textContent = ".rg-card .rg-hd{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap}.rg-card h2{margin:0}" +
    ".rg-sw{display:inline-flex;border:1px solid var(--line2);border-radius:8px;overflow:hidden}.rg-sw button{background:none;border:0;color:var(--muted);padding:5px 12px;font:600 12px 'IBM Plex Sans',sans-serif;cursor:pointer}.rg-sw button[aria-pressed=true]{background:var(--panel2);color:var(--ink);box-shadow:inset 0 -2px 0 var(--amber)}.rg-sw button:disabled{opacity:.35;cursor:default}" +
    ".rg-chips{display:flex;flex-wrap:wrap;gap:6px;margin:10px 0 6px}.rg-chips button{background:transparent;border:1px solid var(--line2);border-radius:999px;color:var(--muted);padding:5px 12px;font:600 12.5px 'IBM Plex Sans',sans-serif;cursor:pointer}.rg-chips button[aria-pressed=true]{color:var(--ink);border-color:var(--amber);background:rgba(232,163,61,.12)}" +
    ".rg-sub{font-size:12.5px;color:var(--muted);margin-bottom:8px}.rg-sub b{color:var(--ink)}.rg-reg{display:inline-block;margin-left:6px;padding:1px 8px;border-radius:999px;font-weight:700;font-size:11.5px;border:1px solid}.rg-reg.r-historically{color:#6ea8ff}.rg-reg.r-normal{color:#3fb97f}.rg-reg.r-elevated{color:#e8a33d}.rg-reg.r-extreme{color:#e0655f}.rg-stale{color:#e8a33d}" +
    ".rg-grid{display:grid;grid-template-columns:minmax(0,1.7fr) minmax(260px,1fr);gap:16px;align-items:start}@media (max-width:1100px){.rg-grid{grid-template-columns:1fr}}" +
    ".rg-h4{font:700 11.5px 'IBM Plex Sans',sans-serif;letter-spacing:.05em;text-transform:uppercase;color:var(--amber);margin:12px 0 6px}.rg-h4 span{text-transform:none;letter-spacing:0;font-weight:500;color:var(--faint);margin-left:6px}" +
    ".rg-svg,.rg-ssv{width:100%;height:auto;display:block}.rg-gl{stroke:var(--line)}.rg-ax{fill:var(--faint);font:600 13px 'IBM Plex Mono',monospace}.rg-tk{fill:var(--ink);font:700 14px 'IBM Plex Mono',monospace}.rg-rk{fill:var(--amber);font:600 12px 'IBM Plex Mono',monospace}.rg-at{fill:var(--faint);font:600 12.5px 'IBM Plex Sans',sans-serif}" +
    ".rg-a0{fill:rgba(110,168,255,.06)}.rg-a1{fill:rgba(110,168,255,.13)}.rg-a2{fill:rgba(110,168,255,.24)}.rg-med{fill:none;stroke:#6ea8ff;stroke-width:2.2}.rg-mm{fill:none;stroke:#6ea8ff;stroke-width:1.2;stroke-dasharray:4 4;opacity:.7}" +
    ".rg-cur{fill:none;stroke:#e8a33d;stroke-width:2.6}.rg-cd{fill:#e8a33d;stroke:var(--panel);stroke-width:2}.rg-cv{fill:#e8a33d;font:700 14px 'IBM Plex Mono',monospace;paint-order:stroke;stroke:var(--panel);stroke-width:4px}" +
    ".rg-iv{fill:#c77dde;stroke:var(--panel);stroke-width:1.5}.rg-ivl{fill:#c77dde;font:700 13px 'IBM Plex Mono',monospace;paint-order:stroke;stroke:var(--panel);stroke-width:4px}.rg-ld{fill:none;stroke:rgba(110,168,255,.45);stroke-width:1}.rg-rl{fill:#9fc3ff;font:600 12.5px 'IBM Plex Mono',monospace}.rg-rl.k3{fill:#6ea8ff;font-weight:700}" +
    ".rg-rv{display:flex;flex-direction:column;gap:5px}.rg-rvr{display:grid;grid-template-columns:130px 1fr 56px;gap:8px;align-items:center;font-size:12px;color:var(--muted)}.rg-rvr i{font-style:normal;font-size:10px;color:var(--amber)}.rg-rvr b{text-align:right;color:var(--ink);font-family:'IBM Plex Mono',monospace}" +
    ".rg-rvb{height:10px;background:var(--panel2);border-radius:3px;overflow:hidden}.rg-rvb i{display:block;height:100%;background:#6ea8ff;border-radius:3px}.rg-rvr.pr .rg-rvb i{background:#e8a33d}.rg-rvr.iv .rg-rvb i{background:#c77dde}" +
    ".rg-t{width:100%;border-collapse:collapse;font-size:12.5px}.rg-t th,.rg-t td{padding:7px 8px;border-bottom:1px solid var(--line);text-align:left;vertical-align:top}.rg-t thead th{color:var(--faint);font-weight:700}.rg-t td b{font-family:'IBM Plex Mono',monospace;color:var(--ink)}" +
    ".rg-t td small{display:block;color:var(--faint);font-size:11px}.rg-t td small.ok{color:#3fb97f}.rg-t td small.off{color:#e8a33d}.rg-bd{display:inline-block;width:10px;height:10px;border-radius:2px;margin-right:6px;vertical-align:-1px}.rg-bd.b68{background:rgba(110,168,255,.5)}.rg-bd.b95{background:rgba(110,168,255,.3)}.rg-bd.b9992{background:rgba(110,168,255,.14);border:1px dashed #6ea8ff}" +
    ".rg-note{font-size:11.5px;color:var(--faint);margin:6px 0}.rg-na{color:var(--muted)}.rg-sb{fill:rgba(110,168,255,.45)}.rg-sc{fill:#e8a33d}.rg-sv,.rg-sx{fill:var(--faint);font:600 11px 'IBM Plex Mono',monospace}.rg-scv{fill:#e8a33d;font:700 12px 'IBM Plex Mono',monospace}";
  doc.head.appendChild(css);
  /* Grains (owner, Dec 4: "update corn, wheat and soybeans with same"): the card sits after each grain's own volatility cone */
  var GM = { corn: ["grains", "CORN"], wheat: ["grains", "WHEAT"], soybeans: ["oilseeds", "SOYBEANS"] };
  function ensureGrains() {
    Object.keys(GM).forEach(function (k) {
      var S = doc.querySelector("#panel-" + k + ' [data-subpanel="overview"]'); if (!S || S.querySelector(".rg-gmount")) return;
      var m = doc.createElement("div"); m.className = "rg-gmount"; m.setAttribute("data-sec", "cone"); m.setAttribute("data-sec-lab", "Volatility cone & ranges");
      var vc = S.querySelector(".vcone-tile"); if (vc && vc.parentNode) vc.parentNode.insertBefore(m, vc.nextSibling); else S.appendChild(m);
      root.RANGES.mount(m, GM[k][0], GM[k][1]);
    });
  }
  setInterval(ensureGrains, 2500);
  root.RANGES = {
    mount: function (el, group, key) { if (!el) return; MOUNTS.push({ el: el, g: group, k: key || null }); el.innerHTML = card(group, key); load().then(paint); },
    html: function (group) { load().then(paint); return '<div class="rg-mount" data-rgm="' + group + '">' + card(group) + "</div>"; },
    scan: function (scope) { [].forEach.call((scope || doc).querySelectorAll("[data-rgm]"), function (el) { if (!MOUNTS.some(function (m) { return m.el === el; })) { MOUNTS.push({ el: el, g: el.getAttribute("data-rgm") }); } }); load().then(paint); },
    data: function () { return D; },
    coneSVG: coneSVG
  };
})(window);

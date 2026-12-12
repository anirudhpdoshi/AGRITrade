/* signals-ui.js — "Forecast & signals" on each grain Overview (owner, Nov 29 2026): the desk's forecasting reads for that
   commodity in one card, each one line with its source and direction, and a count of how many lean higher or lower.
     Expected range   σ-fan 5- and 10-session ranges and the options put / call walls (DATA.grains[k].fan)
     Trend            front contract vs its 20 / 50 / 100-day EMAs (fan) and the 200-day (cue engine, same contract)
     Swing            the latest inflection point (zig-zag pivot) and the move since (cues.json)
     Momentum         one-week change against the market's normal swing size (cues.json)
     Fundamentals     this week's headline drivers for the market, by tone (cues.json — keyword inference)
     Data release     the latest agency number for the market and its rule-based bias (EIA / USDA AMS, cues.json)
     Funds            CFTC managed-money net position change on the week (DATA.grains[k].cftc)
     C$ price         the USD/CAD model's one-day bias — C$ grain = US$ price × USD/CAD (DATA.fx.bias)
   Rule-based from the desk's own data; nothing is estimated, and a read with no data is left out. Not a trade signal. */
(function (root) {
  var doc = root.document; if (!doc) return;
  var NM = { corn: "Corn", soybeans: "Soybeans", wheat: "Wheat" };
  function esc(s) { return DeskCore.esc(s); }
  function f(v, d) { return v == null || !isFinite(v) ? "—" : Number(v).toFixed(d == null ? 4 : d).replace(/0{1,2}$/, ""); }
  function pc(v) { return v == null ? "" : (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v).toFixed(2) + "%"; }
  function dt(d) { var x = new Date(d + "T12:00:00Z"); return isNaN(x) ? d : x.toLocaleDateString("en-US", { timeZone: "UTC", month: "short", day: "numeric" }); }
  function et(iso) { var x = new Date(iso); return isNaN(x) ? "" : x.toLocaleString("en-US", { timeZone: "America/Toronto", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) + " ET"; }

  function reads(k) {
    var D = root.DATA || {}, G = (D.grains || {})[k] || {}, F = G.fan || {}, C = root.CUES, M = C && C.markets && C.markets[k], R = [];
    var px = F.intraday && isFinite(+F.intraday[0]) ? +F.intraday[0] : +F.anchor;
    /* trend: EMA stack on the front contract */
    var same = M && M.ma && (!M.sym || !F.front || M.sym.indexOf(F.front) === 0), live = same && M.ma["20"] != null;
    /* same EMAs as the price chart (cue engine, front contract, incl. today's bar); fan settles only if the cue engine is missing */
    var E = (live ? [20, 50, 100, 200].map(function (n) { return [n, +M.ma[String(n)]]; }) : [[20, +F.ema20], [50, +F.ema50], [100, +F.ema100]].concat(same && M.ma["200"] != null ? [[200, +M.ma["200"]]] : []))
      .filter(function (x) { return isFinite(x[1]) && x[1] > 0; });
    if (E.length >= 3 && isFinite(px)) {
      var ab = E.filter(function (x) { return px > x[1]; }).length, d = ab >= E.length - 1 ? 1 : ab <= 1 ? -1 : 0;
      R.push({ k: "Trend", d: d, t: "Price " + f(px) + " is above " + ab + " of " + E.length + " EMAs (" + E.map(function (x) { return x[0] + "D " + f(x[1]); }).join(" · ") + ")", s: "Front contract " + esc(F.front || "") + (live ? " · EMAs incl. today, same as the price chart" : " · EMAs on settles") });
    }
    if (M) {
      var p = M.pivots && M.pivots[M.pivots.length - 1];
      if (p) R.push({ k: "Swing", d: p.kind === "low" ? 1 : -1, t: (p.kind === "low" ? "Rising since the swing low " : "Falling since the swing high ") + f(p.px, M.dec) + " on " + dt(p.d) + " (" + pc(p.move) + ")", s: "Inflection ≥" + M.th + "%" });
      if (M.w1 != null) { var th = M.th / 2; R.push({ k: "Momentum", d: M.w1 > th ? 1 : M.w1 < -th ? -1 : 0, t: "One week " + pc(M.w1) + ", one month " + pc(M.m1) + (Math.abs(M.w1) > th ? "" : " — inside its normal weekly swing"), s: "Closes to " + dt(M.date) }); }
      var W = C.flow && C.flow[k] && C.flow[k].week;
      if (W && W.drivers && W.drivers.length) {
        var up = 0, dn = 0; W.drivers.forEach(function (c) { up += c.up; dn += c.down; });
        var top = W.drivers.slice(0, 2).map(function (c) { return c.label; }).join(", ");
        R.push({ k: "Fundamentals", d: up > dn + 1 ? 1 : dn > up + 1 ? -1 : 0, t: top + " lead this week's coverage (" + up + " supportive, " + dn + " pressuring headlines)", s: "Headline tone — inference" });
      }
      var DR = (C.heads || []).filter(function (h) { return h.data && h.markets && h.markets.indexOf(k) >= 0 && Date.now() - Date.parse(h.ts) < 9 * 864e5; })[0];
      if (DR) { var b = DR.bias && DR.bias[k]; R.push({ k: "Data release", d: b === "up" ? 1 : b === "down" ? -1 : 0, t: DR.title, s: (DR.outlet || "") + " · " + et(DR.ts) + (b ? " · " + (b === "up" ? "supportive" : "pressure") + " vs norm" : "") }); }
    }
    var CF = G.cftc; if (CF && CF.length >= 2) { var a = CF[CF.length - 1], z = CF[CF.length - 2];
      if (a.net != null && z.net != null) { var ch = a.net - z.net; R.push({ k: "Funds (CFTC)", d: ch > 0 ? 1 : ch < 0 ? -1 : 0, t: "Managed money net " + (a.net >= 0 ? "long " : "short ") + Math.abs(a.net).toLocaleString("en-US") + " contracts, " + (ch >= 0 ? "+" : "−") + Math.abs(ch).toLocaleString("en-US") + " on the week", s: "CFTC, week to " + dt(a.date) }); } }
    var B = D.fx && D.fx.bias; if (B && B.label) R.push({ k: "C$ price", d: 0, t: "USD/CAD model: " + B.label + " — a weaker USD/CAD lowers the C$ price of the same US$ futures", s: "FX model, one day; not part of the count" });
    return R;
  }
  function html(k) {
    var D = root.DATA || {}, F = ((D.grains || {})[k] || {}).fan; if (!F) return "";
    var R = reads(k); if (!R.length) return "";
    var cnt = R.filter(function (r) { return r.k !== "C$ price"; }), up = cnt.filter(function (r) { return r.d > 0; }).length, dn = cnt.filter(function (r) { return r.d < 0; }).length;
    var lean = up - dn >= 2 ? ["Leaning higher", "up"] : dn - up >= 2 ? ["Leaning lower", "dn"] : ["Mixed", ""];
    var rng = F.r5 ? '<div class="sg-rng"><div><span>5 sessions (1σ)</span><b>' + f(F.r5[0]) + " – " + f(F.r5[1]) + "</b></div>" + (F.r10 ? "<div><span>10 sessions (1σ)</span><b>" + f(F.r10[0]) + " – " + f(F.r10[1]) + "</b></div>" : "") +
      (F.put_wall ? "<div><span>Put wall</span><b>" + f(F.put_wall[0], 2) + "</b><small>" + esc(F.put_wall[1]) + " OI</small></div>" : "") + (F.call_wall ? "<div><span>Call wall</span><b>" + f(F.call_wall[0], 2) + "</b><small>" + esc(F.call_wall[1]) + " OI</small></div>" : "") + "</div>" : "";
    var W = (D.grain_long && D.grain_long.wasde || []).filter(function (d) { return d >= new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" }); })[0];
    return '<div class="tile wide sg" data-sg="' + k + '" data-sec="signals" data-sec-lab="Forecast & signals"><h2>' + NM[k] + ' — forecast &amp; signals <span class="h2note">rule-based from the desk\'s own data · not a trade signal</span></h2>' +
      '<div class="sg-top"><div class="sg-lean ' + lean[1] + '"><b>' + lean[0] + "</b><span>" + up + " of " + cnt.length + " reads lean higher, " + dn + " lower</span></div>" + rng + "</div>" +
      '<table class="sg-t"><tbody>' + R.map(function (r) { return '<tr><td class="sg-k">' + esc(r.k) + '</td><td class="sg-d ' + (r.d > 0 ? "up" : r.d < 0 ? "dn" : "") + '">' + (r.d > 0 ? "▲" : r.d < 0 ? "▼" : "•") + "</td><td>" + esc(r.t) + '<div class="sg-s">' + esc(r.s) + "</div></td></tr>"; }).join("") + "</tbody></table>" +
      (W ? '<div class="sg-n">Next WASDE: ' + dt(W) + ", 12:00 PM ET — ranges above are from current volatility and do not price the report.</div>" : "") + "</div>";
  }
  function mount(k) {
    var P = doc.querySelector("#panel-" + k + ' [data-subpanel="overview"]'); if (!P) return;
    var old = P.querySelector("[data-sg]"), h = html(k); if (!h) { if (old) old.remove(); return; }
    if (old && old._h === h) return;
    var d = doc.createElement("div"); d.innerHTML = h; var t = d.firstChild; t._h = h;
    if (old) old.replaceWith(t); else { var fan = P.querySelector('[data-src="grains_quote"]'); if (fan) fan.before(t); else P.insertBefore(t, P.firstChild); }
  }
  /* performance strip on each Overview (owner, Nov 30 2026): 52W high / low and 1W … YTD change, from the price chart's history */
  var PFN = { corn: "Corn", soybeans: "Soybeans", wheat: "Wheat", usdcad: "USD/CAD" };
  function mountPerf(k, P, before) {
    if (!P || !root.PRICE_CHART || !PRICE_CHART.perf) return;
    var h = PRICE_CHART.perf(k); if (!h) { PRICE_CHART.ready && PRICE_CHART.ready(function () { setTimeout(function () { mountPerf(k, P, before); }, 0); }); return; }
    h = '<div class="tile wide pf-tile" data-pf="' + k + '" data-sec="perf" data-sec-lab="Performance"><h2>' + PFN[k] + ' — performance <span class="h2note">daily closes + live tile · same contract as the chart · click for the chart</span></h2>' + h + "</div>";
    var old = P.querySelector('[data-pf="' + k + '"]'); if (old && old._h === h) return;
    var d = doc.createElement("div"); d.innerHTML = h; var t = d.firstChild; t._h = h;
    if (old) old.replaceWith(t); else { var b = before && P.querySelector(before); if (b) b.before(t); else P.insertBefore(t, P.firstChild); }
  }
  doc.addEventListener("click", function (ev) { var t = ev.target.closest && ev.target.closest("[data-pf]"); if (t && root.PRICE_CHART) PRICE_CHART.open(t.getAttribute("data-pf")); });
  function all() { ["corn", "soybeans", "wheat"].forEach(function (k) { try { mount(k); mountPerf(k, doc.querySelector("#panel-" + k + ' [data-subpanel="overview"]'), "[data-sg]"); } catch (e) {} });
    try { mountPerf("usdcad", doc.querySelector('#panel-fx [data-subpanel="overview"]'), null); } catch (e) {} }
  if (typeof root.renderGrain === "function") { var _rg = root.renderGrain; root.renderGrain = function (k) { var r = _rg.apply(this, arguments); try { mount(k); mountPerf(k, doc.querySelector("#panel-" + k + ' [data-subpanel="overview"]'), "[data-sg]"); } catch (e) {} return r; }; }
  if (typeof root.renderFX === "function") { var _rf = root.renderFX; root.renderFX = function () { var r = _rf.apply(this, arguments); try { mountPerf("usdcad", doc.querySelector('#panel-fx [data-subpanel="overview"]'), null); } catch (e) {} return r; }; }
  setInterval(all, 60000);
  root.addEventListener("cues:update", all); setTimeout(all, 500);
  var css = doc.createElement("style");
  css.textContent = ".pf-tile{cursor:pointer}.pf-tile .pf{margin:0;max-width:760px}.pf-tile .pf-c{font-size:12.5px;padding:6px 0}.pf-tile .pf-c b{font-size:12.5px}" +
    ".sg-top{display:flex;flex-wrap:wrap;gap:14px;align-items:stretch;margin:2px 0 10px}.sg-lean{min-width:190px;padding:10px 14px;border-radius:9px;border:1px solid rgba(255,255,255,.08);background:rgba(255,255,255,.025)}" +
    ".sg-lean b{display:block;font:600 16px 'IBM Plex Sans',sans-serif;color:var(--ink)}.sg-lean.up b{color:var(--green)}.sg-lean.dn b{color:var(--red)}.sg-lean span{font-size:12px;color:var(--faint)}" +
    ".sg-rng{display:flex;flex-wrap:wrap;gap:8px}.sg-rng>div{padding:8px 12px;border-radius:9px;border:1px solid rgba(255,255,255,.06);min-width:120px}.sg-rng span{display:block;font-size:11px;color:var(--faint)}.sg-rng b{font:600 14px 'IBM Plex Mono',monospace}.sg-rng small{display:block;font-size:10.5px;color:var(--faint)}" +
    ".sg-t{width:100%;table-layout:fixed;border-collapse:collapse;font-size:13px}.sg-t td{overflow-wrap:anywhere}.sg-t td{padding:6px 8px;vertical-align:top}.sg-k{width:120px;color:var(--muted);font-weight:600;white-space:nowrap}.sg-d{width:18px;text-align:center}.sg-s{font-size:11px;color:var(--faint);margin-top:1px}.sg-n{font-size:12px;color:var(--faint);margin-top:8px}";
  doc.head.appendChild(css);
  root.SIGNALS = { reads: reads, mount: mount };
})(typeof window !== "undefined" ? window : this);

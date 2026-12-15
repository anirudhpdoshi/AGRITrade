/* india-deriv-ui.js — India › Derivatives insights (owner, Dec 15 2026: quantitative derivatives & probability-based price
   range report). Data: india_deriv.json (`indiaeod` branch, scripts/india_deriv.py after each India end-of-day run).
   Dashboard A–H: snapshot and trend, ranges by horizon, probability bands / intraday range / touch odds, OI walls and gamma,
   implied vs realised vol, scenarios, key levels, confidence + validation + warnings. Every chart prints its values.
   Observed data and model estimates are labelled apart; nothing is computed in the browser beyond formatting. */
(function (root) {
  "use strict";
  var doc = root.document, REPO = (root.LIVE_CONFIG && root.LIVE_CONFIG.liveRepo) || "anirudhpdoshi/AGRITrade";
  var API = "https://api.github.com/repos/" + REPO + "/contents/india_deriv.json?ref=indiaeod", RAW = "https://raw.githubusercontent.com/" + REPO + "/indiaeod/india_deriv.json";
  var D = null, etag = "", lastTry = 0, err = "", V = { u: "NIFTY", h: "5d", ex: null };
  try { var sv = JSON.parse(localStorage.getItem("desk.idv") || "null"); if (sv) { if (sv.u) V.u = sv.u; if (sv.h) V.h = sv.h; } } catch (e) {}
  function save() { try { localStorage.setItem("desk.idv", JSON.stringify({ u: V.u, h: V.h })); } catch (e) {} }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function nf(v, d) { return v == null || !isFinite(v) ? "—" : (+v).toLocaleString("en-IN", { minimumFractionDigits: d, maximumFractionDigits: d }); }
  function sg(v, d) { return v == null || !isFinite(v) ? "—" : (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v).toLocaleString("en-IN", { minimumFractionDigits: d, maximumFractionDigits: d }); }
  function pc(v, d) { return v == null || !isFinite(v) ? "—" : nf(v, d == null ? 1 : d) + "%"; }
  function kf(v) { var a = Math.abs(v); return a >= 1e5 ? (v / 1e5).toFixed(a >= 1e6 ? 0 : 1) + "L" : a >= 1e3 ? (v / 1e3).toFixed(a >= 1e4 ? 0 : 1) + "k" : nf(v, 0); }
  function fdate(d) { return d ? new Date(d + "T12:00:00Z").toLocaleDateString("en-US", { timeZone: "UTC", weekday: "short", month: "short", day: "numeric" }) : "—"; }
  function sdate(d) { return d ? new Date(d + "T12:00:00Z").toLocaleDateString("en-US", { timeZone: "UTC", month: "short", day: "numeric" }) : "—"; }
  function mdate(d) { return d ? new Date(d + "T12:00:00Z").toLocaleDateString("en-US", { timeZone: "UTC", month: "short", year: "numeric" }) : "—"; }
  function hlab(h) { return h.k === "1d" ? "Next session" : h.k === "exp" ? "To expiry" : h.h + " sessions"; }
  function et(iso) { try { return new Date(iso).toLocaleString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) + " ET"; } catch (e) { return iso; } }
  function repaint() { try { var P = root.MKTPAGE && MKTPAGE.india; if (P && P.repaint) P.repaint(); } catch (e) {} }
  function load() {
    lastTry = Date.now();
    var h = { Accept: "application/vnd.github.raw+json" }; if (etag) h["If-None-Match"] = etag;
    fetch(API, { headers: h, cache: "no-store" }).then(function (r) { if (r.status === 304) return null; if (!r.ok) throw r.status; etag = r.headers.get("ETag") || ""; return r.json(); })
      .then(function (j) { if (j) { D = j; err = ""; repaint(); } })
      .catch(function () { fetch(RAW + "?t=" + Date.now(), { cache: "no-store" }).then(function (r) { if (!r.ok) throw r.status; return r.json(); })
        .then(function (j) { D = j; err = ""; repaint(); }).catch(function (e) { err = e === 404 ? "The first derivatives run has not published yet. It runs after each India end-of-day file." : "Derivatives insights unavailable right now (" + e + ")."; repaint(); }); });
  }
  function need() { if (!D && Date.now() - lastTry > 15000) load(); else if (D && Date.now() - lastTry > 10 * 6e4) load(); }
  function chips(attr, list, on) { return '<span class="dk-tg" role="group">' + list.map(function (x) { return '<button type="button" class="u-no" data-' + attr + '="' + x[0] + '" aria-pressed="' + (x[0] === on) + '">' + x[1] + "</button>"; }).join("") + "</span>"; }
  function sec(id, letter, title, sub, body, note) {
    return '<section class="dk-q dk-sec in-sec idv-s idv-' + id + '"><header><h3><span class="idv-l">' + letter + "</span>" + title + (sub ? " <small>" + sub + "</small>" : "") + "</h3></header>" +
      '<div class="idv-b">' + body + "</div>" + (note ? '<p class="in-note">' + note + "</p>" : "") + "</section>";
  }
  function tag(kind) { return '<span class="idv-tag ' + kind + '">' + (kind === "obs" ? "Observed" : kind === "model" ? "Model estimate" : "Risk-neutral") + "</span>"; }
  var DIR = { bull: ["▲", "up", "Bullish"], bear: ["▼", "dn", "Bearish"], mixed: ["■", "", "Mixed"] };

  /* ---------- A. snapshot and trend ---------- */
  function snapshot(U) {
    var R = U.regime, t0 = U.term[0] || {}, ema = U.ema;
    var k = function (lab, val, sub, cls) { return '<div class="idv-k"><small>' + lab + '</small><b class="' + (cls || "") + '">' + val + "</b><span>" + sub + "</span></div>"; };
    var tcls = /up/i.test(R.trend) ? "up" : /down/i.test(R.trend) ? "dn" : "";
    var kp = '<div class="idv-ks">' +
      k("Spot close", nf(U.spot, 2), U.exchange + " official close · " + fdate(U.day)) +
      (U.fut_px ? k("Front future", nf(U.fut_px, 2), "expiry " + sdate(U.fut_exp) + " · basis " + sg((U.fut_px / U.spot - 1) * 100, 2) + "%") : k("Front future", "—", "not in this file yet")) +
      (U.vix ? k("India VIX", nf(U.vix.v, 2), "30-day implied · " + nf(U.vix.pct5y, 0) + "th pct of 5 years") : k("ATM IV (front)", pc(t0.atm, 2), "no published vol index")) +
      k("ATM IV " + sdate(t0.e), pc(t0.atm, 2), "Black-76 on the parity forward") +
      k("Realised 20d", pc(U.rv["20"], 2), nf(U.cone["20"].pct, 0) + "th pct of 5 years") +
      k("ATR 14", nf(U.atr["14"], 0), pc(U.atr["14_pct"], 2) + " of spot · ATR 20 " + nf(U.atr["20"], 0)) +
      k("Regime", esc(R.trend), "volatility " + esc(R.vol).toLowerCase(), tcls) + "</div>";
    var row = function (lab, o, px) { var st = px > o["9"] && o["9"] > o["20"] && o["20"] > o["50"] ? "bull" : px < o["9"] && o["9"] < o["20"] && o["20"] < o["50"] ? "bear" : "mixed";
      return "<tr><th>" + lab + "</th>" + ["9", "20", "50"].map(function (n) { var a = U.spot >= o[n]; return '<td>' + nf(o[n], 0) + ' <small class="' + (a ? "up" : "dn") + '">' + (a ? "▲ above" : "▼ below") + "</small></td>"; }).join("") +
        '<td class="' + DIR[st][1] + '">' + DIR[st][0] + " " + DIR[st][2] + "</td></tr>"; };
    var emt = '<div class="tbl-scroll"><table class="in-lv no-nf idv-t"><thead><tr><th>EMA</th><th>9</th><th>20</th><th>50</th><th>Stack</th></tr></thead><tbody>' +
      row("Daily", ema.daily, U.spot) + row("Weekly", ema.weekly, U.spot) + row("Monthly", ema.monthly, U.spot) + "</tbody></table></div>";
    var rg = '<ul class="idv-rd"><li><b>Trend.</b> ' + esc(R.trend) + ": 20-session move " + sg(R.mom20_z, 2) + "σ; 20-session range " + nf(R.range20_atr, 2) + "× ATR (" + nf(R.range20_pct, 0) + "th percentile of 3 years — low means a tight range).</li>" +
      "<li><b>Volatility.</b> " + esc(R.vol) + ": realised 5d " + pc(U.rv["5"], 1) + " vs 20d " + pc(U.rv["20"], 1) + " vs 60d " + pc(U.rv["60"], 1) + "; front ATM IV " + pc(R.atm_iv, 1) + " is " + sg(R.iv_rv, 1) + " vol pts " + (R.iv_rv >= 0 ? "above" : "below") + " 20d realised.</li>" +
      (R.rr25 != null ? "<li><b>Skew.</b> 25-delta risk reversal " + sg(R.rr25, 2) + " vol pts (" + (R.rr25 < 0 ? "puts dearer than calls — demand for downside protection" : "calls dearer than puts — demand for upside") + ").</li>" : "") + "</ul>";
    return sec("a", "A", "Market snapshot and trend", esc(U.name) + " · close " + fdate(U.day), kp + '<div class="idv-g2">' + emt + rg + "</div>",
      tag("obs") + " spot, futures, VIX, OHLC · " + tag("model") + " IV, EMA / ATR / realised vol derived from them. " + esc(U.ema.note) + ".");
  }

  /* ---------- B. expected range by horizon (fan chart + table) ---------- */
  function ranges(U) {
    var Hs = U.horizons.filter(function (h) { return !h.error; }); if (!Hs.length) return "";
    var lo = Math.min.apply(null, Hs.map(function (h) { return h.bands[3].lo; })), hi = Math.max.apply(null, Hs.map(function (h) { return h.bands[3].hi; }));
    var W = 760, H = 300, pl = 64, pr = 70, pt = 16, pb = 34, cw = (W - pl - pr) / Hs.length, y = function (v) { return pt + (hi - v) / (hi - lo) * (H - pt - pb); };
    var g = "", tick = function (v) { g += '<line x1="' + pl + '" x2="' + (W - pr) + '" y1="' + y(v).toFixed(1) + '" y2="' + y(v).toFixed(1) + '" class="idv-gl"/><text x="' + (pl - 6) + '" y="' + (y(v) + 3).toFixed(1) + '" class="idv-ax" text-anchor="end">' + nf(v, 0) + "</text>"; };
    var step = Math.pow(10, Math.floor(Math.log10((hi - lo) / 4))), st2 = (hi - lo) / step > 8 ? step * 2 : step;
    for (var v = Math.ceil(lo / st2) * st2; v <= hi; v += st2) tick(v);
    var op = [0.18, 0.28, 0.4, 0.58];
    Hs.forEach(function (h, i) { var x0 = pl + cw * i + cw * 0.12, w = cw * 0.5;
      h.bands.slice().reverse().forEach(function (b, j) { var o = op[j]; g += '<rect x="' + x0.toFixed(1) + '" y="' + y(b.hi).toFixed(1) + '" width="' + w.toFixed(1) + '" height="' + Math.max(1, y(b.lo) - y(b.hi)).toFixed(1) + '" class="idv-band" style="opacity:' + o + '"><title>' + Math.round(b.c * 100) + "%: " + nf(b.lo, 0) + " – " + nf(b.hi, 0) + "</title></rect>"; });
      [3, 1].forEach(function (j) { var b = h.bands[j]; g += '<text x="' + (x0 + w + 4).toFixed(1) + '" y="' + (y(b.hi) + 3).toFixed(1) + '" class="idv-vl">' + nf(b.hi, 0) + " <tspan class='m'>" + Math.round(b.c * 100) + '%</tspan></text><text x="' + (x0 + w + 4).toFixed(1) + '" y="' + (y(b.lo) + 3).toFixed(1) + '" class="idv-vl">' + nf(b.lo, 0) + " <tspan class='m'>" + Math.round(b.c * 100) + "%</tspan></text>"; });
      g += '<text x="' + (x0 + w / 2).toFixed(1) + '" y="' + (H - pb + 14) + '" class="idv-ax" text-anchor="middle">' + esc(hlab(h)) + '</text><text x="' + (x0 + w / 2).toFixed(1) + '" y="' + (H - pb + 26) + '" class="idv-ax m" text-anchor="middle">' + sdate(h.target) + " · " + h.h + " sess</text>"; });
    g += '<line x1="' + pl + '" x2="' + (W - pr) + '" y1="' + y(U.spot).toFixed(1) + '" y2="' + y(U.spot).toFixed(1) + '" class="idv-spot"/><text x="' + (pl + 4) + '" y="' + (y(U.spot) - 4).toFixed(1) + '" class="idv-st">Spot ' + nf(U.spot, 2) + "</text>";
    var svg = '<svg class="idv-svg rl-off no-nf" viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="Probability bands by horizon">' + g + "</svg>";
    var tb = '<div class="tbl-scroll"><table class="in-lv no-nf idv-t"><thead><tr><th>Horizon</th><th>Ends</th><th>σ (period)</th><th>Central</th><th>50%</th><th>68%</th><th>80%</th><th>95%</th><th>Above spot</th></tr></thead><tbody>' +
      Hs.map(function (h) { return "<tr><th>" + esc(h.label) + "</th><td>" + sdate(h.target) + "</td><td>" + pc(h.sigma_pct, 2) + "</td><td>" + nf(h.central, 0) + "</td>" +
        h.bands.map(function (b) { return "<td>" + nf(b.lo, 0) + "–" + nf(b.hi, 0) + "</td>"; }).join("") + "<td>" + pc(h.p_above, 1) + "</td></tr>"; }).join("") + "</tbody></table></div>";
    return sec("b", "B", "Expected closing range by horizon", "probability intervals for the close at each horizon's end", svg + tb,
      tag("model") + " Bands = spot × exp(σ<sub>h</sub> × q<sub>c</sub>), where σ<sub>h</sub> is the blended period volatility (weights in E) and q<sub>c</sub> are the empirical lower / upper quantiles of past standardised moves at that horizon (fat-tailed and possibly asymmetric, not ±1.96 normal). Central = median of the simulated close; no drift is assumed, so the model takes no directional view. These are closing-price intervals, not intraday ranges (see C).");
  }

  /* ---------- C. probability bands, intraday range, distribution, touch odds ---------- */
  function probs(U) {
    var Hs = U.horizons.filter(function (h) { return !h.error; }); if (!Hs.length) return "";
    var h = Hs.filter(function (x) { return x.k === V.h; })[0] || Hs[1] || Hs[0], S = U.sims[h.k];
    var ir = '<div class="tbl-scroll"><table class="in-lv no-nf idv-t"><thead><tr><th>Horizon</th><th>Expected high</th><th>Expected low</th><th>Median high / low</th><th>Historic high–low range</th><th>P(above spot)</th><th>P(below spot)</th></tr></thead><tbody>' +
      Hs.map(function (x) { return "<tr><th>" + esc(x.label) + "</th><td class=up>" + nf(x.exp_high, 0) + " <small>(" + sg((x.exp_high / U.spot - 1) * 100, 2) + "%)</small></td><td class=dn>" + nf(x.exp_low, 0) + " <small>(" + sg((x.exp_low / U.spot - 1) * 100, 2) + "%)</small></td><td>" + nf(x.med_high, 0) + " / " + nf(x.med_low, 0) + "</td><td>" +
        (x.hl_hist ? "median " + pc(x.hl_hist.median, 2) + " · 80th pct " + pc(x.hl_hist.p80, 2) : "—") + "</td><td>" + pc(x.p_above, 1) + "</td><td>" + pc(x.p_below, 1) + "</td></tr>"; }).join("") + "</tbody></table></div>";
    var dist = "";
    if (S) {
      var W = 760, H = 220, pl = 40, pr = 12, pt = 18, pb = 30, n = S.pct.length, mx = Math.max.apply(null, S.pct), x0 = S.edges[0], x1 = S.edges[n];
      var X = function (v) { return pl + (v - x0) / (x1 - x0) * (W - pl - pr); }, Y = function (p) { return pt + (1 - p / mx) * (H - pt - pb); }, g = "";
      S.pct.forEach(function (p, i) { var a = X(S.edges[i]), b = X(S.edges[i + 1]); g += '<rect x="' + a.toFixed(1) + '" y="' + Y(p).toFixed(1) + '" width="' + Math.max(0.5, b - a - 1).toFixed(1) + '" height="' + (H - pb - Y(p)).toFixed(1) + '" class="idv-hist ' + ((S.edges[i] + S.edges[i + 1]) / 2 >= U.spot ? "u" : "d") + '"><title>' + nf(S.edges[i], 0) + "–" + nf(S.edges[i + 1], 0) + ": " + nf(p, 2) + "%</title></rect>";
        if (p === mx) g += '<text x="' + ((a + b) / 2).toFixed(1) + '" y="' + (Y(p) - 3).toFixed(1) + '" class="idv-vl" text-anchor="middle">' + nf(p, 1) + "%</text>"; });
      [h.bands[1], h.bands[3]].forEach(function (b) { [b.lo, b.hi].forEach(function (v, j) { var xx = X(v); if (xx < pl || xx > W - pr) return; g += '<line x1="' + xx.toFixed(1) + '" x2="' + xx.toFixed(1) + '" y1="' + pt + '" y2="' + (H - pb) + '" class="idv-bl c' + Math.round(b.c * 100) + '"/><text x="' + (xx + (j ? -3 : 3)).toFixed(1) + '" y="' + (pt + (b.c > 0.9 ? 8 : 20)) + '" class="idv-vl" text-anchor="' + (j ? "end" : "start") + '">' + Math.round(b.c * 100) + "% " + nf(v, 0) + "</text>"; }); });
      g += '<line x1="' + X(U.spot).toFixed(1) + '" x2="' + X(U.spot).toFixed(1) + '" y1="' + pt + '" y2="' + (H - pb) + '" class="idv-spot"/><text x="' + (X(U.spot) + 3).toFixed(1) + '" y="' + (H - pb - 4) + '" class="idv-st">Spot ' + nf(U.spot, 0) + "</text>";
      for (var i = 0; i <= n; i += 8) g += '<text x="' + X(S.edges[i]).toFixed(1) + '" y="' + (H - pb + 14) + '" class="idv-ax" text-anchor="middle">' + nf(S.edges[i], 0) + "</text>";
      dist = '<h4 class="idv-h4">Distribution of the close · ' + esc(h.label) + " (" + sdate(h.target) + ')</h4><svg class="idv-svg rl-off no-nf" viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="Simulated distribution of the close">' + g + "</svg>";
    }
    var tt = '<h4 class="idv-h4">Probability of reaching key levels · ' + esc(h.label) + '</h4><div class="tbl-scroll"><table class="in-lv no-nf idv-t"><thead><tr><th>Level</th><th>Price</th><th>Distance</th><th>Touch (intraday)</th><th>Close beyond</th>' + (h.k === "exp" ? "<th>Risk-neutral close beyond</th>" : "") + "</tr></thead><tbody>" +
      h.touch.slice().sort(function (a, b) { return b.level - a.level; }).map(function (t) { return "<tr><th>" + esc(t.name) + '</th><td class="' + (t.dir === "up" ? "up" : "dn") + '">' + (t.dir === "up" ? "▲ " : "▼ ") + nf(t.level, 0) + "</td><td>" + sg(t.dist_pct, 2) + "%</td><td>" + pc(t.touch, 1) + "</td><td>" + pc(t.close_beyond, 1) + "</td>" + (h.k === "exp" ? "<td>" + pc(t.rn_beyond, 1) + "</td>" : "") + "</tr>"; }).join("") + "</tbody></table></div>";
    var hc = chips("idvh", Hs.map(function (x) { return [x.k, hlab(x)]; }), h.k);
    return sec("c", "C", "Probability bands and intraday range", "", '<div class="idv-ctl">' + hc + "</div>" + ir + dist + tt,
      tag("model") + " Intraday highs / lows, touch odds and the distribution come from 20,000 simulated paths: GARCH(1,1) volatility driven by resampled historical days (close, high and low moves together, standardised by that day's volatility), scaled to the blended σ. Real-world model probabilities, not certainties. " +
      (h.k === "exp" ? tag("rn") + " Risk-neutral = −e<sup>rT</sup>·∂C/∂K from the fitted smile at that expiry; it prices risk premia in, so it is not a forecast." : "Historic high–low range = the actual high-to-low span over the same number of sessions in the last two years, as % of the starting close."));
  }

  /* ---------- D. positioning: OI walls and gamma ---------- */
  function positioning(U) {
    var P = U.positioning; if (!P || !P.length) return "";
    var p = P.filter(function (x) { return x.e === V.ex; })[0] || P[0], st = p.strikes.slice().sort(function (a, b) { return a.k - b.k; });
    var W = 760, H = 270, pl = 46, pr = 46, pt = 16, pb = 40, n = st.length, cw = (W - pl - pr) / Math.max(1, n), z = pt + (H - pt - pb) / 2;
    var m = Math.max.apply(null, st.map(function (s) { return Math.max(s.coi, s.poi); }).concat([1])), gm = Math.max.apply(null, st.map(function (s) { return s.ggam || 0; }).concat([1]));
    var sc = (H - pt - pb) / 2 / m, g = '<line x1="' + pl + '" x2="' + (W - pr) + '" y1="' + z + '" y2="' + z + '" class="idv-gl"/>', line = [];
    st.forEach(function (s, i) { var x = pl + cw * (i + 0.5), bw = Math.max(1.5, cw * 0.7);
      var hc = s.coi * sc, hp = s.poi * sc;
      g += '<rect x="' + (x - bw / 2).toFixed(1) + '" y="' + (z - hc).toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + Math.max(0.5, hc).toFixed(1) + '" class="oi-c"><title>' + nf(s.k, 0) + " call OI " + nf(s.coi, 0) + " (Δ " + sg(s.dcoi, 0) + ")</title></rect>" +
        '<rect x="' + (x - bw / 2).toFixed(1) + '" y="' + z + '" width="' + bw.toFixed(1) + '" height="' + Math.max(0.5, hp).toFixed(1) + '" class="oi-p"><title>' + nf(s.k, 0) + " put OI " + nf(s.poi, 0) + " (Δ " + sg(s.dpoi, 0) + ")</title></rect>";
      if (s.k === p.call_wall) g += '<text x="' + x.toFixed(1) + '" y="' + Math.max(pt + 22, z - hc - 4).toFixed(1) + '" class="idv-vl" text-anchor="' + (x > W * 0.6 ? "end" : "start") + '">Call wall ' + nf(s.k, 0) + " · " + kf(s.coi) + "</text>";
      if (s.k === p.put_wall) g += '<text x="' + x.toFixed(1) + '" y="' + Math.min(H - pb - 16, z + hp + 11).toFixed(1) + '" class="idv-vl" text-anchor="' + (x > W * 0.6 ? "end" : "start") + '">Put wall ' + nf(s.k, 0) + " · " + kf(s.poi) + "</text>";
      if (s.ggam != null) line.push(x.toFixed(1) + "," + (pt + (1 - s.ggam / gm) * (H - pt - pb)).toFixed(1));
      if (i % Math.max(1, Math.round(n / 10)) === 0) g += '<text x="' + x.toFixed(1) + '" y="' + (H - pb + 14) + '" class="idv-ax" text-anchor="middle">' + nf(s.k, 0) + "</text>"; });
    if (line.length > 1) g += '<polyline points="' + line.join(" ") + '" class="idv-gam"/>';
    var gt = p.gamma_top && p.gamma_top[0]; if (gt) { var gi = st.map(function (s) { return s.k; }).indexOf(gt[0]); if (gi >= 0) { var gx = pl + cw * (gi + 0.5); g += '<text x="' + (gx + (gx > W * 0.6 ? -4 : 4)).toFixed(1) + '" y="' + (pt + 9) + '" class="idv-vl g" text-anchor="' + (gx > W * 0.6 ? "end" : "start") + '">Peak gross gamma ' + nf(gt[0], 0) + " · ₹" + nf(gt[1], 0) + " cr / 1%</text>"; } }
    var sx = null; for (var i = 0; i < n - 1; i++) if (st[i].k <= U.spot && st[i + 1].k >= U.spot) sx = pl + cw * (i + 0.5) + cw * (U.spot - st[i].k) / (st[i + 1].k - st[i].k);
    if (sx) g += '<line x1="' + sx.toFixed(1) + '" x2="' + sx.toFixed(1) + '" y1="' + pt + '" y2="' + (H - pb) + '" class="idv-spot"/><text x="' + (sx + 3).toFixed(1) + '" y="' + (H - pb + 26) + '" class="idv-st">Spot ' + nf(U.spot, 0) + "</text>";
    g += '<text x="' + (W - pr + 4) + '" y="' + (pt + 8) + '" class="idv-ax">calls</text><text x="' + (W - pr + 4) + '" y="' + (H - pb - 2) + '" class="idv-ax">puts</text>';
    var exl = function (x) { return sdate(x.e) + " · " + x.kind; };
    var li = function (a) { return a && a.length ? a.map(function (q) { return nf(q[0], 0) + " (" + sg(q[1], 0) + ")"; }).join(", ") : "—"; };
    var sum = '<div class="tbl-scroll"><table class="in-lv no-nf idv-t"><thead><tr><th>Expiry</th><th>Sessions</th><th>ATM IV</th><th>Call OI</th><th>Put OI</th><th>PCR</th><th>Call wall</th><th>Put wall</th><th>Calls added</th><th>Puts added</th><th>Calls cut</th><th>Puts cut</th><th>Top-5 strikes&#39; volume</th></tr></thead><tbody>' +
      P.map(function (x) { return "<tr" + (x.e === p.e ? ' class="sel"' : "") + "><th>" + esc(exl(x)) + "</th><td>" + x.sess + "</td><td>" + pc(x.atm_iv, 2) + "</td><td>" + kf(x.call_oi) + "</td><td>" + kf(x.put_oi) + "</td><td>" + nf(x.pcr, 2) + "</td><td class=dn>" + nf(x.call_wall, 0) + "</td><td class=up>" + nf(x.put_wall, 0) + "</td><td>" + li(x.c_add) + "</td><td>" + li(x.p_add) + "</td><td>" + li(x.c_cut) + "</td><td>" + li(x.p_cut) + "</td><td>" + pc(x.vol_top_share, 1) + "</td></tr>"; }).join("") + "</tbody></table></div>";
    var split = U.oi_split, tot = (split.weekly || 0) + (split.monthly || 0);
    var read = [];
    read.push(!split.weekly ? "Only monthly expiries are listed for " + esc(U.name) + ", so all open interest shown is monthly." : "Open interest across the listed expiries: <b>weekly " + pc(tot ? split.weekly / tot * 100 : null, 0) + "</b>, monthly " + pc(tot ? split.monthly / tot * 100 : null, 0) + ".");
    if (U.pin) read.push("Largest gross gamma for the nearest expiry sits at <b>" + nf(U.pin.k, 0) + "</b>" + (U.pin.within68 ? ", inside the next-session 68% band, so price can gravitate there into expiry (pinning) if dealers are long gamma there — the sign cannot be confirmed from public data." : ", outside the next-session 68% band, so a pin there is unlikely before expiry."));
    var ac = U.accel || {};
    if (ac.call) read.push("Above the call wall " + nf(ac.call.wall, 0) + ", call OI thins to " + pc(ac.call.ratio * 100, 0) + " of the wall on the next strikes (" + ac.call.next.map(function (k) { return nf(k, 0); }).join(", ") + ")" + (ac.call.ratio < 0.4 ? ": less overhead supply, so a break can accelerate." : "."));
    if (ac.put) read.push("Below the put wall " + nf(ac.put.wall, 0) + ", put OI thins to " + pc(ac.put.ratio * 100, 0) + " of the wall (" + ac.put.next.map(function (k) { return nf(k, 0); }).join(", ") + ")" + (ac.put.ratio < 0.4 ? ": a break lower meets less support and can accelerate." : "."));
    read.push("Largest OI is where positions are concentrated, not a guaranteed support or resistance.");
    var gk = U.greeks_atm || [];
    var gtab = '<h4 class="idv-h4">Greeks near the money · ' + sdate(U.greeks_exp) + ' expiry <small>per 1 option on the index; theta in index points per calendar day; vega per 1 vol pt</small></h4><div class="tbl-scroll"><table class="in-lv no-nf idv-t"><thead><tr><th>Strike</th><th>IV</th><th>Call close</th><th>Call Δ</th><th>Put close</th><th>Put Δ</th><th>Gamma</th><th>Call θ</th><th>Put θ</th><th>Vega</th></tr></thead><tbody>' +
      gk.map(function (x) { return "<tr" + (Math.abs(x.k - U.spot) === Math.min.apply(null, gk.map(function (y) { return Math.abs(y.k - U.spot); })) ? ' class="sel"' : "") + "><th>" + nf(x.k, 0) + "</th><td>" + pc(x.iv, 2) + "</td><td>" + nf(x.cpx, 2) + "</td><td>" + nf(x.cdelta, 3) + "</td><td>" + nf(x.ppx, 2) + "</td><td>" + nf(x.pdelta, 3) + "</td><td>" + nf(x.gamma, 6) + "</td><td>" + nf(x.ctheta, 2) + "</td><td>" + nf(x.ptheta, 2) + "</td><td>" + nf(x.vega, 2) + "</td></tr>"; }).join("") + "</tbody></table></div>";
    return sec("d", "D", "Call / put OI walls and gamma zones", "", '<div class="idv-ctl">' + chips("idvex", P.map(function (x) { return [x.e, exl(x)]; }), p.e) + "</div>" +
      '<div class="oi-k"><span><i class="oi-c"></i>Call OI</span><span><i class="oi-p"></i>Put OI</span><span><i class="idv-gk"></i>Gross gamma (₹ cr per 1% move, unsigned)</span></div><svg class="idv-svg rl-off no-nf" viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="Open interest by strike">' + g + "</svg>" +
      '<ul class="idv-rd">' + read.map(function (r) { return "<li>" + r + "</li>"; }).join("") + "</ul>" + sum + gtab,
      tag("obs") + " OI, ΔOI, volume, closing premiums (contracts = exchange quantity ÷ lot " + nf(U.lot, 0) + ") · " + tag("model") + " IV, Greeks, gross gamma. " + esc(U.gex_note));
  }

  /* ---------- E. implied vs realised ---------- */
  function vols(U) {
    var C = U.cone, ws = ["5", "10", "20", "30", "60", "90"], term = U.term.filter(function (t) { return t.atm != null && t.sess >= 1 && t.sess <= 95; });
    var all = []; ws.forEach(function (w) { all.push(C[w].q[1], C[w].q[5], C[w].now); }); term.forEach(function (t) { all.push(t.atm); });
    var lo = Math.max(0, Math.floor(Math.min.apply(null, all) - 1.5)), hi = Math.ceil(Math.max.apply(null, all) + 1.5), W = 760, H = 260, pl = 40, pr = 16, pt = 14, pb = 30;
    var X = function (s) { return pl + 18 + Math.log(s / 4) / Math.log(100 / 4) * (W - pl - pr - 36); }, Y = function (v) { return pt + (hi - v) / (hi - lo) * (H - pt - pb); }, g = "";
    var poly = function (k) { return ws.map(function (w) { return X(+w).toFixed(1) + "," + Y(C[w].q[k]).toFixed(1); }); };
    g += '<polygon points="' + poly(1).concat(poly(5).reverse()).join(" ") + '" class="idv-c1"/><polygon points="' + poly(2).concat(poly(4).reverse()).join(" ") + '" class="idv-c2"/><polyline points="' + poly(3).join(" ") + '" class="idv-cm"/>';
    ws.forEach(function (w) { var x = X(+w);
      g += '<text x="' + x.toFixed(1) + '" y="' + (H - pb + 14) + '" class="idv-ax" text-anchor="middle">' + w + "d</text>";
      g += '<circle cx="' + x.toFixed(1) + '" cy="' + Y(C[w].now).toFixed(1) + '" r="3.6" class="idv-now"><title>Realised ' + w + "d " + C[w].now + "% · " + C[w].pct + "th pct</title></circle>" +
        '<text x="' + (x - 6).toFixed(1) + '" y="' + (Y(C[w].now) + 3).toFixed(1) + '" class="idv-vl" text-anchor="end">' + nf(C[w].now, 1) + " <tspan class='m'>p" + nf(C[w].pct, 0) + "</tspan></text>" +
        '<text x="' + x.toFixed(1) + '" y="' + (Y(C[w].q[5]) - 4).toFixed(1) + '" class="idv-vl m" text-anchor="middle">p95 ' + nf(C[w].q[5], 1) + '</text><text x="' + x.toFixed(1) + '" y="' + (Y(C[w].q[1]) + 11).toFixed(1) + '" class="idv-vl m" text-anchor="middle">p5 ' + nf(C[w].q[1], 1) + "</text>"; });
    term.forEach(function (t) { var x = X(Math.max(4, t.sess)), y = Y(t.atm);
      g += '<path d="M' + x.toFixed(1) + " " + (y - 5).toFixed(1) + "l5 5-5 5-5-5z" + '" class="idv-iv"><title>ATM IV ' + sdate(t.e) + " " + t.atm + "%</title></path>" + '<text x="' + (x + 7).toFixed(1) + '" y="' + (y + 3).toFixed(1) + '" class="idv-vl iv">' + nf(t.atm, 1) + "</text>"; });
    for (var v = Math.ceil(lo / 2) * 2; v <= hi; v += 2) g += '<text x="' + (pl - 5) + '" y="' + (Y(v) + 3).toFixed(1) + '" class="idv-ax" text-anchor="end">' + v + '%</text><line x1="' + pl + '" x2="' + (W - pr) + '" y1="' + Y(v).toFixed(1) + '" y2="' + Y(v).toFixed(1) + '" class="idv-gl"/>';
    var cone = '<div class="oi-k"><span><i class="idv-k1"></i>5–95th pct (5 years)</span><span><i class="idv-k2"></i>25–75th</span><span><i class="idv-km"></i>Median</span><span><i class="idv-kn"></i>Realised now · percentile</span><span><i class="idv-ki"></i>ATM implied by expiry (sessions to expiry)</span></div><svg class="idv-svg rl-off no-nf" viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="Volatility cone">' + g + "</svg>";
    var ts = '<h4 class="idv-h4">Implied volatility term structure and skew</h4><div class="tbl-scroll"><table class="in-lv no-nf idv-t"><thead><tr><th>Expiry</th><th>Sessions</th><th>Forward</th><th>Basis</th><th>ATM IV</th><th>25Δ put IV</th><th>25Δ call IV</th><th>Risk reversal</th><th>Butterfly</th></tr></thead><tbody>' +
      U.term.map(function (t) { var r = t.r25 || {}; return "<tr><th>" + sdate(t.e) + " · " + t.kind + "</th><td>" + t.sess + "</td><td>" + nf(t.F, 2) + "</td><td>" + sg(t.basis_pct, 3) + "%</td><td>" + pc(t.atm, 2) + "</td><td>" + pc(r.iv_put, 2) + "</td><td>" + pc(r.iv_call, 2) + "</td><td class=\"" + (r.rr < 0 ? "dn" : r.rr > 0 ? "up" : "") + "\">" + (r.rr == null ? "—" : sg(r.rr, 2) + " pts") + "</td><td>" + (r.bf == null ? "—" : sg(r.bf, 2) + " pts") + "</td></tr>"; }).join("") + "</tbody></table></div>";
    var Hs = U.horizons.filter(function (h) { return !h.error; }), mods = ["IV", "GARCH", "EWMA", "RV20"], ML = { IV: "Implied (ATM, maturity-matched)", GARCH: "GARCH(1,1)", EWMA: "EWMA λ 0.94", RV20: "Realised 20d" };
    var mc = '<h4 class="idv-h4">Model comparison — annualised volatility and blend weight by horizon</h4><div class="tbl-scroll"><table class="in-lv no-nf idv-t"><thead><tr><th>Model</th>' + Hs.map(function (h) { return "<th>" + esc(hlab(h)) + "</th>"; }).join("") + "</tr></thead><tbody>" +
      mods.map(function (m) { return "<tr><th>" + ML[m] + "</th>" + Hs.map(function (h) { var x = h.models[m]; if (!x) return "<td>—</td>"; var w = h.weights[m];
        return "<td>" + pc(x.ann, 1) + " <small>· ±" + nf(x.move68, 0) + " pts" + (w != null ? " · w " + nf(w, 2) : m === "IV" ? " · unweighted" : "") + "</small></td>"; }).join("") + "</tr>"; }).join("") +
      "<tr><th>Blended (used)</th>" + Hs.map(function (h) { return "<td><b>" + pc(h.sigma_pct * Math.sqrt(252 / h.h), 1) + "</b> <small>· σ<sub>h</sub> " + pc(h.sigma_pct, 2) + "</small></td>"; }).join("") + "</tr></tbody></table></div>";
    var G = U.garch;
    var nt = "EWMA now " + pc(U.ewma, 1) + " · GARCH now " + pc(G.now, 1) + ", long-run " + pc(G.lr, 1) + ", α " + nf(G.alpha, 3) + ", β " + nf(G.beta, 3) + " (persistence " + nf(G.persist, 3) + ")" + (U.vix ? " · India VIX " + nf(U.vix.v, 2) + " (" + nf(U.vix.pct5y, 0) + "th pct, 5 years)" : "") + ".";
    return sec("e", "E", "Implied versus realised volatility", "", cone + '<p class="idv-p">' + nt + "</p>" + ts + mc,
      tag("obs") + " realised vol from closes (σ = stdev of daily log returns × √252) · " + tag("model") + " implied vol from closing premiums. Implied move = S·σ<sub>IV</sub>·√T, with T in calendar years to the horizon end and ATM variance interpolated linearly in total variance (σ²T) between expiries. EWMA: σ²<sub>t</sub> = λσ²<sub>t−1</sub> + (1−λ)r²<sub>t−1</sub>. GARCH: σ²<sub>t</sub> = ω + αr²<sub>t−1</sub> + βσ²<sub>t−1</sub>, Gaussian quasi-maximum likelihood on up to 2,500 sessions. " +
      "Blend weights minimise QLIKE (r²/σ² + ln σ²) over the out-of-sample record; " + (U.vix ? "the implied model is tested with India VIX history, while the live value uses the chain's maturity-matched ATM IV." : "the implied model has no history to test against, so it is shown but not weighted.") + " ±pts = one-σ close-to-close move.");
  }

  /* ---------- F. scenarios ---------- */
  function scenarios(U) {
    var S = U.scenarios || []; if (!S.length) return "";
    var card = function (k, sc, lab, cls) { var x = sc[k];
      return '<div class="idv-sc ' + cls + '"><div class="idv-sch"><b>' + lab + "</b><span>" + pc(x.p, 1) + "</span></div>" +
        (k === "base" ? "<p>Range <b>" + nf(x.range[0], 0) + " – " + nf(x.range[1], 0) + "</b></p><p>Most likely closing zone (50%) <b>" + nf(x.zone[0], 0) + " – " + nf(x.zone[1], 0) + "</b></p><p class=m>Invalidated by a close outside " + nf(x.range[0], 0) + " – " + nf(x.range[1], 0) + ".</p>" :
          "<p>Trigger: close " + (k === "bull" ? "above" : "below") + " <b>" + nf(x.trigger, 0) + "</b></p><p>Target range <b>" + nf(x.range[0], 0) + " – " + nf(x.range[1], 0) + "</b></p><p class=m>Invalidation: a close back " + (k === "bull" ? "below" : "above") + " " + nf(x.invalid, 0) + " (trigger " + (k === "bull" ? "−" : "+") + " ½ ATR) after triggering.</p>") + "</div>"; };
    var body = S.map(function (sc) { return '<h4 class="idv-h4">' + esc(sc.label) + " · ends " + fdate(sc.target_date) + '</h4><div class="idv-g3">' + card("bull", sc, "▲ Bullish", "up") + card("base", sc, "■ Base case", "") + card("bear", sc, "▼ Bearish", "dn") + "</div>"; }).join("");
    return sec("f", "F", "Bullish, base and bearish scenarios", "", body,
      tag("model") + " Triggers are the nearest call-OI wall or 20-session high above spot (put wall or 20-session low below) when inside the 95% band, else the 68% band edge. Target ranges are the 80–95% band beyond the trigger. Probabilities = share of simulated closes above the bullish trigger, between the triggers, and below the bearish trigger at the horizon end; the three add to 100%.");
  }

  /* ---------- G. key levels ---------- */
  function levels(U) {
    var L = (U.levels || []).slice().sort(function (a, b) { return b[1] - a[1]; }), s5 = (U.scenarios || [])[0];
    var rows = L.map(function (l) { var up = l[1] > U.spot; return "<tr><th>" + esc(l[0]) + '</th><td class="' + (up ? "up" : "dn") + '">' + (up ? "▲ " : "▼ ") + nf(l[1], 0) + "</td><td>" + sg((l[1] / U.spot - 1) * 100, 2) + "%</td><td>" + sg(l[1] - U.spot, 0) + "</td></tr>"; });
    var idx = L.filter(function (l) { return l[1] > U.spot; }).length;
    rows.splice(idx, 0, '<tr class="sel"><th>Spot close</th><td>' + nf(U.spot, 2) + "</td><td>0.00%</td><td>0</td></tr>");
    var trg = s5 ? '<div class="idv-g3 idv-kl"><div><small>Breakout (5 sessions)</small><b class="up">▲ ' + nf(s5.bull.trigger, 0) + "</b><span>close above · " + pc(s5.bull.p, 1) + " chance</span></div><div><small>Breakdown (5 sessions)</small><b class=\"dn\">▼ " + nf(s5.bear.trigger, 0) + "</b><span>close below · " + pc(s5.bear.p, 1) + " chance</span></div><div><small>Forecast invalidated</small><b>" + nf(s5.bear.range[0], 0) + " / " + nf(s5.bull.range[1], 0) + "</b><span>a close outside the 5-session 95% band</span></div></div>" : "";
    return sec("g", "G", "Key breakout, breakdown and invalidation levels", "", trg + '<div class="tbl-scroll"><table class="in-lv no-nf idv-t"><thead><tr><th>Level</th><th>Price</th><th>From spot</th><th>Points</th></tr></thead><tbody>' + rows.join("") + "</tbody></table></div>",
      "OI walls are " + tag("obs") + "; EMAs, ATR offsets and highs / lows are calculated from observed prices. None of these levels is certain to hold.");
  }

  /* ---------- H. confidence, validation, timestamps and warnings ---------- */
  function confidence(U) {
    var C = U.confidence, Hs = U.horizons.filter(function (h) { return !h.error; });
    var st = { ok: ["✓", "up"], warn: ["!", "warn"], miss: ["✕", "dn"], model: ["≈", ""] };
    var val = '<ul class="idv-val">' + U.validation.map(function (v) { var s = st[v[0]] || ["·", ""]; return '<li><i class="' + s[1] + '">' + s[0] + "</i><b>" + esc(v[1]) + "</b> " + esc(v[2]) + "</li>"; }).join("") + "</ul>";
    var cov = '<h4 class="idv-h4">Out-of-sample coverage — share of actual closes inside each band</h4><div class="tbl-scroll"><table class="in-lv no-nf idv-t"><thead><tr><th>Horizon</th><th>Test window</th><th>Obs (independent)</th>' + D.conf.map(function (c) { return "<th>" + Math.round(c * 100) + "% band</th>"; }).join("") + "<th>Avg 68% width</th><th>Realised ÷ forecast σ</th></tr></thead><tbody>" +
      Hs.map(function (h) { return "<tr><th>" + esc(h.label) + "</th><td>" + mdate(h.test_from) + " – " + mdate(h.test_to) + "</td><td>" + nf(h.n_test, 0) + " (" + nf(h.n_eff, 0) + ")</td>" +
        h.coverage.map(function (c) { var d = c.hit - c.c * 100; return '<td class="' + (Math.abs(d) <= 3 ? "up" : Math.abs(d) <= 7 ? "" : "dn") + '">' + pc(c.hit, 1) + ' <small>normal ' + pc(c.hit_normal, 1) + "</small></td>"; }).join("") +
        "<td>" + pc(h.coverage[1].width_pct, 2) + "</td><td>" + nf(h.bias, 2) + (h.bias > 1.05 ? " <small>under-forecast</small>" : h.bias < 0.95 ? " <small>over-forecast</small>" : "") + "</td></tr>"; }).join("") + "</tbody></table></div>";
    var h5 = Hs.filter(function (h) { return h.k === "5d"; })[0] || Hs[0], RG = { trending: "Trending", sideways: "Sideways", "high-vol": "High volatility" };
    var reg = h5 ? '<h4 class="idv-h4">By market regime · ' + esc(h5.label) + '</h4><div class="tbl-scroll"><table class="in-lv no-nf idv-t"><thead><tr><th>Regime</th><th>Obs</th><th>68% band hit</th><th>95% band hit</th><th>Realised ÷ forecast σ</th></tr></thead><tbody>' +
      Object.keys(h5.regimes).map(function (k) { var r = h5.regimes[k]; return "<tr><th>" + RG[k] + "</th><td>" + r.n + "</td><td>" + pc(r.hit68, 1) + "</td><td>" + pc(r.hit95, 1) + "</td><td>" + nf(r.ratio, 2) + "</td></tr>"; }).join("") + "</tbody></table></div>" : "";
    var rec = h5 ? '<h4 class="idv-h4">Recent forecast errors · ' + esc(h5.label) + '</h4><div class="tbl-scroll"><table class="in-lv no-nf idv-t"><thead><tr><th>From</th><th>To</th><th>Forecast σ</th><th>Actual move</th><th>Move ÷ σ</th></tr></thead><tbody>' +
      h5.recent.map(function (r) { return "<tr><th>" + sdate(r.origin) + "</th><td>" + sdate(r.end) + "</td><td>" + pc(r.sigma_pct, 2) + '</td><td class="' + (r.move_pct >= 0 ? "up" : "dn") + '">' + sg(r.move_pct, 2) + "%</td><td>" + sg(r.z, 2) + "</td></tr>"; }).join("") + "</tbody></table></div>" : "";
    var R = U.risks, ev = R.events && R.events.length ? R.events.map(function (e) { return fdate(e.date) + " — " + esc(e.what); }).join("; ") : "none listed in the window";
    var warn = '<ul class="idv-rd idv-warn"><li><b>Gap risk.</b> 95th-percentile overnight gap over the last year ' + pc(R.gap_p95, 2) + " (≈ " + nf(R.gap_p95_pts, 0) + " pts); " + nf(R.gap_big, 0) + " opens beyond ±1% in that year. Bands assume closes, so a gap can jump past a level without trading through it.</li>" +
      "<li><b>Event risk.</b> In the forecast window: " + ev + ". Volatility usually rises into these.</li>" +
      "<li><b>Expiry gamma risk.</b> " + (U.pin ? "Nearest expiry in " + U.pin.sess + " session" + (U.pin.sess === 1 ? "" : "s") + "; gross gamma peaks at " + nf(U.pin.k, 0) + ". Moves can speed up or stall around heavy strikes as expiry nears." : "—") + "</li>" +
      "<li><b>Liquidity.</b> End-of-day closing premiums only, no bid / ask; " + nf(R.liquidity.n_iv, 0) + " out-of-the-money legs traded in the front expiry. Far strikes with little volume can carry stale closes.</li>" +
      "<li><b>Model risk.</b> Bands are calibrated on the past five years; a regime break (policy shock, crash) can exceed even the 95% band. Coverage above shows how often that happened out of sample.</li></ul>";
    var stamp = '<p class="idv-p">Option chain and spot: ' + esc(U.exchange) + " bhavcopy for " + fdate(U.day) + " · price history to " + fdate(U.last_bar) + (U.vix ? " · India VIX " + fdate(U.vix.date) : "") + " · computed " + et(D.updated_at) + " · " + esc(D.holidays) + ". Events: " + esc(R.event_src) + ".</p>";
    var gr = '<div class="idv-conf ' + C.grade.toLowerCase() + '"><b>Forecast confidence: ' + C.grade + "</b><span>" + C.why.map(esc).join("; ") + ".</span></div>";
    return sec("h", "H", "Forecast confidence, data and risk warnings", "", gr + stamp + val + cov + reg + rec + warn,
      "Directional accuracy is not scored: the model makes no up / down call (no drift). Coverage uses a rolling out-of-sample split — weights and quantiles chosen on the older 60% of the last five years and scored, unchanged, on the newer 40%. Overlapping windows mean fewer independent observations than rows, shown in brackets.");
  }

  function html() {
    need();
    var head = '<div class="idv-top">' + chips("idvu", [["NIFTY", "NIFTY 50"], ["BANKNIFTY", "BANK NIFTY"], ["SENSEX", "SENSEX"]], V.u) + (D ? '<span class="ixc-st old"><i></i>END OF DAY · ' + esc(fdate(D.eod_day)) + "</span>" : "") + "</div>";
    if (!D) return '<div class="idv no-nf">' + head + '<p class="in-note">' + (err ? esc(err) : "Loading derivatives insights…") + "</p></div>";
    var U = D.und && D.und[V.u];
    if (!U) return '<div class="idv no-nf">' + head + '<p class="in-note">No result for this index in the latest run' + (D.errors && D.errors.length ? " (" + esc(D.errors.join("; ")) + ")" : "") + ".</p></div>";
    if (U.error) return '<div class="idv no-nf">' + head + '<p class="in-note">' + esc(U.error) + "</p></div>";
    try {
      return '<div class="idv no-nf">' + head + snapshot(U) + ranges(U) + probs(U) + positioning(U) + vols(U) + scenarios(U) + levels(U) + confidence(U) + "</div>";
    } catch (e) { return '<div class="idv no-nf">' + head + '<p class="in-note">This run could not be displayed (' + esc(e.message) + ").</p></div>"; }
  }
  doc.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("[data-idvu],[data-idvh],[data-idvex]"); if (!b) return;
    if (b.hasAttribute("data-idvu")) { V.u = b.getAttribute("data-idvu"); V.ex = null; } else if (b.hasAttribute("data-idvh")) V.h = b.getAttribute("data-idvh"); else V.ex = b.getAttribute("data-idvex");
    save(); repaint();
  });
  root.INDIADERIV = { html: html, data: function () { need(); return D; } };
})(window);

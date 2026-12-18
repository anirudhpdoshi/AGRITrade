/* sdrange.js — 1σ / 2σ expected price ranges from the last 20 daily closes (owner, Dec 18 2026, "quantitative risk analyst" spec).
   Shown inside every volatility-cone card for commodities and indexes (Ranges & volatility cone cards for US / Indian indices,
   precious metals, grains and oilseeds; the USD/CAD and US index cones).
   Method, exactly as specified:
     1. daily simple returns close to close: (C_t − C_t−1) / C_t−1 over the last 20 sessions, ending at the current price
        (the 20 prior closes + today's price while a session is open; the last 21 closes once it has closed)
     2. sample standard deviation (N − 1) = 1-day σ; annualised realised vol = 1-day σ × √252
     3. σ_T = 1-day σ × √T for the next trading day (T = 1), the week (T = 5) and an options expiry (T = exact trading days
        from the session after the current price's session through expiry day, on that market's exchange holiday calendar)
     4. 1σ (~68 %) and 2σ (~95 %) dollar ranges = price × (1 ± σ_T) and price × (1 ± 2σ_T)
     plus the days in the window whose move breached the 1-day σ band.
   Data: world.json (spark closes + spark_d session dates, Yahoo delayed); ranges.json tails for BANK NIFTY, SENSEX and KC wheat.
   Nothing is estimated: too few closes, or no expiry chosen, and that row says so. */
(function (root) {
  "use strict";
  var doc = root.document, N = 20, RG = null, RGL = null, ST = {};
  try { ST = JSON.parse(localStorage.getItem("desk.sdr") || "{}") || {}; } catch (e) { ST = {}; }
  function save() { try { localStorage.setItem("desk.sdr", JSON.stringify(ST)); } catch (e) {} }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function nf(v, d) { return v == null || !isFinite(v) ? "—" : (+v).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d }); }
  function pc(v, d) { return v == null || !isFinite(v) ? "—" : (v * 100).toFixed(d == null ? 2 : d) + "%"; }
  function dpOf(p) { return p >= 1000 ? 2 : p >= 100 ? 2 : p >= 10 ? 3 : p >= 1 ? 4 : 5; }
  var DF = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "short", day: "numeric" });
  function md(d) { return DF.format(new Date(d + "T12:00:00Z")); }
  function shift(d, n) { var x = new Date(d + "T12:00:00Z"); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); }
  function wd(d) { return new Date(d + "T12:00:00Z").getUTCDay(); }
  function etDay() { return root.MKT && MKT.et ? MKT.et().d : new Date().toISOString().slice(0, 10); }

  /* instrument → world id, exchange calendar, options-expiry rule, ranges.json key */
  var IN = {
    spx: { cal: "us", exp: "us3f", rk: "SPX" }, ndx: { cal: "us", exp: "us3f", rk: "NDX" }, dji: { cal: "us", exp: "us3f", rk: "DJI" }, rut: { cal: "us", exp: "us3f", rk: "RUT" },
    nifty: { cal: "nse", exp: "nseTue", rk: "NIFTY" }, gold: { cal: "fut", rk: "GOLD" }, silver: { cal: "fut", rk: "SILVER" }, platinum: { cal: "fut", rk: "PLATINUM" }, palladium: { cal: "fut", rk: "PALLADIUM" },
    corn: { cal: "grain", exp: "g:corn", rk: "CORN" }, wheat: { cal: "grain", exp: "g:wheat", rk: "WHEAT" }, soy: { cal: "grain", exp: "g:soybeans", rk: "SOYBEANS" },
    soyoil: { cal: "grain", rk: "SOYOIL" }, soymeal: { cal: "grain", rk: "SOYMEAL" }, usdcad: { cal: "fx" },
    wti: { cal: "fut" }, brent: { cal: "fut" }, natgas: { cal: "fut" }, rbob: { cal: "fut" }, heatoil: { cal: "fut" }
  };
  var RK = { BANKNIFTY: { cal: "nse", exp: "nseTue" }, SENSEX: { cal: "nse", exp: "bseThu" }, KCWHEAT: { cal: "grain" } };   /* ranges.json only */
  var BYRK = {}; Object.keys(IN).forEach(function (k) { if (IN[k].rk) BYRK[IN[k].rk] = k; });

  function trading(d, cal) {
    var w = wd(d); if (w === 0 || w === 6) return false;
    if (cal === "nse") return !(root.MKT && MKT.NSEH && MKT.NSEH[d]);
    var h = root.MKT && MKT.H && MKT.H[d], r = h && h[cal]; return !(r === "X" || r === "N");
  }
  function tdays(from, to, cal) { var n = 0, d = from; if (to <= from) return 0; while (d < to) { d = shift(d, 1); if (trading(d, cal)) n++; } return n; }
  function prevTrading(d, cal) { while (!trading(d, cal)) d = shift(d, -1); return d; }
  function nthWd(y, m, w, n) { var d = new Date(Date.UTC(y, m, 1, 12)); while (d.getUTCDay() !== w) d.setUTCDate(d.getUTCDate() + 1); d.setUTCDate(d.getUTCDate() + 7 * (n - 1)); return d.toISOString().slice(0, 10); }
  function lastWd(y, m, w) { var d = new Date(Date.UTC(y, m + 1, 0, 12)); while (d.getUTCDay() !== w) d.setUTCDate(d.getUTCDate() - 1); return d.toISOString().slice(0, 10); }
  /* default options expiry after the base session: data where the desk has the chain, else the exchange's published monthly rule */
  function defExpiry(rule, base, cal) {
    if (!rule) return null;
    if (rule.indexOf("g:") === 0) { var G = root.DATA && DATA.grains && DATA.grains[rule.slice(2)], nr = G && G.near; if (!nr || !nr.expires || nr.expires <= base) return null;
      return { d: nr.expires, lab: (nr.chain || nr.contract || "near") + " options", src: "the desk's option chain" }; }
    var y = +base.slice(0, 4), m = +base.slice(5, 7) - 1, i, d;
    for (i = 0; i < 3; i++) {
      var yy = y + Math.floor((m + i) / 12), mm = (m + i) % 12;
      d = rule === "us3f" ? nthWd(yy, mm, 5, 3) : rule === "nseTue" ? lastWd(yy, mm, 2) : lastWd(yy, mm, 4);
      d = prevTrading(d, cal);
      if (d > base) return { d: d, lab: rule === "us3f" ? "monthly index options" : rule === "nseTue" ? "NSE monthly options" : "BSE monthly options",
        src: rule === "us3f" ? "third Friday (the trading day before, if a holiday)" : rule === "nseTue" ? "last Tuesday of the month (the trading day before, if a holiday)" : "last Thursday of the month (the trading day before, if a holiday)" };
    }
    return null;
  }

  /* dated closes ending at the current price */
  function wInst(id) { var W = root.WORLD && WORLD._data ? WORLD._data() : null; return W && (W.instruments || []).filter(function (x) { return x.id === id; })[0] || null; }
  function loadRG() { if (RG || RGL) return; RGL = fetch("ranges.json?t=" + Math.floor(Date.now() / 6e5), { cache: "no-store" }).then(function (r) { return r.json(); }).then(function (j) { RG = j; paint(); }).catch(function () { RGL = null; }); }
  function series(key) {
    var id = key.indexOf("r:") === 0 ? BYRK[key.slice(2)] : key, w = id && wInst(id);
    var W = root.WORLD && WORLD._data ? WORLD._data() : null, cc = W && W.contract_closes && W.contract_closes[id];
    /* futures: the quoted contract's own closes (no roll jump); else the continuous series */
    var own = cc && cc.closes && cc.closes.length > N && w && w.last > 0 && Math.abs(cc.closes[cc.closes.length - 1][1] / w.last - 1) < 0.03;
    if (w && w.last > 0 && (own || (w.spark && w.spark_d && w.spark.length === w.spark_d.length))) {
      var pts = own ? cc.closes.map(function (x) { return [x[0], +x[1]]; }) : w.spark_d.map(function (d, i) { return [d, +w.spark[i]]; }), sd = w.session_date || pts[pts.length - 1][0];
      if (sd > pts[pts.length - 1][0]) pts.push([sd, +w.last]); else if (sd === pts[pts.length - 1][0]) pts[pts.length - 1] = [sd, +w.last];
      return { pts: pts, px: +w.last, name: w.name + (own ? " · " + cc.contract.replace(/\.[A-Z]+$/, "") : ""), unit: w.ccy, contract: own,
        cont: !own && /=F$/.test(w.sym || ""), src: own ? "Yahoo Finance daily closes of " + cc.contract + " (the contract quoted now), last price from world.json" : "world.json (" + (w.provider || "Yahoo Finance, delayed") + ")" };
    }
    if (key.indexOf("r:") === 0) { loadRG(); var e = RG && RG.inst && RG.inst[key.slice(2)];
      if (e && e.tail && e.tail.length) return { pts: e.tail.map(function (x) { return [x[0], +x[1]]; }), px: +e.tail[e.tail.length - 1][1], name: e.name, unit: e.unit, cont: /=F$/.test(e.sym || ""), src: "ranges.json daily closes" }; }
    return null;
  }

  function calc(S, cal) {
    var p = S.pts.slice(-(N + 1)); if (p.length < N + 1) return null;
    var r = []; for (var i = 1; i < p.length; i++) r.push({ d: p[i][0], v: (p[i][1] - p[i - 1][1]) / p[i - 1][1] });
    var mu = r.reduce(function (a, b) { return a + b.v; }, 0) / r.length;
    var sd = Math.sqrt(r.reduce(function (a, b) { return a + (b.v - mu) * (b.v - mu); }, 0) / (r.length - 1));
    return { r: r, sd: sd, ann: sd * Math.sqrt(252), base: p[p.length - 1][0], from: p[0][0], px: S.px };
  }

  function html(key, opt) {
    opt = opt || {};
    var meta = key.indexOf("r:") === 0 ? (IN[BYRK[key.slice(2)]] || RK[key.slice(2)] || {}) : (IN[key] || {}), cal = meta.cal || "us";
    var S = series(key);
    var hd = '<div class="sdr-h">Expected ranges — 1<i class="sg">σ</i> / 2<i class="sg">σ</i> from the last ' + N + " daily returns";
    if (!S) return '<div class="sdr">' + hd + '</div><p class="sdr-na">' + (key.indexOf("r:") === 0 && !RG ? "Loading closes…" : "No dated daily closes for this instrument yet — they arrive with the next data run.") + "</p></div>";
    var C = calc(S, cal); if (!C) return '<div class="sdr">' + hd + '</div><p class="sdr-na">Only ' + S.pts.length + " closes on file — " + (N + 1) + " are needed.</p></div>";
    var px = C.px, dp = opt.dp != null ? opt.dp : dpOf(px), user = ST[key], de = defExpiry(meta.exp, C.base, cal), ex = user && user > C.base ? { d: user, lab: "chosen expiry", src: "your date" } : de;
    var rows = [["Next trading day", 1], ["Week (5 trading days)", 5]];
    if (ex) rows.push(["Options expiry · " + md(ex.d) + " " + ex.d.slice(0, 4) + " · " + ex.lab, tdays(C.base, ex.d, cal)]);
    var tb = rows.map(function (x) {
      var T = x[1], m = C.sd * Math.sqrt(T);
      return "<tr><td>" + esc(x[0]) + '</td><td class="n">' + T + '</td><td class="n">±' + pc(m) + '</td><td class="n">' + nf(px * (1 - m), dp) + " – " + nf(px * (1 + m), dp) +
        '</td><td class="n">' + nf(px * (1 - 2 * m), dp) + " – " + nf(px * (1 + 2 * m), dp) + "</td></tr>";
    }).join("");
    if (!ex) tb += '<tr><td colspan="5" class="sdr-na">Options expiry — pick a date to add the row (no listed expiry rule for this market on the desk).</td></tr>';
    var out = C.r.filter(function (x) { return Math.abs(x.v) > C.sd; }).sort(function (a, b) { return b.d < a.d ? -1 : 1; });
    var note = out.length ? "Days that breached the 1-day σ band (±" + pc(C.sd) + ") in the window: " + out.map(function (x) { var z = Math.abs(x.v) / C.sd;
      return (z >= 2 ? "<b>" : "") + md(x.d) + " " + (x.v > 0 ? "+" : "−") + pc(Math.abs(x.v)) + " (" + z.toFixed(1) + "σ)" + (z >= 2 ? "</b>" : ""); }).join(", ") +
      ". " + out.length + " of " + C.r.length + " sessions (a normal distribution puts about 6.3 outside ±1σ)" + (out.some(function (x) { return Math.abs(x.v) >= 2 * C.sd; }) ? "; bold = beyond 2σ." : ".")
      : "No session in the window moved more than the 1-day σ band (±" + pc(C.sd) + ").";
    return '<div class="sdr" data-sdr-base="' + C.base + '">' + hd + ' <span>' + esc(S.name || "") + " · " + md(C.from) + " → " + md(C.base) + " · price " + nf(px, dp) + (S.unit && !/^(USD|%)$/.test(S.unit) ? " " + esc(S.unit) : "") + "</span></div>" +
      '<div class="sdr-k"><div><small>1-day <i class="sg">σ</i></small><b>' + pc(C.sd) + '</b></div><div><small>Annualised (× √252)</small><b>' + pc(C.ann, 1) + "</b></div>" +
      '<label class="sdr-x"><small>Options expiry</small><input type="date" data-sdr-exp="' + esc(key) + '" min="' + shift(C.base, 1) + '" value="' + esc(ex ? ex.d : "") + '"></label>' +
      (user ? '<button type="button" class="sdr-rs" data-sdr-reset="' + esc(key) + '">Reset</button>' : "") + "</div>" +
      '<table class="sdr-t"><thead><tr><th>Timeframe</th><th class="n">Trading days (T)</th><th class="n">1<i class="sg">σ</i> move</th><th class="n">1<i class="sg">σ</i> range · ~68%</th><th class="n">2<i class="sg">σ</i> range · ~95%</th></tr></thead><tbody>' + tb + "</tbody></table>" +
      '<p class="sdr-o">' + note + "</p>" +
      '<p class="sdr-s">Returns (C<sub>t</sub> − C<sub>t−1</sub>) / C<sub>t−1</sub>; σ = sample std dev (N − 1); σ<sub>T</sub> = σ × √T; range = price × (1 ± kσ<sub>T</sub>). T counts trading days after ' + md(C.base) +
      " through the target day on the " + ({ us: "NYSE", grain: "CBOT", fut: "CME Globex", fx: "spot FX", nse: "NSE" }[cal] || "exchange") + " holiday calendar" + (ex && ex.src ? "; expiry from " + esc(ex.src) : "") +
      (S.cont ? "; continuous front-month closes (the contract's own were not available), so a roll day inside the window can add an artificial move" : S.contract ? "; the contract's own closes, so a roll does not show as a move" : "") + ". Closes: " + esc(S.src) + ". Ranges the recent σ implies, not forecasts.</p></div>";
  }

  /* mounts: <div class="sdr-m" data-sdr-k="corn"> anywhere; filled now and refreshed every 30 s */
  function paint(scope) {
    [].forEach.call((scope || doc).querySelectorAll(".sdr-m[data-sdr-k]"), function (m) {
      if (m.contains(doc.activeElement) && doc.activeElement.tagName === "INPUT") return;
      var h = html(m.getAttribute("data-sdr-k"), { dp: m.hasAttribute("data-sdr-dp") ? +m.getAttribute("data-sdr-dp") : null });
      if (m._h !== h) { m.innerHTML = h; m._h = h; }
    });
  }
  var q = 0; function soon() { if (!q) q = setTimeout(function () { q = 0; paint(); }, 0); }
  new MutationObserver(function (ms) { for (var i = 0; i < ms.length; i++) for (var j = 0; j < ms[i].addedNodes.length; j++) { var n = ms[i].addedNodes[j];
    if (n.nodeType === 1 && (n.matches(".sdr-m") || n.querySelector(".sdr-m"))) { [].forEach.call(n.matches(".sdr-m") ? [n] : n.querySelectorAll(".sdr-m"), function (m) { m._h = null; }); soon(); return; } } })
    .observe(doc.documentElement, { childList: true, subtree: true });
  setInterval(function () { if (!doc.hidden) paint(); }, 30000);
  root.addEventListener("desk:world", soon);
  doc.addEventListener("change", function (e) { var t = e.target; if (!t.matches || !t.matches("[data-sdr-exp]")) return; var k = t.getAttribute("data-sdr-exp");
    if (/^\d{4}-\d{2}-\d{2}$/.test(t.value)) ST[k] = t.value; else delete ST[k]; save(); t.blur(); paint(); });
  doc.addEventListener("click", function (e) { var b = e.target.closest && e.target.closest("[data-sdr-reset]"); if (!b) return; delete ST[b.getAttribute("data-sdr-reset")]; save(); paint(); });

  var css = doc.createElement("style"); css.id = "sdr-css";
  css.textContent = ".sdr .sg{text-transform:none;font-style:normal}.sdr{margin:14px 0 4px;padding:12px 14px;border:1px solid var(--line2);border-radius:10px;background:rgba(110,168,255,.035)}" +
    ".sdr-h{font:700 11.5px 'IBM Plex Sans',sans-serif;letter-spacing:.05em;text-transform:uppercase;color:var(--amber);margin-bottom:8px}.sdr-h span{text-transform:none;letter-spacing:0;font-weight:500;color:var(--faint);margin-left:6px}" +
    ".sdr-k{display:flex;flex-wrap:wrap;gap:8px 22px;align-items:flex-end;margin-bottom:8px}.sdr-k small{display:block;font-size:10.5px;color:var(--faint);text-transform:uppercase;letter-spacing:.04em}.sdr-k b{font:700 17px 'IBM Plex Mono',monospace;color:var(--ink)}" +
    ".sdr-x input{background:var(--panel2);color:var(--ink);border:1px solid var(--line2);border-radius:6px;padding:3px 6px;font:600 12px 'IBM Plex Mono',monospace;color-scheme:dark}" +
    ".sdr-rs{background:none;border:1px solid var(--line2);border-radius:6px;color:var(--muted);font:600 11.5px 'IBM Plex Sans',sans-serif;padding:4px 10px;cursor:pointer}" +
    ".sdr-t{width:100%;border-collapse:collapse;font-size:12.5px}.sdr-t th,.sdr-t td{padding:6px 8px;border-bottom:1px solid var(--line);text-align:left}.sdr-t thead th{color:var(--faint);font-weight:700;font-size:11.5px}" +
    ".sdr-t .n{text-align:right;font-family:'IBM Plex Mono',monospace;white-space:nowrap}.sdr-t td.n{color:var(--ink)}.sdr-na{color:var(--muted);font-size:12px}" +
    ".sdr-o{font-size:12px;color:var(--muted);margin:8px 0 4px}.sdr-o b{color:#e8a33d}.sdr-s{font-size:11px;color:var(--faint);margin:4px 0 0}" +
    "@media (max-width:640px){.sdr-t{font-size:11.5px}.sdr-t th:nth-child(2),.sdr-t td:nth-child(2){display:none}}";
  doc.head.appendChild(css);
  root.SDR = { html: html, paint: paint, calc: calc, tdays: tdays, defExpiry: defExpiry, series: series };
})(window);

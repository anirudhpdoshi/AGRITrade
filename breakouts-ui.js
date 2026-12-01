/* breakouts-ui.js — the Breakouts menu: a live, timestamped stream of price events for the watchlist, the North American
   indexes, the currency market and the S&P 100 (owner, Nov 17 2026).
   Data: breakouts.json on the `breakouts` branch, written every 5 min on weekdays by scripts/breakouts.py from Yahoo
   prices delayed ~15 min. Polled every 30 s with an ETag (an unchanged file costs nothing against GitHub's limit).
   Nothing is computed here except filters, counts and the share of names above each moving average.
   Layout (owner brief, Nov 30 2026): terminal header · KPI ribbon · one toolbar · event monitor (~77%) · Market Pulse (~23%). */
(function (root) {
  var doc = root.document, P = doc.getElementById("panel-breakouts"); if (!P) return;
  var REPO = "anirudhpdoshi/AGRITrade", API = "https://api.github.com/repos/" + REPO + "/contents/breakouts.json?ref=breakouts",
    RAW = "https://raw.githubusercontent.com/" + REPO + "/breakouts/breakouts.json";
  var B = null, etag = "", lastTry = 0, lastOk = 0, err = null, seen = {}, fresh = {};
  var V = { cls: "all", kind: "all", q: "", paused: false, snapN: 0, view: "stream", sort: "score", dir: -1, avg: "both" };
  try { var sv = JSON.parse(localStorage.getItem("desk.brk") || "{}"); if (sv.cls) V.cls = sv.cls; if (sv.kind) V.kind = sv.kind; if (sv.view) V.view = sv.view; if (sv.avg) V.avg = sv.avg; } catch (e) {}
  function save() { try { localStorage.setItem("desk.brk", JSON.stringify({ cls: V.cls, kind: V.kind, view: V.view, avg: V.avg })); } catch (e) {} }
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); };
  var ET = new Intl.DateTimeFormat("en-US", { timeZone: "America/Toronto", hour: "numeric", minute: "2-digit" }),
    ETS = new Intl.DateTimeFormat("en-US", { timeZone: "America/Toronto", hour: "numeric", minute: "2-digit", second: "2-digit" });
  var CLS = [["all", "All"], ["sp100", "S&P 100"], ["watch", "Watchlist"], ["index", "Indexes"], ["fx", "Currencies"]];
  var KIND = [["all", "All events"], ["hl", "Day highs / lows"], ["w52", "52-week"], ["ma", "SMA crossings"], ["ema", "EMA crossings"], ["close", "Closing breaks & crossovers"]];
  var KMAP = { day_high: "hl", day_low: "hl", w52_high: "w52", w52_low: "w52", ma_px: "ma", ma_close: "close", ma_cross: "close", ema_px: "ema", ema_close: "close", ema_cross: "close" };
  var TAG = { day_high: "DAY HIGH", day_low: "DAY LOW", w52_high: "52W HIGH", w52_low: "52W LOW", ma_px: "SMA CROSS", ma_close: "CLOSE vs SMA", ma_cross: "SMA × SMA", ema_px: "EMA CROSS", ema_close: "CLOSE vs EMA", ema_cross: "EMA × EMA" };
  var CNAME = { sp100: "S&P 100", watch: "Watchlist", index: "Index", fx: "FX" };
  /* company names (owner, Nov 19 2026): stocks show the company, with the ticker and — where a company lists more than one
     class — the share class beneath (Alphabet Class A GOOGL / Class C GOOG, Berkshire Class B). Unknown tickers show as-is. */
  var CO = { AAPL: "Apple", ABBV: "AbbVie", ABT: "Abbott Laboratories", ACN: "Accenture", ADBE: "Adobe", AIG: "AIG", AMD: "AMD", AMGN: "Amgen", AMT: "American Tower", AMZN: "Amazon",
    AVGO: "Broadcom", AXP: "American Express", BA: "Boeing", BAC: "Bank of America", BK: "BNY Mellon", BKNG: "Booking Holdings", BLK: "BlackRock", BMY: "Bristol-Myers Squibb", "BRK-B": "Berkshire Hathaway",
    C: "Citigroup", CAT: "Caterpillar", CHTR: "Charter Communications", CL: "Colgate-Palmolive", CMCSA: "Comcast", COF: "Capital One", COP: "ConocoPhillips", COST: "Costco", CRM: "Salesforce", CSCO: "Cisco",
    CVS: "CVS Health", CVX: "Chevron", DE: "Deere & Co", DHR: "Danaher", DIS: "Disney", DUK: "Duke Energy", EMR: "Emerson Electric", F: "Ford", FDX: "FedEx", GD: "General Dynamics", GE: "GE Aerospace",
    GILD: "Gilead Sciences", GM: "General Motors", GOOG: "Alphabet", GOOGL: "Alphabet", GS: "Goldman Sachs", HD: "Home Depot", HON: "Honeywell", IBM: "IBM", INTC: "Intel", INTU: "Intuit",
    ISRG: "Intuitive Surgical", JNJ: "Johnson & Johnson", JPM: "JPMorgan Chase", KO: "Coca-Cola", LIN: "Linde", LLY: "Eli Lilly", LMT: "Lockheed Martin", LOW: "Lowe's", MA: "Mastercard", MCD: "McDonald's",
    MDLZ: "Mondelez", MDT: "Medtronic", MET: "MetLife", META: "Meta Platforms", MMM: "3M", MO: "Altria", MRK: "Merck", MS: "Morgan Stanley", MSFT: "Microsoft", NEE: "NextEra Energy", NFLX: "Netflix",
    NKE: "Nike", NOW: "ServiceNow", NVDA: "Nvidia", ORCL: "Oracle", PEP: "PepsiCo", PFE: "Pfizer", PG: "Procter & Gamble", PLTR: "Palantir", PM: "Philip Morris", PYPL: "PayPal", QCOM: "Qualcomm",
    RTX: "RTX", SBUX: "Starbucks", SCHW: "Charles Schwab", SO: "Southern Co", SPG: "Simon Property", T: "AT&T", TGT: "Target", TMO: "Thermo Fisher", TMUS: "T-Mobile US", TSLA: "Tesla", TXN: "Texas Instruments",
    UBER: "Uber", UNH: "UnitedHealth", UNP: "Union Pacific", UPS: "UPS", USB: "U.S. Bancorp", V: "Visa", VZ: "Verizon", WFC: "Wells Fargo", WMT: "Walmart", XOM: "ExxonMobil",
    ADM: "Archer-Daniels-Midland", BG: "Bunge", CTVA: "Corteva", MOS: "Mosaic", NTR: "Nutrien", CF: "CF Industries", ANDE: "Andersons", INGR: "Ingredion", TSN: "Tyson Foods" };
  var SCLS = { GOOGL: "Class A", GOOG: "Class C", "BRK-B": "Class B", "BRK-A": "Class A" };
  function stk(x) { return x.c === "sp100" || x.c === "watch"; }
  function nm(x) { return stk(x) ? (CO[x.s] || x.s) : x.n; }
  function sub(x) { return stk(x) ? x.s + (SCLS[x.s] ? " · " + SCLS[x.s] : "") + " · " + (CNAME[x.c] || "") : (CNAME[x.c] || ""); }
  function dec(x) { var a = Math.abs(x); return a >= 1000 ? 2 : a >= 10 ? 2 : 4; }
  function num(x) { return x == null ? "—" : (+x).toLocaleString("en-US", { minimumFractionDigits: dec(x), maximumFractionDigits: dec(x) }); }
  function sg(x) { return x == null ? "—" : (x > 0 ? "+" : x < 0 ? "−" : "") + Math.abs(x).toFixed(2) + "%"; }
  function poll(force) {
    if (!force && Date.now() - lastTry < 30000) return; lastTry = Date.now();
    var h = { Accept: "application/vnd.github.raw+json" }; if (etag) h["If-None-Match"] = etag;
    fetch(API, { headers: h, cache: "no-store" }).then(function (r) {
      if (r.status === 304) return null; if (!r.ok) throw r.status; etag = r.headers.get("ETag") || ""; return r.json();
    }).catch(function () { return fetch(RAW + "?t=" + Date.now(), { cache: "no-store" }).then(function (r) { if (!r.ok) throw r.status; return r.json(); }); })
      .then(function (j) { err = null; lastOk = Date.now(); if (j) take(j); else if (on()) paintHead(); })
      .catch(function (e) { err = String(e); if (on()) paintHead(); });
  }
  function take(j) {
    var first = !B; B = j;
    (B.events || []).forEach(function (e) { if (!seen[e.id]) { seen[e.id] = 1; if (!first) fresh[e.id] = Date.now(); } });
    badge(); if (on()) paint();
  }
  function on() { return P.classList.contains("active"); }
  function badge() {
    var b = doc.getElementById("tabbtn-breakouts"), n = B ? (B.events || []).length : 0;
    if (b) b.setAttribute("data-brk-n", n);
    [].forEach.call(doc.querySelectorAll('[data-gnav="breakouts"]'), function (g) { var s = g.querySelector(".brk-n"); if (!s) { s = doc.createElement("span"); s.className = "brk-n"; g.appendChild(s); } s.textContent = n ? n : ""; });
  }
  function nextRun() { /* the engine runs at :02, :07, … every 5 min, 8:00–17:55 ET on weekdays */
    var t = new Date(), m = t.getUTCMinutes(), k = ((m - 2) % 5 + 5) % 5, d = new Date(t.getTime() + (5 - k) * 60000); d.setUTCSeconds(0); return d; }
  /* which averages are shown: SMA, EMA or both (owner, Nov 17) */
  function SMs() { return V.avg === "ema" ? [] : ["20", "50", "100", "200"]; }
  function EMs() { return V.avg === "sma" ? [] : ["9", "21", "50", "200"]; }
  function avgOk(k) { return !(V.avg === "sma" && /^ema_/.test(k)) && !(V.avg === "ema" && /^ma_/.test(k)); }
  function events() {
    var q = V.q.toLowerCase();
    return (B && B.events || []).filter(function (e) {
      return (V.cls === "all" || e.c === V.cls) && avgOk(e.k) && (V.kind === "all" || KMAP[e.k] === V.kind) && (!q || (e.s + " " + nm(e) + " " + (SCLS[e.s] || "") + " " + e.txt).toLowerCase().indexOf(q) >= 0);
    });
  }
  /* ===== terminal workspace (owner brief, Nov 30 2026): one header, KPI ribbon, one toolbar, the event monitor, Market Pulse ===== */
  V.lim = 150; V.sortE = V.sortE || "t"; V.dirE = V.dirE || -1; V.open = null; V.ks = null; V.ksl = ""; V.flt = null;
  var PREVK = {}, lastPoll = 0;
  function engine() {   /* the engine runs weekdays 8:00–18:00 ET */
    var ep = {}; new Intl.DateTimeFormat("en-US", { timeZone: "America/Toronto", weekday: "short", hour: "numeric", minute: "numeric", hourCycle: "h23" }).formatToParts(new Date()).forEach(function (x) { ep[x.type] = x.value; });
    var em = (+ep.hour) * 60 + (+ep.minute), wk = ep.weekday === "Sat" || ep.weekday === "Sun";
    return { wk: wk, off: wk || em < 480 || em >= 1080, when: wk ? "Monday 8:00 AM ET" : em >= 1080 ? (ep.weekday === "Fri" ? "Monday" : "tomorrow") + " 8:00 AM ET" : "today 8:00 AM ET" };
  }
  /* feed state: the data are ~15-min delayed quotes, so the best state is DELAYED — never LIVE */
  function feed() {
    var E = engine(), age = B ? (Date.now() - Date.parse(B.updated_at)) / 60000 : null;
    if (V.paused) return ["paused", "PAUSED", "stream paused — new events are held"];
    if (err && !B) return ["err", "NO FEED", "fetch failed — retrying"];
    if (err) return ["err", "FEED ERROR", "last fetch failed — retrying every 30 s"];
    if (E.off) return ["idle", "CLOSED", "engine idle — resumes " + E.when];
    if (age != null && age > 12) return ["stale", "STALE", "no new run for " + Math.round(age) + " min"];
    return ["ok", "DELAYED", "connected · quotes ~15 min delayed"];
  }
  function head() {
    var up = B ? Date.parse(B.updated_at) : 0, age = up ? Math.round((Date.now() - up) / 60000) : null, F = feed(), s = Math.max(0, Math.round((nextRun() - Date.now()) / 1000));
    var ps = lastPoll ? Math.round((Date.now() - lastPoll) / 1000) : null;
    return '<div class="brk-hd bt-hd"><span class="bt-t">MARKET BREAKOUTS</span>' +
      (B ? '<span class="bt-m"><b>' + B.items.length + "</b> instruments · <b>" + (B.events || []).length + "</b> events today" + ((B.events || []).length >= 600 ? ' <i title="the engine keeps the latest 600 events">(latest 600)</i>' : "") + "</span>" : '<span class="bt-m">loading…</span>') +
      '<span class="bt-st ' + F[0] + '" title="' + esc(F[2]) + '"><u></u>' + F[1] + "</span>" +
      '<span class="bt-m">' + (B ? esc(String(B.provider).replace(/ \(free\)/, "")) : "") + "</span>" +
      '<span class="bt-sp"></span>' +
      (B ? '<span class="bt-m">last run <b>' + ETS.format(new Date(up)) + " ET</b>" + (age != null ? ' · <b class="' + (age > 12 ? "am" : "") + '">' + age + " min</b> old" : "") + "</span>" : "") +
      (!engine().off && !V.paused ? '<span class="bt-m">next run <b data-brkcd>' + Math.floor(s / 60) + ":" + ("0" + s % 60).slice(-2) + "</b></span>" : "") +
      (ps != null ? '<span class="bt-m" title="time since this page last checked for a new run">checked <b data-brkps>' + ps + "s</b> ago</span>" : "") +
      '<button type="button" class="bt-b u-no' + (V.paused ? " on" : "") + '" data-brkp>' + (V.paused ? "▶ Resume" + (V.snapN != null ? " (" + Math.max(0, events().length - V.snapN) + " new)" : "") : "❚❚ Pause") + "</button>" +
      '<button type="button" class="bt-b u-no" data-brkr title="Check for a new run now">↻ Refresh</button></div>';
  }
  function paintHead() { var h = P.querySelector(".brk-hd"); if (h) h.outerHTML = head(); }
  function seg(attr, list, cur) { return list.map(function (x) { return '<button type="button" class="bt-s u-no" data-' + attr + '="' + x[0] + '" aria-pressed="' + (cur === x[0]) + '">' + x[1] + "</button>"; }).join(""); }
  /* event text: numbers in plain price format (older runs wrote 5.087e+04), levels in mono, the provisional note muted */
  function txt(t) {
    var h = esc(String(t).replace(/-?\d+(?:\.\d+)?e[+-]?\d+/gi, function (n) { return num(+n); }));
    h = h.replace(/\(([−\d.,]+)\)/g, '<b class="brk-lv">$1</b>').replace(/\(prior ([\d.,]+)\)/g, "<small>prior $1</small>");
    return h.replace(/ — provisional until the close/, ' <small class="brk-pv">provisional</small>');
  }
  /* one line per name per minute: several crossings in the same bar read as one event with all its parts */
  function merge(L) {
    var out = [], by = {};
    L.forEach(function (e) { var k = e.s + "|" + String(e.t).slice(0, 16) + "|" + (e.dir > 0 ? 1 : -1); var g = by[k];
      if (!g) { g = by[k] = { id: e.id, t: e.t, s: e.s, n: e.n, c: e.c, k: e.k, dir: e.dir, px: e.px, pct: e.pct, parts: [] }; out.push(g); }
      g.parts.push(e); if (fresh[e.id]) g.id = e.id; });
    out.forEach(function (g) { var ks = {}; g.parts.forEach(function (p) { ks[p.k] = 1; }); g.multi = Object.keys(ks).length > 1;
      g.full = g.parts.length === 1 ? g.parts[0].txt : g.parts.map(function (p) { return p.txt.replace(/ — provisional until the close/, ""); }).join(" · ") + (g.parts.some(function (p) { return /provisional/.test(p.txt); }) ? " — provisional until the close" : "");
      g.txt = g.parts.length === 1 ? g.full : compact(g.parts) || g.full; });
    return out;
  }
  /* several average crossings in one bar on one line: "Closed above its 20D · 50D · 100D SMA, 21D · 50D EMA" (levels: row detail) */
  function compact(P) {
    var R = /^(Closed|Crossed) (above|below) its (\d+)-day (MA|EMA)/, by = {}, ord = [], vb = null, prov = false, ok = true;
    P.forEach(function (p) { var m = R.exec(p.txt); if (!m) { ok = false; return; } var v = m[1] + " " + m[2] + " its "; if (vb && vb !== v) ok = false; vb = v;
      var t = m[4] === "MA" ? "SMA" : "EMA"; if (!by[t]) { by[t] = []; ord.push(t); } if (by[t].indexOf(m[3] + "D") < 0) by[t].push(m[3] + "D"); if (/provisional/.test(p.txt)) prov = true; });
    if (!ok || !vb) return null;
    return vb + ord.map(function (t) { return by[t].join(" · ") + " " + t; }).join(", ") + (prov ? " — provisional until the close" : "");
  }
  function sig(e) { return e.multi ? (e.dir > 0 ? "BREAKOUT ×" : "BREAKDOWN ×") + e.parts.length : (TAG[e.k] || e.k) + (e.parts && e.parts.length > 1 ? " ×" + e.parts.length : ""); }
  var ITEM = {}; function item(s) { return ITEM[s]; }
  function detail(s) {   /* instrument research: its levels against every average, and all of today's events */
    var i = item(s); if (!i) return "";
    var lv = function (lab, v, above) { return v == null ? "" : '<span class="bd-l ' + (above ? "up" : "dn") + '"><em>' + lab + "</em><b>" + num(v) + "</b><i>" + (above ? "▲ " : "▼ ") + (i.last ? ((i.last / v - 1) * 100 >= 0 ? "+" : "−") + Math.abs((i.last / v - 1) * 100).toFixed(2) + "%" : "") + "</i></span>"; };
    var ev = (B.events || []).filter(function (e) { return e.s === s; });
    return '<tr class="bd"><td colspan="6"><div class="bd-w"><div class="bd-h"><b>' + esc(nm(i)) + "</b> <small>" + esc(sub(i)) + "</small>" +
      '<span class="bd-k">last <b>' + num(i.last) + '</b> <b class="' + (i.pct > 0 ? "up" : i.pct < 0 ? "dn" : "") + '">' + sg(i.pct) + "</b>" + (i.hi != null ? " · day range <b>" + num(i.lo) + " – " + num(i.hi) + "</b>" : "") + (i.ts ? " · quote " + ET.format(new Date(i.ts)) + " ET" : "") + "</span>" +
      (root.PRICE_CHART && PRICE_CHART.has && PRICE_CHART.has(KEYC[s]) ? '<button type="button" class="bt-b u-no" data-brkch="' + KEYC[s] + '">Price chart</button>' : "") + "</div>" +
      '<div class="bd-g">' + (V.avg !== "ema" ? ["20", "50", "100", "200"].map(function (n) { return lv(n + "D SMA", i.ma && i.ma[n], i.above && i.above[n]); }).join("") : "") +
      (V.avg !== "sma" ? ["9", "21", "50", "200"].map(function (n) { return lv(n + "D EMA", i.ema && i.ema[n], i.above_ema && i.above_ema[n]); }).join("") : "") + "</div>" +
      '<div class="bd-e">' + ev.length + " event" + (ev.length === 1 ? "" : "s") + " today: " + ev.slice(0, 12).map(function (e) { return '<span class="' + (e.dir > 0 ? "up" : "dn") + '">' + ET.format(new Date(e.t)) + " " + esc(TAG[e.k] || e.k) + "</span>"; }).join(" · ") + (ev.length > 12 ? " …" : "") + "</div></div></td></tr>";
  }
  var KEYC = { "^GSPC": "spx", "^IXIC": "ixic", "^DJI": "dji", "^RUT": "rut", "^VIX": "vix", "CAD=X": "usdcad", "^GSPTSE": "tsx" };
  function row(e) {
    var f = fresh[e.id] && Date.now() - fresh[e.id] < 60000, op = V.open === e.s;
    return '<tr class="be ' + (e.dir > 0 ? "u" : e.dir < 0 ? "d" : "") + (f ? " new" : "") + (op ? " op" : "") + '" data-brko="' + esc(e.s) + '" tabindex="0" title="Open ' + esc(nm(e)) + '">' +
      '<td class="bt-tm">' + ET.format(new Date(e.t)) + "</td>" +
      '<td class="bt-in"><b>' + esc(nm(e)) + "</b><small>" + esc(stk(e) ? e.s : CNAME[e.c] || "") + "</small></td>" +
      '<td><span class="bt-sg ' + (e.dir > 0 ? "u" : "d") + '">' + sig(e) + "</span></td>" +
      '<td class="bt-tx" title="' + esc(e.full || e.txt) + '">' + txt(e.txt) + "</td>" +
      '<td class="r bt-n">' + num(e.px) + '</td><td class="r bt-n ' + (e.pct > 0 ? "up" : e.pct < 0 ? "dn" : "") + '">' + sg(e.pct) + "</td></tr>" + (op ? detail(e.s) : "");
  }
  /* filters: universe, event kind (or an exact signal set from a KPI / pulse click), search, instruments above/below an average */
  function base() { return (B && B.events || []).filter(function (e) { return (V.cls === "all" || e.c === V.cls) && avgOk(e.k); }); }
  function events() {
    var q = V.q.toLowerCase();
    return base().filter(function (e) {
      if (V.ks ? V.ks.indexOf(e.k) < 0 || (V.ksd && e.dir !== V.ksd) || (V.ksq && e.txt.indexOf(V.ksq) < 0) : !(V.kind === "all" || KMAP[e.k] === V.kind)) return false;
      if (V.flt) { var i = item(e.s), m = i && (V.flt.e ? i.above_ema : i.above); if (!m || m[V.flt.n] !== V.flt.v) return false; }
      return !q || (e.s + " " + nm(e) + " " + (SCLS[e.s] || "") + " " + e.txt).toLowerCase().indexOf(q) >= 0;
    });
  }
  function kpis() {
    var E = base(), c = function (ks) { return E.filter(function (e) { return ks.indexOf(e.k) >= 0; }).length; };
    var K = [["dh", "New day highs", ["day_high"], "up"], ["dl", "New day lows", ["day_low"], "dn"], ["wh", "52-week highs", ["w52_high"], "up"], ["wl", "52-week lows", ["w52_low"], "dn"]];
    if (V.avg !== "ema") K.push(["sx", "SMA crossings", ["ma_px"], ""]); if (V.avg !== "sma") K.push(["ex", "EMA crossings", ["ema_px"], ""]);
    K.push(["cb", "Closing breaks", (V.avg !== "ema" ? ["ma_close"] : []).concat(V.avg !== "sma" ? ["ema_close"] : []), ""], ["mx", "MA × MA crosses", (V.avg !== "ema" ? ["ma_cross"] : []).concat(V.avg !== "sma" ? ["ema_cross"] : []), ""]);
    return '<div class="bt-kp" role="group" aria-label="Today\'s counts">' + K.map(function (k) {
      var n = c(k[2]), pk = V.cls + V.avg + k[0], ch = PREVK[pk] != null && PREVK[pk] !== n; PREVK[pk] = n;   /* flash only when new data change a count, not on a filter change */
      return '<button type="button" class="bt-k u-no ' + k[3] + (ch ? " chg" : "") + '" data-brkks="' + k[2].join(",") + '" data-brkkl="' + k[1] + '" aria-pressed="' + (V.ksl === k[1]) + '" title="Show only ' + k[1].toLowerCase() + '"><b>' + n + "</b><span>" + k[1] + "</span></button>"; }).join("") + "</div>";
  }
  function pulse() {
    var S = B.items.filter(function (i) { return (V.cls === "all" || i.c === V.cls); }), E = base();
    var pc = function (n, e) { var h = S.filter(function (i) { var m = e ? i.above_ema : i.above; return m && m[n] != null; }); return h.length ? [Math.round(h.filter(function (i) { return (e ? i.above_ema : i.above)[n]; }).length / h.length * 100), h.length] : null; };
    var br = function (n, e) { var p = pc(n, e); if (!p) return ""; var on = V.flt && V.flt.n === n && !!V.flt.e === e;
      return '<button type="button" class="bp-br u-no' + (on ? " on" : "") + '" data-brkab="' + n + "|" + (e ? 1 : 0) + '" title="Show events for the ' + p[1] + ' names above their ' + n + "-day " + (e ? "EMA" : "SMA") + '"><span>' + n + "D " + (e ? "EMA" : "SMA") + '</span><i><em style="width:' + p[0] + '%"></em></i><b>' + p[0] + "%</b></button>"; };
    var cnt = function (k, d) { return E.filter(function (e) { return e.k === k && (d == null || e.dir === d); }).length; };
    var hi = cnt("day_high") + cnt("w52_high"), lo = cnt("day_low") + cnt("w52_low"), tot = hi + lo;
    var ed = ["9", "21", "50", "200"].map(function (n) { var m = function (d) { return E.filter(function (e) { return e.k === "ema_px" && e.dir === d && e.txt.indexOf(" " + n + "-day EMA") >= 0; }).length; }; return [n, m(1), m(-1)]; });
    var emx = Math.max.apply(null, ed.map(function (x) { return Math.max(x[1], x[2]); }).concat([1]));
    var top = {}; E.filter(function (e) { return e.dir > 0; }).forEach(function (e) { top[e.s] = (top[e.s] || 0) + 1; });
    var TL = Object.keys(top).sort(function (a, b) { return top[b] - top[a]; }).slice(0, 6), NMx = {}; E.forEach(function (e) { NMx[e.s] = nm(e); });
    var act = {}; E.forEach(function (e) { act[e.k] = (act[e.k] || 0) + 1; }); var AL = Object.keys(act).sort(function (a, b) { return act[b] - act[a]; }).slice(0, 6);
    var amx = AL.length ? act[AL[0]] : 1;
    return '<aside class="bt-pu"><div class="bp-h">MARKET PULSE <small>' + esc(V.cls === "all" ? "all instruments" : (CLS.filter(function (c) { return c[0] === V.cls; })[0] || [0, ""])[1]) + " · now</small></div>" +
      '<div class="bp-s"><div class="bp-t">Breadth · share above average</div>' + (V.avg !== "ema" ? br("20", false) + br("50", false) + br("200", false) : "") + (V.avg !== "sma" ? br("21", true) + br("50", true) + br("200", true) : "") + "</div>" +
      '<div class="bp-s"><div class="bp-t">New highs vs new lows</div><button type="button" class="bp-hl u-no" data-brkks="day_high,w52_high" data-brkkl="New highs" title="Show new highs"><b class="up">' + hi + '</b><span>highs</span></button><button type="button" class="bp-hl u-no" data-brkks="day_low,w52_low" data-brkkl="New lows" title="Show new lows"><b class="dn">' + lo + "</b><span>lows</span></button>" +
        '<div class="bp-rt"><em class="up" style="width:' + (tot ? hi / tot * 100 : 50) + '%"></em><em class="dn" style="width:' + (tot ? lo / tot * 100 : 50) + '%"></em></div></div>' +
      (V.avg !== "sma" ? '<div class="bp-s"><div class="bp-t">EMA crossings · up / down</div>' + ed.map(function (x) { return '<button type="button" class="bp-ed u-no" data-brkks="ema_px" data-brkkq=" ' + x[0] + '-day EMA" data-brkkl="' + x[0] + 'D EMA crossings" title="Show ' + x[0] + '-day EMA crossings"><span>' + x[0] + 'D</span><i class="l"><em style="width:' + (x[2] / emx * 100) + '%"></em></i><b class="dn">' + x[2] + '</b><b class="up">' + x[1] + '</b><i class="r"><em style="width:' + (x[1] / emx * 100) + '%"></em></i></button>'; }).join("") + "</div>" : "") +
      '<div class="bp-s"><div class="bp-t">Top breakout instruments</div>' + (TL.length ? TL.map(function (s) { return '<button type="button" class="bp-ti u-no" data-brkq="' + esc(s) + '"><span>' + esc(NMx[s] || s) + "</span><b>" + top[s] + "</b></button>"; }).join("") : '<p class="bp-no">none yet today</p>') + "</div>" +
      '<div class="bp-s"><div class="bp-t">Most active signals</div>' + AL.map(function (k) { return '<button type="button" class="bp-ti u-no" data-brkks="' + k + '" data-brkkl="' + esc(TAG[k] || k) + '"><span>' + esc(TAG[k] || k) + '</span><i><em style="width:' + (act[k] / amx * 100) + '%"></em></i><b>' + act[k] + "</b></button>"; }).join("") + "</div></aside>";
  }
  function score(i) { var SM = SMs(), EM = EMs(); var a = SM.map(function (n) { return i.above && i.above[n]; }).concat(EM.map(function (n) { return i.above_ema && i.above_ema[n]; })).filter(function (x) { return x != null; }); return a.length ? a.filter(Boolean).length / a.length : null; }
  function verdict(i) {
    var sc = score(i); if (sc == null) return ["—", ""];
    var e = V.avg === "sma" ? { "9": (i.ma || {})["20"], "21": (i.ma || {})["50"], "50": (i.ma || {})["100"] } : i.ema || {}, sU = e["9"] != null && e["21"] != null && e["50"] != null && e["9"] > e["21"] && e["21"] > e["50"], sD = e["9"] != null && e["21"] != null && e["50"] != null && e["9"] < e["21"] && e["21"] < e["50"];
    if (sc === 1 && sU) return ["Strong uptrend", "bull2"]; if (sc === 0 && sD) return ["Strong downtrend", "bear2"];
    if (sc >= 0.75) return ["Bullish", "bull"]; if (sc <= 0.25) return ["Bearish", "bear"];
    return [(i.above_ema && i.above_ema["200"] ? "Mixed · above 200 EMA" : i.above_ema && i.above_ema["200"] === false ? "Mixed · below 200 EMA" : "Mixed"), "mix"];
  }
  function cell(lv, last) {
    if (lv == null) return '<td class="na">—</td>';
    var d = (last / lv - 1) * 100, up = last > lv;
    return '<td class="' + (up ? "up" : "dn") + '" title="Average ' + num(lv) + " · price " + (up ? "above" : "below") + " by " + Math.abs(d).toFixed(2) + '%"><b>' + (up ? "▲" : "▼") + " " + num(lv) + "</b><i>" + (d >= 0 ? "+" : "−") + Math.abs(d).toFixed(1) + "%</i></td>";
  }
  function statusView() {
    var q = V.q.toLowerCase(), L = (B.items || []).filter(function (i) { return (V.cls === "all" || i.c === V.cls) && (!q || (i.s + " " + nm(i) + " " + (SCLS[i.s] || "")).toLowerCase().indexOf(q) >= 0); });
    var key = { name: function (i) { return nm(i) + " " + i.s; }, pct: function (i) { return i.pct == null ? -1e9 : i.pct; }, score: function (i) { var x = score(i); return x == null ? -1 : x; } };
    L.sort(function (a, b) { var A = key[V.sort](a), B2 = key[V.sort](b); return (A > B2 ? 1 : A < B2 ? -1 : 0) * V.dir; });
    var th = function (k, t) { return '<th><button type="button" data-brks="' + k + '">' + t + (V.sort === k ? (V.dir < 0 ? " ▼" : " ▲") : "") + "</button></th>"; };
    var SM = SMs(), EM = EMs(), N = SM.length + EM.length;
    return '<div class="brk-stw"><table class="brk-st no-tx no-nf"><thead><tr class="grp"><th colspan="3"></th>' + (SM.length ? '<th colspan="4">Simple moving averages (SMA)</th>' : "") + (EM.length ? '<th colspan="4">Exponential moving averages (EMA)</th>' : "") + "<th></th></tr><tr>" +
      th("name", "Name") + "<th>Last</th>" + th("pct", "Chg") + SM.map(function (n) { return "<th>" + n + "-day</th>"; }).join("") + EM.map(function (n) { return "<th>" + n + "-day</th>"; }).join("") + th("score", "Trend") + "</tr></thead><tbody>" +
      L.map(function (i) { var v = verdict(i), sc = score(i);
        return '<tr><th><b>' + esc(nm(i)) + "</b><small>" + esc(sub(i)) + "</small></th><td>" + num(i.last) + '</td><td class="' + (i.pct > 0 ? "up" : i.pct < 0 ? "dn" : "") + '">' + sg(i.pct) + "</td>" +
          SM.map(function (n) { return cell(i.ma && i.ma[n], i.last); }).join("") + EM.map(function (n) { return cell(i.ema && i.ema[n], i.last); }).join("") +
          '<td class="vd ' + v[1] + '"><b>' + v[0] + "</b>" + (sc != null ? "<i>above " + Math.round(sc * N) + " of " + N + "</i>" : "") + "</td></tr>"; }).join("") + "</tbody></table></div>" +
      '<p class="brk-note">▲ = price above that average, ▼ = below; the level and the distance from the latest price are shown. Averages use completed daily closes; the price is the latest delayed quote. Trend (on the averages shown): strong uptrend = above every one with the short averages stacked (9 &gt; 21 &gt; 50 EMA, or 20 &gt; 50 &gt; 100 SMA); bullish = above at least 3 in 4; bearish = above 1 in 4 or fewer. EMA weights recent closes more (factor 2/(n+1)), so it turns sooner than the SMA of the same length.</p>';
  }
  function table(L) {
    var M = merge(L), key = { t: function (e) { return e.t; }, n: function (e) { return nm(e); }, g: function (e) { return sig(e); }, px: function (e) { return e.px == null ? -1e18 : e.px; }, pct: function (e) { return e.pct == null ? -1e9 : e.pct; } };
    M.sort(function (a, b) { var A = key[V.sortE](a), C = key[V.sortE](b); return (A > C ? 1 : A < C ? -1 : 0) * V.dirE; });
    var th = function (k, t, r) { return '<th class="' + (r ? "r" : "") + '"><button type="button" class="u-no" data-brkse="' + k + '">' + t + (V.sortE === k ? (V.dirE < 0 ? " ▾" : " ▴") : "") + "</button></th>"; };
    var shown = M.slice(0, V.lim);
    return '<div class="bt-tw"><table class="bt-tb no-tx no-nf"><colgroup><col style="width:78px"><col style="width:22%"><col style="width:128px"><col><col style="width:104px"><col style="width:78px"></colgroup><thead><tr>' + th("t", "Time ET") + th("n", "Instrument") + th("g", "Signal") + "<th>Trigger / description</th>" + th("px", "Last", 1) + th("pct", "Chg %", 1) + "</tr></thead><tbody>" +
      (shown.length ? shown.map(row).join("") : '<tr><td colspan="6" class="brk-none">No events match these filters yet today. The stream fills as the session trades.</td></tr>') + "</tbody></table></div>" +
      '<div class="bt-ft"><span>' + shown.length + " of " + M.length + " lines (" + L.length + " events)</span>" + (M.length > V.lim ? '<button type="button" class="bt-b u-no" data-brkmore>Show ' + Math.min(150, M.length - V.lim) + " more</button>" : "") + "</div>";
  }
  function paint() {
    if (!B) { P.innerHTML = head() + '<p class="brk-none">Loading the breakout stream…</p>'; return; }
    ITEM = {}; B.items.forEach(function (i) { ITEM[i.s] = i; });
    var L = V.paused ? (V.snap || []) : events(), sc = P.querySelector(".bt-tw"), st = sc ? sc.scrollTop : 0;
    var chip = (V.ksl ? '<button type="button" class="bt-ch u-no" data-brkclr="ks">' + esc(V.ksl) + " ×</button>" : "") + (V.flt ? '<button type="button" class="bt-ch u-no" data-brkclr="flt">Above ' + V.flt.n + "D " + (V.flt.e ? "EMA" : "SMA") + " ×</button>" : "") + (V.q ? '<button type="button" class="bt-ch u-no" data-brkclr="q">“' + esc(V.q) + '” ×</button>' : "");
    P.innerHTML = head() + kpis() +
      '<div class="brk-bar bt-tl"><span class="bt-g" role="group" aria-label="Universe">' + seg("brkc", CLS, V.cls) + "</span>" +
      (V.view === "stream" ? '<span class="bt-g" role="group" aria-label="Events">' + seg("brkk", KIND.filter(function (k) { return !(V.avg === "sma" && k[0] === "ema") && !(V.avg === "ema" && k[0] === "ma"); }), V.ks ? "" : V.kind) + "</span>" : "") +
      '<input type="search" class="bt-q" placeholder="Search company, symbol or event…" value="' + esc(V.q) + '" data-brkqi aria-label="Search">' +
      '<span class="bt-g" role="group" aria-label="Averages">' + seg("brka", [["sma", "SMA"], ["ema", "EMA"], ["both", "Both"]], V.avg) + "</span>" +
      '<span class="bt-g" role="group" aria-label="View">' + seg("brkv", [["stream", "Events"], ["status", "Price vs averages"]], V.view) + "</span>" + (chip ? '<span class="bt-chs">' + chip + "</span>" : "") + "</div>" +
      (V.view === "status" ? statusView() :
      '<div class="brk-lay bt-ly"><section class="brk-main">' + table(L) +
      '<p class="brk-note">Times are the 5-minute bar that produced the event (ET). Day high/low: the first 15 minutes set the range, then at most one event per name per 30 minutes. Intraday MA crossings are provisional; “Closed above/below” and MA × MA crosses use the completed daily close. ' +
      "Prices: " + esc(B.provider) + " · universe: watchlist, North American indexes, currencies and " + esc(B.universe_src) + (B.counts && B.counts.missing && B.counts.missing.length ? " · not returned this run: " + esc(B.counts.missing.join(", ")) : "") + ". Click a row for the instrument's levels.</p></section>" + pulse() + "</div>");
    var sc2 = P.querySelector(".bt-tw"); if (sc2 && st) sc2.scrollTop = st;
  }
  doc.addEventListener("click", function (ev) {
    var t = ev.target.closest && ev.target.closest("[data-brkc],[data-brkk],[data-brkp],[data-brkq],[data-brkv],[data-brks],[data-brka],[data-brkr],[data-brkks],[data-brkab],[data-brkse],[data-brkmore],[data-brkclr],[data-brkch],[data-brko]"); if (!t || !P.contains(t)) return;
    if (t.hasAttribute("data-brkr")) { poll(true); lastPoll = Date.now(); paintHead(); return; }
    if (t.hasAttribute("data-brkch")) { if (root.PRICE_CHART) PRICE_CHART.open(t.getAttribute("data-brkch")); return; }
    if (t.hasAttribute("data-brko")) { if (ev.target.closest(".bd")) return; var s = t.getAttribute("data-brko"); V.open = V.open === s ? null : s; }
    else if (t.hasAttribute("data-brka")) { V.avg = t.getAttribute("data-brka"); if ((V.avg === "sma" && V.kind === "ema") || (V.avg === "ema" && V.kind === "ma")) V.kind = "all"; V.ks = null; V.ksl = ""; V.flt = null; save(); }
    else if (t.hasAttribute("data-brkv")) { V.view = t.getAttribute("data-brkv"); save(); }
    else if (t.hasAttribute("data-brks")) { var k = t.getAttribute("data-brks"); if (V.sort === k) V.dir = -V.dir; else { V.sort = k; V.dir = k === "name" ? 1 : -1; } }
    else if (t.hasAttribute("data-brkse")) { var k2 = t.getAttribute("data-brkse"); if (V.sortE === k2) V.dirE = -V.dirE; else { V.sortE = k2; V.dirE = k2 === "n" || k2 === "g" ? 1 : -1; } }
    else if (t.hasAttribute("data-brkc")) { V.cls = t.getAttribute("data-brkc"); V.lim = 150; save(); }
    else if (t.hasAttribute("data-brkk")) { V.kind = t.getAttribute("data-brkk"); V.ks = null; V.ksl = ""; V.lim = 150; save(); }
    else if (t.hasAttribute("data-brkks")) { var l = t.getAttribute("data-brkkl"); if (V.ksl === l) { V.ks = null; V.ksl = ""; } else { V.ks = t.getAttribute("data-brkks").split(","); V.ksl = l; V.ksq = t.getAttribute("data-brkkq") || ""; V.ksd = 0; } V.view = "stream"; V.lim = 150; }
    else if (t.hasAttribute("data-brkab")) { var a = t.getAttribute("data-brkab").split("|"); V.flt = V.flt && V.flt.n === a[0] && !!V.flt.e === (a[1] === "1") ? null : { n: a[0], e: a[1] === "1", v: true }; V.view = "stream"; V.lim = 150; }
    else if (t.hasAttribute("data-brkclr")) { var w = t.getAttribute("data-brkclr"); if (w === "ks") { V.ks = null; V.ksl = ""; } else if (w === "flt") V.flt = null; else V.q = ""; }
    else if (t.hasAttribute("data-brkmore")) { V.lim += 150; }
    else if (t.hasAttribute("data-brkq")) { V.q = t.getAttribute("data-brkq"); V.view = "stream"; }
    else if (t.hasAttribute("data-brkp")) { V.paused = !V.paused; if (V.paused) { V.snap = events(); V.snapN = V.snap.length; } else V.snapN = null; }
    if (V.paused && !t.hasAttribute("data-brkp")) { V.snap = events(); V.snapN = V.snap.length; }
    paint();
  });
  doc.addEventListener("keydown", function (ev) { var r = ev.key === "Enter" && ev.target.closest && ev.target.closest("tr[data-brko]"); if (r && P.contains(r)) { ev.preventDefault(); r.click(); } });
  doc.addEventListener("input", function (ev) { if (ev.target.hasAttribute && ev.target.hasAttribute("data-brkqi")) { V.q = ev.target.value; V.lim = 150; var pos = ev.target.selectionStart; paint(); var i = P.querySelector("[data-brkqi]"); if (i) { i.focus(); try { i.setSelectionRange(pos, pos); } catch (e) {} } } });
  setInterval(function () { if (root.DESK_LOCKED) return; if (Date.now() - lastTry >= 30000) lastPoll = Date.now(); poll(); if (!on()) return;
    var c = P.querySelector("[data-brkcd]"); if (c) { var s = Math.max(0, Math.round((nextRun() - Date.now()) / 1000)); c.textContent = Math.floor(s / 60) + ":" + ("0" + s % 60).slice(-2); }
    var q = P.querySelector("[data-brkps]"); if (q && lastPoll) q.textContent = Math.round((Date.now() - lastPoll) / 1000) + "s"; }, 1000);
  setInterval(function () { if (on() && B && Object.keys(fresh).length) { var n = Date.now(), any = false; Object.keys(fresh).forEach(function (k) { if (n - fresh[k] > 60000) { delete fresh[k]; any = true; } }); if (any && !V.paused) paint(); } }, 15000);
  if (root.MutationObserver) new MutationObserver(function () { if (on() && !P.querySelector(".brk-hd")) paint(); }).observe(P, { attributes: true, attributeFilter: ["class"] });
  poll(true); lastPoll = Date.now();
  var css = doc.createElement("style");
  css.textContent =
    "#panel-breakouts{--bk:#0b0d10;--bl:#1c2128;--bl2:#262c35;--bt:#e6ebf1;--bm:#8b96a5;--bu:#3fb97f;--bd:#e0655f;--ba:#e8b93d;--bc:#38b6c9;background:var(--bk);color:var(--bt);font-family:'IBM Plex Sans',system-ui,sans-serif;border:1px solid var(--bl);border-radius:4px;padding:0 0 10px}" +
    ".bt-hd{display:flex;flex-wrap:wrap;align-items:center;gap:6px 14px;padding:9px 12px;border-bottom:1px solid var(--bl);background:#0e1115}" +
    ".bt-t{font:700 13px 'IBM Plex Mono',monospace;letter-spacing:.14em;color:#fff}.bt-sp{flex:1}" +
    ".bt-m{font:12px 'IBM Plex Sans',sans-serif;color:var(--bm);white-space:nowrap}.bt-m b{font:600 12px 'IBM Plex Mono',monospace;color:var(--bt)}.bt-m b.am{color:var(--ba)}.bt-m i{font-style:normal;color:#5d6876}" +
    ".bt-st{display:inline-flex;align-items:center;gap:6px;font:700 10.5px 'IBM Plex Mono',monospace;letter-spacing:.1em;border:1px solid;border-radius:3px;padding:2px 7px}" +
    ".bt-st u{width:7px;height:7px;border-radius:50%;background:currentColor}.bt-st.ok{color:var(--ba)}.bt-st.ok u{animation:btP 1.6s ease-in-out infinite}.bt-st.paused{color:var(--bc)}.bt-st.idle{color:var(--bm)}.bt-st.stale{color:var(--ba);border-style:dashed}.bt-st.err{color:var(--bd)}" +
    "@keyframes btP{0%,100%{box-shadow:0 0 0 0 rgba(232,185,61,.55)}50%{box-shadow:0 0 0 4px rgba(232,185,61,0)}}" +
    ".bt-b{appearance:none;font:600 11.5px 'IBM Plex Mono',monospace;color:var(--bt);background:transparent;border:1px solid var(--bl2);border-radius:3px;padding:4px 10px;cursor:pointer;white-space:nowrap}.bt-b:hover{border-color:#4a5462}.bt-b.on{color:var(--bc);border-color:var(--bc)}" +
    /* KPI ribbon */
    ".bt-kp{display:grid;grid-template-columns:repeat(auto-fit,minmax(118px,1fr));border-bottom:1px solid var(--bl)}" +
    ".bt-k{appearance:none;display:flex;flex-direction:column;align-items:flex-start;gap:1px;padding:9px 12px 8px;background:transparent;border:0;border-right:1px solid var(--bl);color:var(--bt);cursor:pointer;text-align:left;font:inherit}" +
    ".bt-k:last-child{border-right:0}.bt-k:hover{background:#11151a}.bt-k[aria-pressed=true]{background:#121820;box-shadow:inset 0 -2px 0 var(--bc)}" +
    ".bt-k b{font:600 26px/1.05 'IBM Plex Mono',monospace;font-variant-numeric:tabular-nums}.bt-k span{font:500 11px 'IBM Plex Sans',sans-serif;color:var(--bm);letter-spacing:.02em}.bt-k.up b{color:var(--bu)}.bt-k.dn b{color:var(--bd)}" +
    ".bt-k.chg b{animation:btF 1.8s ease-out}@keyframes btF{0%{background:rgba(232,185,61,.35)}100%{background:transparent}}" +
    /* toolbar */
    ".bt-tl{display:flex;flex-wrap:wrap;align-items:center;gap:8px 10px;margin:0;padding:8px 12px;border-bottom:1px solid var(--bl)}" +
    ".bt-g{display:inline-flex;border:1px solid var(--bl2);border-radius:3px;overflow:hidden}.bt-s{appearance:none;font:500 12px 'IBM Plex Sans',sans-serif;color:var(--bm);background:transparent;border:0;border-right:1px solid var(--bl2);padding:5px 10px;cursor:pointer;white-space:nowrap}.bt-s:last-child{border-right:0}" +
    ".bt-s:hover{color:var(--bt);background:#12161c}.bt-s[aria-pressed=true]{color:#fff;background:#18202a;box-shadow:inset 0 -2px 0 var(--bc)}" +
    ".bt-q{flex:1 1 200px;min-width:150px;background:#07090b;border:1px solid var(--bl2);border-radius:3px;color:var(--bt);padding:5px 9px;font:12.5px 'IBM Plex Sans',sans-serif}.bt-q:focus{outline:1px solid var(--bc);border-color:var(--bc)}" +
    ".bt-chs{display:inline-flex;flex-wrap:wrap;gap:6px}.bt-ch{appearance:none;font:600 11px 'IBM Plex Mono',monospace;color:var(--bc);background:rgba(56,182,201,.08);border:1px solid rgba(56,182,201,.45);border-radius:3px;padding:3px 8px;cursor:pointer}" +
    /* layout */
    ".bt-ly{display:grid;grid-template-columns:minmax(0,77fr) minmax(260px,23fr);gap:0}.bt-ly .brk-main{min-width:0;border-right:1px solid var(--bl)}" +
    ".bt-tw{max-height:calc(100vh - 300px);min-height:420px;overflow:auto}" +
    ".bt-tb{width:100%;border-collapse:collapse;font-size:12.5px;table-layout:fixed}#panel-breakouts .bt-tb td{text-align:left;font-family:'IBM Plex Sans',sans-serif;white-space:normal;overflow:hidden}#panel-breakouts .bt-tb td.r{text-align:right}#panel-breakouts .bt-tb td.bt-n,#panel-breakouts .bt-tb td.bt-tm{font-family:'IBM Plex Mono',monospace;white-space:nowrap}#panel-breakouts .bt-tb td.bt-in{white-space:nowrap;text-overflow:ellipsis}#panel-breakouts .bt-tb td.bt-tx{white-space:nowrap;text-overflow:ellipsis}" +
    ".bt-tb thead th{position:sticky;top:0;z-index:1;background:#0e1115;border-bottom:1px solid var(--bl2);padding:0;text-align:left;font:600 10.5px 'IBM Plex Sans',sans-serif;letter-spacing:.06em;text-transform:uppercase;color:var(--bm);white-space:nowrap}" +
    ".bt-tb thead th button{appearance:none;all:unset;display:block;cursor:pointer;padding:7px 10px}.bt-tb thead th>button:hover{color:var(--bt)}.bt-tb thead th:not(:has(button)){padding:7px 10px}.bt-tb th.r,.bt-tb td.r{text-align:right}" +
    ".bt-tb tbody td{padding:5px 10px;border-bottom:1px solid #14181e;vertical-align:middle}" +
    ".be{cursor:pointer}.be:hover td{background:#10151b}.be:focus-visible{outline:1px solid var(--bc);outline-offset:-1px}.be.op td{background:#121a22}" +
    ".be td:first-child{box-shadow:inset 2px 0 0 transparent}.be.u td:first-child{box-shadow:inset 2px 0 0 var(--bu)}.be.d td:first-child{box-shadow:inset 2px 0 0 var(--bd)}" +
    ".be.new td{animation:btF 2.5s ease-out}" +
    ".bt-tm{font:12px 'IBM Plex Mono',monospace;color:var(--bm);white-space:nowrap;font-variant-numeric:tabular-nums}" +
    ".bt-in{white-space:nowrap;max-width:220px;overflow:hidden;text-overflow:ellipsis}.bt-in b{font-weight:600;color:#fff}.bt-in small{font:11px 'IBM Plex Mono',monospace;color:#6b7684;margin-left:7px}" +
    ".bt-sg{display:inline-block;font:700 10px/1.5 'IBM Plex Mono',monospace;letter-spacing:.04em;padding:0 6px;border-radius:2px;border:1px solid;white-space:nowrap}.bt-sg.u{color:var(--bu);border-color:rgba(63,185,127,.5);background:rgba(63,185,127,.08)}.bt-sg.d{color:var(--bd);border-color:rgba(224,101,95,.5);background:rgba(224,101,95,.08)}" +
    ".bt-tx{color:#c3ccd7;min-width:0}.bt-tx .brk-lv{font:500 12px 'IBM Plex Mono',monospace;color:#fff;margin:0 2px}.bt-tx small{color:#6b7684;font-size:11px;margin-left:4px}.bt-tx .brk-pv{border:1px solid var(--bl2);border-radius:2px;padding:0 4px;font:10px 'IBM Plex Mono',monospace;letter-spacing:.03em}" +
    ".bt-n{font:500 12.5px 'IBM Plex Mono',monospace;font-variant-numeric:tabular-nums;white-space:nowrap;color:var(--bt)}#panel-breakouts .up{color:var(--bu)}#panel-breakouts .dn{color:var(--bd)}" +
    ".bt-ft{display:flex;align-items:center;gap:12px;padding:7px 12px;border-top:1px solid var(--bl);font:11.5px 'IBM Plex Mono',monospace;color:var(--bm)}" +
    ".brk-none{color:var(--bm);padding:16px 12px;font-size:13px}.brk-note{font-size:11px;color:#6b7684;line-height:1.5;margin:8px 12px}" +
    /* instrument detail */
    ".bd td{padding:0!important;background:#0d1217;border-bottom:1px solid var(--bl2)}.bd-w{padding:10px 14px 12px;border-left:2px solid var(--bc)}" +
    ".bd-h{display:flex;flex-wrap:wrap;align-items:center;gap:6px 14px;margin-bottom:8px}.bd-h>b{font-size:14px;color:#fff}.bd-h small{font:11px 'IBM Plex Mono',monospace;color:var(--bm)}.bd-k{font:12px 'IBM Plex Mono',monospace;color:var(--bm)}.bd-k b{color:var(--bt);font-weight:500}" +
    ".bd-g{display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:4px 8px;margin-bottom:8px}.bd-l{display:grid;grid-template-columns:auto 1fr;gap:0 8px;padding:4px 8px;border:1px solid var(--bl);border-radius:3px;font:12px 'IBM Plex Mono',monospace}" +
    ".bd-l em{font:600 10px 'IBM Plex Sans',sans-serif;font-style:normal;color:var(--bm);text-transform:uppercase;letter-spacing:.05em;grid-column:1/3}.bd-l b{font-weight:500;color:var(--bt)}.bd-l i{font-style:normal;text-align:right}" +
    ".bd-e{font:11.5px 'IBM Plex Mono',monospace;color:var(--bm);line-height:1.6}" +
    /* market pulse */
    ".bt-pu{padding:10px 12px;display:flex;flex-direction:column;gap:0;min-width:0}.bp-h{font:700 11.5px 'IBM Plex Mono',monospace;letter-spacing:.14em;color:#fff;padding-bottom:8px;border-bottom:1px solid var(--bl)}.bp-h small{font:500 10.5px 'IBM Plex Sans',sans-serif;letter-spacing:0;color:var(--bm);margin-left:6px}" +
    ".bp-s{padding:9px 0;border-bottom:1px solid var(--bl)}.bp-s:last-child{border-bottom:0}.bp-t{font:600 10.5px 'IBM Plex Sans',sans-serif;letter-spacing:.06em;text-transform:uppercase;color:var(--bm);margin-bottom:6px}" +
    ".bp-br,.bp-ti,.bp-ed{appearance:none;display:grid;align-items:center;gap:8px;width:100%;background:transparent;border:0;border-radius:2px;padding:3px 4px;color:var(--bt);cursor:pointer;text-align:left;font:inherit}.bp-br:hover,.bp-ti:hover,.bp-ed:hover,.bp-hl:hover{background:#11161c}.bp-br.on{background:#121a22;box-shadow:inset 2px 0 0 var(--bc)}" +
    ".bp-br{grid-template-columns:62px minmax(0,1fr) 38px}.bp-br span,.bp-ed span{font:500 11.5px 'IBM Plex Mono',monospace;color:var(--bm)}.bp-br i,.bp-ti i,.bp-ed i{height:6px;background:#151a20;border-radius:1px;overflow:hidden}.bp-br em,.bp-ti em{display:block;height:100%;background:var(--bc)}" +
    ".bp-br b,.bp-ti b,.bp-ed b{font:600 12px 'IBM Plex Mono',monospace;text-align:right;font-variant-numeric:tabular-nums}" +
    ".bp-hl{appearance:none;display:inline-flex;align-items:baseline;gap:6px;background:transparent;border:0;padding:2px 10px 2px 4px;cursor:pointer;color:var(--bt);font:inherit}.bp-hl b{font:600 22px 'IBM Plex Mono',monospace}.bp-hl span{font-size:11px;color:var(--bm)}" +
    ".bp-rt{display:flex;height:6px;margin-top:6px;border-radius:1px;overflow:hidden;background:#151a20}.bp-rt em.up{background:var(--bu)}.bp-rt em.dn{background:var(--bd)}" +
    ".bp-ed{grid-template-columns:30px minmax(0,1fr) 28px 28px minmax(0,1fr)}.bp-ed i.l{direction:rtl}.bp-ed i.l em{display:block;height:100%;background:var(--bd)}.bp-ed i.r em{display:block;height:100%;background:var(--bu)}" +
    ".bp-ti{grid-template-columns:minmax(0,1fr) auto}.bp-ti:has(i){grid-template-columns:minmax(0,1.2fr) minmax(0,1fr) 34px}.bp-ti span{font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.bp-no{font-size:12px;color:var(--bm);margin:0}" +
    ".brk-n{margin-left:6px;font:700 10px 'IBM Plex Mono',monospace;color:#000;background:#d9b46a;border-radius:8px;padding:0 5px}.brk-n:empty{display:none}" +
    /* price vs averages view */
    ".brk-stw{overflow:auto;max-height:calc(100vh - 300px)}.brk-st{border-collapse:collapse;width:100%;font:12px 'IBM Plex Mono',monospace}" +
    ".brk-st th,.brk-st td{padding:5px 8px;border-bottom:1px solid #14181e;text-align:right;white-space:nowrap}.brk-st thead th{position:sticky;top:0;background:#0e1115;color:var(--bm);font-weight:500;font-size:10.5px;text-transform:uppercase;letter-spacing:.04em}.brk-st thead tr:first-child th{top:0}.brk-st thead tr:last-child th{top:25px}" +
    ".brk-st thead tr:last-child th:first-child{text-align:left}.brk-st thead tr.grp th{color:var(--ba);text-align:center;border-bottom:1px solid var(--bl)}.brk-st thead button{all:unset;cursor:pointer}.brk-st thead button:hover{color:#fff}" +
    ".brk-st tbody th{text-align:left;font-family:'IBM Plex Sans',sans-serif}.brk-st tbody th b{color:#fff;font-weight:600;margin-right:6px}.brk-st tbody th small{color:#6b7684;font-size:10.5px}" +
    ".brk-st td b{font-weight:500}.brk-st td i{display:block;font-style:normal;font-size:10.5px;opacity:.75}.brk-st td.up{color:var(--bu)}.brk-st td.dn{color:var(--bd)}.brk-st td.na{color:#444}" +
    ".brk-st td.vd{text-align:left}.brk-st td.vd i{color:var(--bm)}.vd.bull,.vd.bull2{color:var(--bu)}.vd.bear,.vd.bear2{color:var(--bd)}.vd.mix{color:var(--ba)}.vd.bull2 b,.vd.bear2 b{font-weight:700}" +
    "@media (max-width:1180px){.bt-ly{grid-template-columns:1fr}.bt-ly .brk-main{border-right:0;border-bottom:1px solid var(--bl)}.bt-pu{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:0 16px}.bp-h{grid-column:1/-1}.bp-s{border-bottom:0}.bt-tw{max-height:70vh}}" +
    "@media (max-width:760px){.bt-kp{grid-template-columns:repeat(4,minmax(0,1fr))}.bt-k{border-bottom:1px solid var(--bl)}.bt-k b{font-size:20px}.bt-tl .bt-g{max-width:100%;overflow-x:auto}" +
      ".bt-tb thead{display:none}.bt-tb,.bt-tb tbody{display:block}.be{display:grid;grid-template-columns:66px minmax(0,1fr) auto;grid-template-areas:'t n p' 't s c' 't x x';border-bottom:1px solid #14181e}" +
      ".be td{display:block!important;border:0!important;padding:2px 8px!important;width:auto!important;text-align:left!important}.be td.r{text-align:right!important}.be td.bt-tm{font-size:11px!important;overflow:visible!important}.be td.bt-tx{white-space:normal!important}.be td:nth-child(1){grid-area:t;padding-top:6px!important}.be td:nth-child(2){grid-area:n;padding-top:6px!important}.be td:nth-child(3){grid-area:s}.be td:nth-child(4){grid-area:x;padding-bottom:6px!important}.be td:nth-child(5){grid-area:p;padding-top:6px!important}.be td:nth-child(6){grid-area:c}.bd{display:block}.bd td{display:block}}" +
    "@media (max-width:480px){.bt-kp{grid-template-columns:repeat(2,minmax(0,1fr))}.bt-m{white-space:normal}}";
  doc.head.appendChild(css);
  root.BREAKOUTS = { poll: poll, data: function () { return B; }, name: nm, repaint: function () { if (!V.paused) paint(); } };
})(window);
/* "Open Breakouts →" buttons elsewhere on the desk */
document.addEventListener("click", function (ev) { var b = ev.target.closest && ev.target.closest("[data-gnav-go]"); if (!b) return; var g = document.querySelector('[data-gnav="' + b.getAttribute("data-gnav-go") + '"]'); if (g) g.click(); });

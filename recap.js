/* recap.js — (owner, Nov 22 2026)
   1) BREAKING BANNER: any feed item the rail marks breaking (macro print, central-bank decision/minutes, desk alert, market-moving
      announcement) shows as a red bar under the status strip on every tab for 1 hour after it happened. Dismissible; several rotate.
   2) AUDIO RECAP: "🔊 Recap" at the right of the top menu. Every time a section's data refreshes, a one-line change note is kept
      (prices that moved, new feed items, new intel). Play speaks: market prices now, what broke today, agri intelligence, what
      changed since the last recap, and what is coming next. Only numbers the desk actually holds are spoken; missing ones are skipped. */
(function () {
  "use strict";
  var doc = document, BAN_MS = 3600e3, LOGK = "desk.recap.log", HIDEK = "desk.brk.hidden", RATEK = "desk.recap.rate";
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function ls(k, d) { try { var v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function hm(t) { return new Date(t).toLocaleTimeString("en-US", { timeZone: "America/Toronto", hour: "numeric", minute: "2-digit" }); }
  function dayKey(t) { return new Date(t).toLocaleDateString("en-CA", { timeZone: "America/Toronto" }); }
  function plain(h) { var d = doc.createElement("div"); d.innerHTML = h || ""; return (d.textContent || "").replace(/\s+/g, " ").trim(); }

  /* ---------- feed access ---------- */
  function feed() { try { return (window.EVENTS && EVENTS._feed && EVENTS._feed()) || []; } catch (e) { return []; } }
  function isBreaking(m) { try { return !!(window.FEEDRAIL && FEEDRAIL.breaking && FEEDRAIL.breaking(m)); } catch (e) { return false; } }
  function info(m) {
    try { if (window.FEEDRAIL && FEEDRAIL.itemOf) return FEEDRAIL.itemOf(m); } catch (e) {}
    var d = doc.createElement("div"); d.innerHTML = m.h || ""; var a = d.querySelector("a[href^='http']");
    return { src: "", txt: plain(m.h), url: a ? a.getAttribute("href") : "" };
  }
  function intel(hours) {
    var D = window.INTEL && INTEL._data && INTEL._data(); if (!D || !D.items) return [];
    var lim = Date.now() - hours * 3600e3;
    return D.items.map(function (i) { return { t: Date.parse(i.ts || i.seen || 0), txt: i.title, src: i.source || "", url: i.url, why: i.why || "", hot: !!(i.alert || i.material), id: "in|" + i.id }; })
      .filter(function (r) { return r.t && r.t >= lim && r.t <= Date.now() + 60000 && r.txt; }).sort(function (a, b) { return b.t - a.t; });
  }

  /* ---------- 1. breaking banner ---------- */
  var hidden = ls(HIDEK, {}), rot = 0, banKey = "";
  function banItems() {
    var now = Date.now(), out = [], seen = {};
    try { (window.DESK_RELEASES ? DESK_RELEASES() : []).forEach(function (r) { if (!hidden[r.id]) out.push(r); }); } catch (e) {}
    feed().forEach(function (m) {
      if (!m || !m.t || now - m.t > BAN_MS || m.t > now + 60000 || hidden[m.id] || !isBreaking(m)) return;
      if (m.k === "release") return;   /* the prints come from the release list above, with forecast, prior and the USD/CAD read */
      var x = info(m), k = (x.txt || "").slice(0, 60).toLowerCase(); if (!x.txt || seen[k]) return; seen[k] = 1;
      out.push({ id: m.id, t: m.t, txt: x.txt, src: x.src || "Desk", url: x.url });
    });
    intel(1).forEach(function (r) { if (!r.hot || hidden[r.id]) return; var k = r.txt.slice(0, 60).toLowerCase(); if (seen[k]) return; seen[k] = 1; out.push(r); });
    return out.sort(function (a, b) { return b.t - a.t; });
  }
  /* one glass card (owner, Dec 17 2026: "glass effect, subtle colour, flip-card view that changes the breaking news every 30 seconds"):
     today's prints and breaking news share it, newest first; it flips to the next item every 30 s (paused while the pointer is on it),
     ‹ › step by hand, ✕ dismisses the item shown */
  var curId = "", paused = false;
  function banner(force) {
    var host = doc.getElementById("brk-banner");
    if (!host) { var ss = doc.getElementById("status-strip"); if (!ss) return; host = doc.createElement("div"); host.id = "brk-banner"; host.setAttribute("aria-live", "polite"); ss.parentNode.insertBefore(host, ss.nextSibling); }
    var L = banItems();
    if (!L.length) { if (host.innerHTML) host.innerHTML = ""; banKey = ""; curId = ""; return; }
    var i = ((rot % L.length) + L.length) % L.length, b = L[i], mins = Math.max(0, Math.round((Date.now() - b.t) / 60000));
    var key = b.id + "|" + i + "|" + L.length + "|" + mins; if (key === banKey && !force) return; banKey = key;
    var flip = curId && curId !== b.id; curId = b.id;
    var safe = b.url && window.safeUrl ? safeUrl(b.url) : (/^https:\/\//.test(b.url || "") ? b.url : "");
    var ago = mins < 1 ? "just now" : mins < 60 ? mins + " min ago" : Math.floor(mins / 60) + " h " + (mins % 60) + " min ago";
    var body = b.h ? b.h : esc(b.txt);
    var face = '<div class="brk-face' + (flip ? " flip" : "") + '"><span class="brk-pill' + (b.kind === "rel" ? " rel" : "") + '"><i></i>' + (b.kind === "rel" ? "RELEASE" : "BREAKING") + "</span>" +
      '<span class="brk-src">' + esc(b.src) + " · " + hm(b.t) + " ET · " + ago + '</span><span class="brk-t no-nf" title="' + esc(b.txt) + '">' + body + "</span>" +
      (safe ? '<a class="brk-a" href="' + esc(safe) + '" target="_blank" rel="noopener noreferrer">Source ↗</a>' : "") +
      (b.kind === "rel" ? '<button type="button" class="brk-a brk-ev" data-brk-events>Events</button>' : "") + "</div>";
    var nav = L.length > 1 ? '<span class="brk-nav"><button type="button" data-brk-prev aria-label="Previous">‹</button><b>' + (i + 1) + " / " + L.length + '</b><button type="button" data-brk-next aria-label="Next">›</button></span>' : "";
    host.innerHTML = '<div class="brk" role="status">' + face + nav + '<button type="button" class="brk-x" data-brk-hide="' + esc(b.id) + '" aria-label="Dismiss this item">✕</button>' +
      (L.length > 1 ? '<i class="brk-prog' + (paused ? " off" : "") + '" style="animation-delay:-' + Math.min(30, (Date.now() - tick0) / 1000).toFixed(1) + 's"></i>' : "") + "</div>";
  }
  doc.addEventListener("click", function (e) {
    var h = e.target.closest && e.target.closest("[data-brk-hide]"); if (h) { hidden[h.getAttribute("data-brk-hide")] = Date.now(); prune(); lsSet(HIDEK, hidden); banKey = ""; banner(); return; }
    if (e.target.closest && e.target.closest("[data-brk-next]")) { rot++; tick0 = Date.now(); banner(1); return; }
    if (e.target.closest && e.target.closest("[data-brk-prev]")) { rot--; tick0 = Date.now(); banner(1); return; }
    if (e.target.closest && e.target.closest("[data-brk-events]")) { if (window.DESK_NAV) DESK_NAV.go("events"); }
  });
  doc.addEventListener("mouseover", function (e) { if (e.target.closest && e.target.closest("#brk-banner .brk")) { if (!paused) { paused = true; var p = doc.querySelector("#brk-banner .brk-prog"); if (p) p.classList.add("off"); } } });
  doc.addEventListener("mouseout", function (e) { var b = e.target.closest && e.target.closest("#brk-banner .brk"); if (b && !b.contains(e.relatedTarget)) { paused = false; tick0 = Date.now(); banKey = ""; banner(1); } });
  function prune() { var lim = Date.now() - 2 * BAN_MS; Object.keys(hidden).forEach(function (k) { if (hidden[k] < lim) delete hidden[k]; }); }
  var tick0 = Date.now();
  setInterval(function () { if (!paused && Date.now() - tick0 >= 30000) { tick0 = Date.now(); rot++; banner(1); } else banner(); }, 1000);

  /* ---------- 2. change log: one note per section refresh ---------- */
  var LOG = ls(LOGK, []), SNAP = { w: null, f: null, i: null, g: null };
  var KEY = [["^GSPC", "S&P 500"], ["^NDX", "Nasdaq-100"], ["^DJI", "the Dow"], ["^GSPTSE", "the TSX"], ["CAD=X", "US dollar–Canadian dollar"], ["DX-Y.NYB", "the dollar index"],
    ["ZC=F", "corn futures"], ["ZS=F", "soybean futures"], ["ZW=F", "wheat futures"], ["CL=F", "WTI crude"], ["GC=F", "gold"], ["US Treasury 10Y", "the US ten-year yield"], ["^VIX", "the VIX"]];
  function worldMap() { var W = window.WORLD && WORLD._data && WORLD._data(), M = {}; ((W && W.instruments) || []).forEach(function (x) { if (x && x.sym && x.last != null) M[x.sym] = x; }); return M; }
  function note(sec, txt) { if (!txt) return; LOG.push({ t: Date.now(), s: sec, n: txt }); var lim = Date.now() - 48 * 3600e3; LOG = LOG.filter(function (x) { return x.t >= lim; }).slice(-120); lsSet(LOGK, LOG); paintLog(); }
  function track() {
    var M = worldMap();
    if (Object.keys(M).length) {
      if (SNAP.w) { var mv = KEY.map(function (k) { var a = M[k[0]], b = SNAP.w[k[0]]; if (!a || !b || !b.last) return null; var p = (a.last / b.last - 1) * 100; return Math.abs(p) >= 0.25 ? k[1] + " " + (p > 0 ? "up" : "down") + " " + Math.abs(p).toFixed(2) + "%" : null; }).filter(Boolean);
        if (mv.length) note("World Markets", "Since the last refresh: " + mv.slice(0, 5).join(", ") + "."); }
      SNAP.w = M;
    }
    var F = feed(), ids = {}; F.forEach(function (m) { if (m && m.id) ids[m.id] = m; });
    if (SNAP.f) { var nw = Object.keys(ids).filter(function (k) { return !SNAP.f[k] && ids[k].t > Date.now() - 6 * 3600e3; }); nw.slice(0, 4).forEach(function (k) { var x = info(ids[k]); if (x.txt) note(x.src || "Desk feed", x.txt); }); }
    SNAP.f = ids;
    var I = intel(24), ii = {}; I.forEach(function (r) { ii[r.id] = r; });
    if (SNAP.i) { I.filter(function (r) { return !SNAP.i[r.id]; }).slice(0, 3).forEach(function (r) { note("Intelligence", r.txt); }); }
    if (I.length) SNAP.i = ii;
    var D = window.DATA, st = D && D.meta && D.meta.updated_at; if (st && SNAP.g && st !== SNAP.g) note("Grains & FX", "Desk data refreshed (" + hm(Date.parse(st) || Date.now()) + " ET)."); if (st) SNAP.g = st;
  }
  setInterval(track, 30000); setTimeout(track, 6000);

  /* ---------- 3. the spoken recap ---------- */
  function fmt(v, d) { return v == null || !isFinite(v) ? "" : Number(v).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d }); }
  function say(x, name) {
    if (!x) return "";
    var p = x.pct, d = x.dec != null ? Math.min(x.dec, 4) : 2, lv = fmt(x.last, d);
    if (x.kind === "yield" || /Treasury|BoC|UST/.test(x.sym)) return name + " at " + fmt(x.last, 2) + " percent" + (x.chg != null ? ", " + (x.chg >= 0 ? "up " : "down ") + (function (b) { return b + (b === "1" ? " basis point" : " basis points"); })(Math.abs(x.chg * 100).toFixed(0)) : "");
    return name + " " + (p == null ? "at " + lv : (Math.abs(p) < 0.05 ? "flat at " : (p > 0 ? "up " : "down ") + Math.abs(p).toFixed(2) + " percent at ") + lv) + (/^Z[CSW]=F$/.test(x.sym) ? " cents a bushel" : /^(CL|GC)=F$/.test(x.sym) ? " dollars" : "");
  }

  /* ---------- technicals: price vs 9- and 20-day EMA, and the levels the desk already holds ---------- */
  function emaSeries(c, n) { if (!c || c.length < n + 5) return null; var k = 2 / (n + 1), e = c.slice(0, n).reduce(function (a, b) { return a + b; }, 0) / n; for (var i = n; i < c.length; i++) e += k * (c[i] - e); return e; }
  function roll(e, n, px) { return e == null ? null : e + 2 / (n + 1) * (px - e); }
  function rel(px, e, n, d) { if (e == null || !isFinite(e)) return null; var p = (px / e - 1) * 100; return (Math.abs(p) < 0.05 ? "right at" : px > e ? "above" : "below") + " its " + n + "-day EMA of " + fmt(e, d); }
  function tone(a) { var up = a.filter(function (x) { return /above/.test(x); }).length, dn = a.filter(function (x) { return /below/.test(x); }).length;
    return a.length < 2 ? "" : up === a.length ? " — short-term trend up" : dn === a.length ? " — short-term trend down" : " — mixed, between the two averages"; }
  function technicals(M) {
    var out = [], MON = { F: "January", G: "February", H: "March", J: "April", K: "May", M: "June", N: "July", Q: "August", U: "September", V: "October", X: "November", Z: "December" };
    ["corn", "soybeans", "wheat"].forEach(function (c) {
      try {
        var g = DATA.grains[c], f = g.fan, L = +f.intraday[0], k = (g.roll && g.roll[0] && g.roll[0].contract) || "", T = (g.tail50 || []).map(Number).filter(isFinite);
        if (!isFinite(L)) return;
        var e9 = roll(emaSeries(T, 9), 9, L), e20 = f.ema20 != null ? roll(+f.ema20, 20, L) : roll(emaSeries(T, 20), 20, L);
        var a = [rel(L, e9, 9, 4), rel(L, e20, 20, 4)].filter(Boolean); if (!a.length) return;
        var lv = [];
        if (f.put_wall && f.put_wall[0] != null) lv.push("support at the " + fmt(+f.put_wall[0], 2) + " put wall");
        if (f.call_wall && f.call_wall[0] != null) lv.push("resistance at the " + fmt(+f.call_wall[0], 2) + " call wall");
        if (f.r5 && f.r5.length === 2) lv.push("5-day expected range " + fmt(+f.r5[0], 2) + " to " + fmt(+f.r5[1], 2));
        out.push(((MON[k.charAt(2)] || "") + " " + c).trim() + " at " + String(+L.toFixed(4)) + " is " + a.join(" and ") + tone(a) + "." + (lv.length ? " Levels: " + lv.join("; ") + "." : ""));
      } catch (e) {}
    });
    [["^GSPC", "S&P 500"], ["^NDX", "Nasdaq-100"], ["^DJI", "the Dow"], ["^GSPTSE", "the TSX"], ["CAD=X", "US dollar–Canadian dollar"]].forEach(function (q) {
      var i = M[q[0]]; if (!i || i.last == null || !i.ma || !i.ma.ema) return;
      var E = i.ma.ema, live = i.ma.asof !== i.session_date, d = q[0] === "CAD=X" ? 4 : 0;
      var em = function (n) { var e = E[String(n)]; return e == null ? null : live ? roll(e, n, i.last) : e; };
      var a = [rel(i.last, em(9), 9, d), rel(i.last, em(20), 20, d)].filter(Boolean); if (!a.length) return;
      var lv = [];
      if (i.low != null && i.high != null) lv.push("last session " + fmt(i.low, d) + " to " + fmt(i.high, d));
      if (i.w52 && i.w52.high != null) lv.push("52-week high " + fmt(i.w52.high, d) + ", " + fmt(i.w52.pct_from_high, 1) + " percent above");
      if (i.w52 && i.w52.low != null) lv.push("52-week low " + fmt(i.w52.low, d));
      out.push(q[1].charAt(0).toUpperCase() + q[1].slice(1) + " at " + fmt(i.last, d) + " is " + a.join(" and ") + tone(a) + "." + (lv.length ? " Levels: " + lv.join("; ") + "." : ""));
    });
    return out.length ? ["Trend check against the 9- and 20-day averages."].concat(out) : [];
  }
  /* ---------- events to watch: the next 7 days, high-impact first, desk housekeeping left out ---------- */
  function when(t, now) { var dd = Math.round((Date.parse(dayKey(t)) - Date.parse(dayKey(now))) / 864e5);
    return (dd === 0 ? "today" : dd === 1 ? "tomorrow" : new Date(t).toLocaleDateString("en-US", { timeZone: "America/Toronto", weekday: "long" })) + " at " + hm(t); }
  function watch(now) {
    var L = [], seen = {};
    try { for (var d = 0; d < 7; d++) (EVENTS.on(now + d * 864e5) || []).forEach(function (e) { var lb = plain(e.label); if (!(e.t > now) || !lb || /refresh|on the desk|session opens|session closes|sits \(/i.test(lb) || seen[lb]) return; seen[lb] = 1; L.push(e); }); } catch (e) {}
    var hi = L.filter(function (e) { return e.high; }).sort(function (a, b) { return a.t - b.t; }), lo = L.filter(function (e) { return !e.high; }).sort(function (a, b) { return a.t - b.t; });
    return hi.slice(0, 8).concat(lo.slice(0, Math.max(0, 10 - Math.min(hi.length, 8)))).sort(function (a, b) { return a.t - b.t; });
  }
  /* the spoken recap: a short wire-style read, about a minute (owner, Nov 23 2026) */
  function frac(c) { var q = Math.round((c - Math.floor(c)) * 4) % 4, w = Math.floor(c) + (Math.round((c - Math.floor(c)) * 4) === 4 ? 1 : 0); return { w: w, f: ["", " and a quarter", " and a half", " and three-quarters"][q] }; }
  function centsWords(c) { var x = frac(Math.abs(c)); if (!x.w && !x.f) return "unchanged"; return (x.w === 0 ? (x.f === " and a half" ? "half a cent" : x.f === " and a quarter" ? "a quarter cent" : "three-quarters of a cent") : x.w === 1 ? "a cent" + x.f : x.w + x.f + " cents"); }
  function pxWords(px) { var c = px * 100, x = frac(c); return Math.floor(x.w / 100) + "." + ("0" + (x.w % 100)).slice(-2) + x.f; }
  /* desk shorthand → broadcast English */
  var MONTHS = { F: "January", G: "February", H: "March", J: "April", K: "May", M: "June", N: "July", Q: "August", U: "September", V: "October", X: "November", Z: "December" }, CROP = { ZC: "corn", ZS: "soybeans", ZW: "wheat", ZM: "meal", ZL: "soyoil", KE: "KC wheat" };
  function speak(t) {
    t = String(t || "").replace(/\s*\([^)]*\)/g, "").replace(/;\s*\d+-min close.*$/i, "");
    t = t.replace(/^(?:Corn|Soybeans|Wheat|Soymeal|Soyoil)?\s*\b(ZC|ZS|ZW|ZM|ZL|KE)([FGHJKMNQUVXZ])\d{2}\b/, function (m, c, mo) { return (MONTHS[mo] || "") + " " + (CROP[c] || c); });
    t = t.replace(/\s+[—–-]\s+New intraday (high|low) ([\d.,]+)/i, " hits a new intraday $1 at $2");
    t = t.replace(/\s*·\s*/g, ", ").replace(/\bm\/m\b/g, "month on month").replace(/\by\/y\b/g, "year on year").replace(/\bq\/q\b/g, "quarter on quarter").replace(/^(USD|CAD)\s+/, "").replace(/\bUSD\/CAD\b/g, "US dollar Canada");
    return t.trim();
  }

  /* options read (owner, Nov 23 2026): what the chain says about where price can go — walls as support / resistance, dealer gamma
     (moves fade or extend), implied vol against normal, put/call balance, where new open interest went — then one takeaway that
     follows from those facts and the trend. Every clause comes from the desk's own chain; a missing input drops its clause. */
  function optionsRead(G) {
    var out = [], CU = window.CHAIN_UI; if (!CU || !CU.insight) return out;
    var p2 = function (x) { return (+x).toFixed(2); };
    [["corn", "Corn"], ["soybeans", "Beans"], ["wheat", "Wheat"]].forEach(function (c, ci) {
      var I; try { I = CU.insight(c[0]); } catch (e) { I = null; } if (!I || !I.F) return;
      var g = G.filter(function (x) { return x.n === c[1]; })[0], F = I.F, bits = [], pw = I.putWall, cw = I.callWall;
      var dP = pw ? (F - pw) / F * 100 : null, dC = cw ? (cw - F) / F * 100 : null, where;
      if (pw && dP != null && dP >= 0 && dP < 1.2) where = "sitting on put-wall support at " + p2(pw);
      else if (cw && dC != null && dC >= 0 && dC < 1.2) where = "pressing call-wall resistance at " + p2(cw);
      else if (pw && cw && F > pw && F < cw) where = "between " + p2(pw) + " support and " + p2(cw) + " resistance";
      else if (pw && F < pw) where = "below the " + p2(pw) + " put wall";
      else if (cw && F > cw) where = "above the " + p2(cw) + " call wall";
      var shortG = I.net < 0, facts = [where, shortG ? "dealers short gamma" : "dealers long gamma"];
      if (I.iv && I.normalIv) facts.push(I.iv > I.normalIv * 1.15 ? "vol elevated" : I.iv < I.normalIv * 0.87 ? "vol cheap" : "");
      var pc = I.pcr, aP = I.addP && (!I.addC || I.addP.n > I.addC.n), aC = I.addC && (!I.addP || I.addC.n > I.addP.n);
      facts.push(pc != null && pc >= 1.2 ? "puts in demand" : pc != null && pc <= 0.8 ? "calls in demand" : aP ? "fresh put buying at " + p2(I.addP.K) : aC ? "fresh call buying at " + p2(I.addC.K) : "");
      /* the read: trend (20-day) + put/call balance first, new open interest only when the balance is neutral + walls + gamma */
      var below = g && g.above === false, above = g && g.above === true;
      var def = pc != null ? (pc >= 1.1 || (pc > 0.9 && aP)) : aP, con = pc != null ? (pc <= 0.9 || (pc < 1.1 && aC)) : aC, t;
      if (below && def) t = "defensive; " + (pw ? "a close under " + p2(pw) + (shortG ? " could accelerate selling" : " should draw hedging buyers") : "rallies look sold");
      else if (above && con) t = "constructive; " + (cw ? "a break of " + p2(cw) + (shortG ? " could run" : " may stall on dealer selling") : "dips look bought");
      else if (!shortG && pw && cw) t = "range-bound, dealer hedging should hold it between the walls";
      else t = "mixed; with short gamma, a break either way can run";
      out.push(c[1] + " options: " + facts.filter(Boolean).join(", ") + ". Read: " + t + (I.r68 ? ". Sixty-eight percent range " + p2(I.r68[0]) + " to " + p2(I.r68[1]) : "") + ".");
    });
    /* equity index gamma, if the index file is loaded */
    var X = window.GEX_UI && GEX_UI._data && GEX_UI._data(), sp = X && X.indices && X.indices.SPX && X.indices.SPX.w30;
    if (sp && sp.net_gex_m != null) {
      var S0 = X.indices.SPX.spot, pw2 = sp.put_wall && sp.put_wall[0], cw2 = sp.call_wall && sp.call_wall[0];
      out.push("S and P options: dealers " + (sp.net_gex_m < 0 ? "short" : "long") + " gamma, so " + (sp.net_gex_m < 0 ? "swings can feed on themselves" : "hedging should cushion swings") +
        (pw2 ? "; put wall at " + Math.round(pw2).toLocaleString("en-US") + ", " + Math.round(Math.abs(S0 - pw2)) + " points " + (S0 >= pw2 ? "below" : "above") : "") + (cw2 ? "; call wall at " + Math.round(cw2).toLocaleString("en-US") : "") + ".");
    }
    return out.length ? ["The options picture."].concat(out) : [];
  }
  function script() {
    var S = [], now = Date.now(), M = worldMap();
    var hr = +new Date(now).toLocaleString("en-US", { timeZone: "America/Toronto", hour: "numeric", hour12: false });
    S.push((hr < 12 ? "Good morning" : hr < 17 ? "Good afternoon" : "Good evening") + ". It's " + new Date(now).toLocaleString("en-US", { timeZone: "America/Toronto", hour: "numeric", minute: "2-digit" }) + " in Toronto. Here's the desk.");
    /* grains: the desk's own front-month quotes, moves in cents */
    var G = [["corn", "Corn"], ["soybeans", "Beans"], ["wheat", "Wheat"]].map(function (c) {
      try { var g = DATA.grains[c[0]], f = g.fan, L = +f.intraday[0], A = +f.anchor; if (!isFinite(L) || !A) return null;
        var e20 = f.ema20 != null ? +f.ema20 + 2 / 21 * (L - +f.ema20) : null;
        return { n: c[1], L: L, ch: (L - A) * 100, pc: (L / A - 1) * 100, above: e20 != null ? L > e20 : null }; } catch (e) { return null; } }).filter(Boolean);
    if (G.length) {
      var up = G.filter(function (g) { return g.ch > 0.124; }).length, dn = G.filter(function (g) { return g.ch < -0.124; }).length, big = G.some(function (g) { return Math.abs(g.pc) >= 1.5; });
      var mood = up === G.length ? (big ? "Grains are rallying" : "Grains are firmer") : dn === G.length ? (big ? "Grains are under pressure" : "Grains remain soft") : !up && !dn ? "Grains are little changed" : "Grains are mixed";
      S.push(mood + ". " + G.map(function (g, i) { var w = centsWords(g.ch); return (i ? g.n.toLowerCase() : g.n) + (w === "unchanged" ? " unchanged" : (g.ch > 0 ? " up " : " down ") + w) + " at " + pxWords(g.L); }).join(", ") + ".");
      var bel = G.filter(function (g) { return g.above === false; }).map(function (g) { return g.n.toLowerCase(); }), abv = G.filter(function (g) { return g.above === true; }).map(function (g) { return g.n.toLowerCase(); });
      var lst = function (a) { return a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + " and " + a[a.length - 1]; };
      if (bel.length && abv.length) S.push(lst(bel).replace(/^./, function (c) { return c.toUpperCase(); }) + " still below the 20-day average; " + lst(abv) + " holding above.");
      else if (bel.length) S.push("All three still trade below their 20-day averages.");
      else if (abv.length) S.push("All three hold above their 20-day averages.");
    }
    /* drivers (owner, Nov 23 2026): the textbook links the desk can see today — dollar, crude, equities and the agri wire.
       Each line fires only when its own signal is present and points the same way as the grain move; stated as a factor,
       not as a proven cause. */
    var drv = [], pct = function (s) { var x = M[s]; return x && x.pct != null ? +x.pct : null; };
    var gUp = G.length && G.filter(function (g) { return g.ch > 0.124; }).length > G.length / 2, gDn = G.length && G.filter(function (g) { return g.ch < -0.124; }).length > G.length / 2;
    var dx = pct("DX-Y.NYB"), cl = pct("CL=F"), sp = pct("^GSPC"), corn = G.filter(function (g) { return g.n === "Corn"; })[0], beans = G.filter(function (g) { return g.n === "Beans"; })[0], wheat = G.filter(function (g) { return g.n === "Wheat"; })[0];
    if (dx != null && dx >= 0.25 && gDn) drv.push("A firmer dollar, up " + dx.toFixed(1) + " percent, is a headwind, making US grain dearer for overseas buyers");
    else if (dx != null && dx <= -0.25 && gUp) drv.push("A softer dollar, down " + Math.abs(dx).toFixed(1) + " percent, is lending support to US export demand");
    else if (dx != null && dx >= 0.25 && gUp) drv.push("Grains are gaining despite a firmer dollar");
    if (cl != null && Math.abs(cl) >= 1.5 && corn && ((cl < 0 && corn.ch < 0) || (cl > 0 && corn.ch > 0))) drv.push((cl < 0 ? "Weaker" : "Stronger") + " crude, " + (cl < 0 ? "down " : "up ") + Math.abs(cl).toFixed(1) + " percent, " + (cl < 0 ? "drags on" : "lifts") + " corn and soyoil through the ethanol and biofuel link");
    else if (cl != null && Math.abs(cl) >= 3 && corn) drv.push("Corn is ignoring a " + Math.abs(cl).toFixed(1) + " percent " + (cl < 0 ? "drop" : "jump") + " in crude");
    var I24 = intel(24).map(function (r) { return r.txt; }).join(" | ");
    if (beans && /china/i.test(I24) && /soy/i.test(I24)) drv.push(beans.ch > 0.124 ? "Beans are taking support from the China trade headlines" : beans.ch < -0.124 ? "Doubts over Chinese purchases are keeping a lid on beans" : "Beans are weighing the China trade headlines");
    if (wheat && /(black sea|russia|ukrain)/i.test(I24)) drv.push("Black Sea headlines remain in focus for wheat");
    if (sp != null && Math.abs(sp) >= 1.5 && G.length) drv.push(gUp && sp > 0 ? "Broad risk appetite is spilling into the ags" : sp > 0 && !gUp ? "Grains are not sharing the risk-on mood in equities" : sp < 0 && gDn ? "Risk-off selling across markets adds to the pressure" : "Grains are holding up despite the selloff in stocks");
    if (drv.length) S.push(drv.slice(0, 3).join(". ") + ".");
    S = S.concat(optionsRead(G));
    /* equities, dollar, energy, rates — one line each */
    var pc = function (s) { var x = M[s]; return x && x.pct != null ? x.pct : null; };
    var EQ = [["^GSPC", "the S and P"], ["^NDX", "the Nasdaq 100"], ["^DJI", "the Dow"]].filter(function (q) { return pc(q[0]) != null; });
    if (EQ.length) { var u = EQ.filter(function (q) { return pc(q[0]) > 0.05; }).length, d = EQ.filter(function (q) { return pc(q[0]) < -0.05; }).length, mx = Math.max.apply(null, EQ.map(function (q) { return Math.abs(pc(q[0])); }));
      var lead = u === EQ.length ? (mx >= 1.5 ? "Stocks are surging" : mx >= 0.5 ? "Stocks are higher" : "Stocks edge higher") : d === EQ.length ? (mx >= 1.5 ? "Stocks are sliding" : mx >= 0.5 ? "Stocks are lower" : "Stocks edge lower") : "Stocks are mixed";
      S.push(lead + ", " + EQ.map(function (q) { var v = pc(q[0]); return q[1] + " " + (Math.abs(v) < 0.05 ? "flat" : (v > 0 ? "up " : "down ") + Math.abs(v).toFixed(1) + " percent"); }).join(", ") + "."); }
    var cad = M["CAD=X"] || M["USDCAD=X"];
    if (!cad && window.DATA && DATA.fx && DATA.fx.spot) {   /* the FX tile's live spot vs its reference close, else the snapshot mid */
      var sp = DATA.fx.spot, el = document.getElementById("fx-spot-big"), lv = el ? parseFloat(el.textContent.replace(/[^\d.]/g, "")) : NaN, px = isFinite(lv) && lv > 0.5 ? lv : sp.mid;
      cad = px ? { last: px, pct: sp.ref ? (px / sp.ref - 1) * 100 : sp.chg_pct } : null; }
    if (cad && cad.last != null) S.push("The loonie is " + (cad.pct > 0.05 ? "weaker" : cad.pct < -0.05 ? "firmer" : "steady") + ", US dollar Canada at " + (+cad.last).toFixed(4) + (cad.pct > 0.3 ? ", which lifts Canadian cash prices in local terms" : cad.pct < -0.3 ? ", which trims Canadian cash prices in local terms" : "") + ".");
    var oth = [];
    if (M["CL=F"] && M["CL=F"].pct != null) oth.push("crude " + (M["CL=F"].pct >= 0 ? "up " : "down ") + Math.abs(M["CL=F"].pct).toFixed(1) + " percent at " + (+M["CL=F"].last).toFixed(2));
    if (M["GC=F"] && M["GC=F"].pct != null) oth.push("gold " + (M["GC=F"].pct >= 0 ? "up " : "down ") + Math.abs(M["GC=F"].pct).toFixed(1) + " percent");
    var tn = M["US Treasury 10Y"]; if (tn && tn.last != null) oth.push("the ten-year at " + (+tn.last).toFixed(2) + " percent");
    if (oth.length) S.push(oth.join(", ").replace(/^./, function (c) { return c.toUpperCase(); }) + ".");
    /* headlines: what broke today, then the agri wire */
    var F = feed().filter(function (m) { return m && m.t && dayKey(m.t) === dayKey(now) && m.t <= now + 60000; }).sort(function (a, b) { return b.t - a.t; });
    var brk = F.filter(isBreaking).map(function (m) { return info(m).txt; }).filter(Boolean);
    if (brk.length) S.push("In the headlines: " + brk.slice(0, 2).map(speak).join(". Also, ") + ".");
    var I = intel(24).slice(0, 2);
    if (I.length) S.push("On the agri wire: " + I.map(function (r) { return r.txt.replace(/\s+-\s+[^-]+$/, ""); }).join(". And ") + ".");
    /* what's next: the two nearest high-impact events */
    var ew = watch(now).filter(function (e) { return e.high; }).slice(0, 2);
    if (ew.length) S.push("Ahead: " + ew.map(function (e) { return speak(plain(e.label)) + ", " + when(e.t, now); }).join("; then ") + ".");
    S.push("That's the desk.");
    return S.map(function (x) { return x.replace(/\$/g, " dollars ").replace(/&/g, " and ").replace(/\s+/g, " ").replace(/\.\./g, ".").trim(); });
  }


  /* ---------- player ---------- */
  var SY = window.speechSynthesis, Q = [], qi = 0, playing = false, rate = ls(RATEK, 1);
  function voice() { var v = (SY && SY.getVoices()) || []; return v.filter(function (x) { return /^en(-|_)(US|CA|GB)/i.test(x.lang) && /Natural|Google|Samantha|Daniel|Aria|Jenny/i.test(x.name); })[0] || v.filter(function (x) { return /^en/i.test(x.lang); })[0] || null; }
  function chunks(L) { var out = []; L.forEach(function (s) { while (s.length > 220) { var c = s.lastIndexOf(". ", 220); if (c < 60) c = s.lastIndexOf(", ", 220); if (c < 60) c = 220; out.push(s.slice(0, c + 1)); s = s.slice(c + 1).trim(); } if (s) out.push(s); }); return out; }
  function next() {
    if (!playing) return;
    if (qi >= Q.length) { stop(true); return; }
    var u = new SpeechSynthesisUtterance(Q[qi]); u.rate = rate; var v = voice(); if (v) u.voice = v;
    u.onend = function () { qi++; hl(); next(); }; u.onerror = function () { qi++; next(); };
    SY.speak(u); hl();
  }
  function play() {
    if (!SY) { panel(true); var p = doc.getElementById("rc-msg"); if (p) p.textContent = "This browser has no speech engine — the recap is shown as text below."; return; }
    SY.cancel(); var L = script(); Q = chunks(L); qi = 0; playing = true; panel(true); paintText(); next();
    lsSet("desk.recap.heard", Date.now()); btn();
  }
  function stop(done) { playing = false; if (SY) SY.cancel(); btn(); hl(); if (done) { var m = doc.getElementById("rc-msg"); if (m) m.textContent = "Recap finished."; } }
  function btn() { var b = doc.getElementById("rc-btn"); if (b) { b.innerHTML = playing ? "■ Stop recap" : "🔊 Recap"; b.setAttribute("aria-pressed", playing ? "true" : "false"); } var pp = doc.getElementById("rc-pp"); if (pp) pp.textContent = playing && SY && SY.paused ? "Resume" : "Pause"; }
  function hl() { var t = doc.querySelectorAll("#rc-text p"); t.forEach(function (p, i) { p.classList.toggle("on", playing && i === qi); }); var on = doc.querySelector("#rc-text p.on"); if (on && on.scrollIntoView) on.scrollIntoView({ block: "nearest" }); }
  function paintText() { var t = doc.getElementById("rc-text"); if (t) t.innerHTML = Q.map(function (s) { return "<p>" + esc(s) + "</p>"; }).join(""); }
  function paintLog() {
    var el = doc.getElementById("rc-log"); if (!el) return;
    var L = LOG.slice(-12).reverse();
    el.innerHTML = L.length ? L.map(function (x) { return '<li><span>' + hm(x.t) + "</span><b>" + esc(x.s) + "</b> " + esc(x.n) + "</li>"; }).join("") : '<li class="na">No section updates logged yet — notes appear here as each section refreshes.</li>';
  }
  function panel(show) {
    var p = doc.getElementById("rc-panel");
    if (!p) {
      p = doc.createElement("div"); p.id = "rc-panel"; p.setAttribute("role", "dialog"); p.setAttribute("aria-label", "Audio recap");
      p.innerHTML = '<div class="rc-h"><b>Audio recap</b><span id="rc-msg"></span><button type="button" class="rc-x" data-rc-close aria-label="Close">✕</button></div>' +
        '<div class="rc-c"><button type="button" class="rc-b" data-rc-play>▶ Play from start</button><button type="button" class="rc-b" id="rc-pp" data-rc-pause>Pause</button><button type="button" class="rc-b" data-rc-stop>■ Stop</button>' +
        '<span class="rc-gap"></span>' + [0.85, 1, 1.2].map(function (r) { return '<button type="button" class="rc-b rc-r" data-rc-rate="' + r + '" aria-pressed="' + (rate === r) + '">' + r + "×</button>"; }).join("") + "</div>" +
        '<div id="rc-text" class="rc-text"></div><div class="rc-lh">Section updates</div><ul id="rc-log" class="rc-log"></ul>';
      doc.body.appendChild(p);
    }
    p.hidden = !show; if (show) { paintLog(); var m = doc.getElementById("rc-msg"); if (m) m.textContent = playing ? "Playing…" : ""; }
  }
  doc.addEventListener("click", function (e) {
    var t = e.target.closest && e.target.closest("#rc-btn,[data-rc-play],[data-rc-pause],[data-rc-stop],[data-rc-close],[data-rc-rate]"); if (!t) return;
    if (t.id === "rc-btn") { if (playing) stop(); else play(); return; }
    if (t.hasAttribute("data-rc-play")) return play();
    if (t.hasAttribute("data-rc-stop")) return stop();
    if (t.hasAttribute("data-rc-close")) { stop(); panel(false); return; }
    if (t.hasAttribute("data-rc-pause")) { if (!SY || !playing) return; if (SY.paused) SY.resume(); else SY.pause(); btn(); return; }
    if (t.hasAttribute("data-rc-rate")) { rate = +t.getAttribute("data-rc-rate"); lsSet(RATEK, rate); doc.querySelectorAll("[data-rc-rate]").forEach(function (b) { b.setAttribute("aria-pressed", String(+b.getAttribute("data-rc-rate") === rate)); }); if (playing) { SY.cancel(); next(); } }
  });

  function mount() {
    var g = doc.getElementById("gnav"); if (!g) return false;
    if (!doc.getElementById("rc-btn")) { var b = doc.createElement("button"); b.type = "button"; b.id = "rc-btn"; b.className = "rc-btn"; b.title = "Listen to a spoken recap: live prices, today's releases and alerts, agri news, what changed in the app, and what's next"; b.innerHTML = "🔊 Recap"; var po = g.querySelector(".po-view"); g.insertBefore(b, po || null); }
    return true;
  }
  function css() {
    var s = doc.createElement("style"); s.id = "recap-css";
    s.textContent = "#brk-banner:empty{display:none}#brk-banner{max-width:1920px;margin:6px auto 0;padding:0 10px;perspective:900px}" +
      ".brk{position:relative;display:flex;align-items:center;gap:10px;height:40px;box-sizing:border-box;overflow:hidden;padding:0 8px 0 12px;border-radius:12px;color:#e8eef6;" +
      "background:linear-gradient(100deg,rgba(248,113,113,.14),rgba(24,32,46,.55) 28%,rgba(24,32,46,.45));backdrop-filter:blur(14px) saturate(150%);-webkit-backdrop-filter:blur(14px) saturate(150%);" +
      "border:1px solid rgba(255,255,255,.10);box-shadow:inset 0 1px 0 rgba(255,255,255,.08),0 6px 22px -10px rgba(0,0,0,.6)}" +
      ".brk::before{content:'';position:absolute;left:0;top:7px;bottom:7px;width:3px;border-radius:3px;background:linear-gradient(180deg,#fca5a5,#ef4444)}" +
      ".brk-face{flex:1 1 auto;min-width:0;display:flex;align-items:center;gap:10px;transform-origin:50% 50%;backface-visibility:hidden}.brk-face.flip{animation:brkFlip .6s cubic-bezier(.2,.7,.2,1)}" +
      "@keyframes brkFlip{0%{transform:rotateX(-88deg);opacity:0}60%{opacity:1}100%{transform:rotateX(0);opacity:1}}" +
      ".brk-pill{display:inline-flex;align-items:center;gap:6px;flex:0 0 auto;font:700 10.5px 'IBM Plex Mono',monospace;letter-spacing:.12em;color:#fecaca;background:rgba(239,68,68,.16);border:1px solid rgba(248,113,113,.35);padding:2px 8px;border-radius:999px}" +
      ".brk-pill.rel{color:#fde68a;background:rgba(234,179,8,.13);border-color:rgba(250,204,21,.32)}.brk-pill i{width:6px;height:6px;border-radius:50%;background:currentColor;animation:brkP 1.6s ease-in-out infinite}@keyframes brkP{50%{opacity:.3}}" +
      ".brk-src{flex:0 0 auto;font:11.5px 'IBM Plex Mono',monospace;color:#9fb0c6;white-space:nowrap}" +
      ".brk-t{flex:1 1 auto;min-width:0;font:500 13.5px 'IBM Plex Sans',sans-serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#eef3f9}.brk-t b{font-weight:700;color:#fff}.brk-t small{color:#9fb0c6;font-size:12px}" +
      ".brk-t .bv{font:700 14px 'IBM Plex Mono',monospace;color:#fff;margin:0 4px}.brk-t .bm{color:#aebdd0;font-size:12.5px;margin-left:8px}.brk-t .bd{font-style:normal;font-weight:700;font-size:11.5px;margin-left:10px;padding:1px 7px;border-radius:999px}" +
      ".brk-t .bd.u{color:#86efac;background:rgba(34,197,94,.12)}.brk-t .bd.d{color:#fca5a5;background:rgba(239,68,68,.12)}" +
      ".brk-a{flex:0 0 auto;color:#cfe0ff;font:600 12px 'IBM Plex Sans',sans-serif;white-space:nowrap;text-decoration:none;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.14);border-radius:999px;padding:2px 10px;cursor:pointer}.brk-a:hover{background:rgba(255,255,255,.12)}" +
      ".brk-nav{flex:0 0 auto;display:inline-flex;align-items:center;gap:2px;font:600 11.5px 'IBM Plex Mono',monospace;color:#9fb0c6}.brk-nav button,.brk-x{appearance:none;background:transparent;border:0;color:#c9d5e4;font-size:16px;line-height:1;padding:2px 6px;border-radius:6px;cursor:pointer}" +
      ".brk-nav button:hover,.brk-x:hover{background:rgba(255,255,255,.1)}.brk-x{font-size:14px;color:#9fb0c6}" +
      ".brk-prog{position:absolute;left:12px;right:12px;bottom:0;height:2px;border-radius:2px;background:linear-gradient(90deg,rgba(248,113,113,.6),rgba(250,204,21,.5));transform-origin:left;animation:brkProg 30s linear infinite}.brk-prog.off{animation-play-state:paused;opacity:.35}@keyframes brkProg{from{transform:scaleX(0)}to{transform:scaleX(1)}}" +
      "html[data-theme=light] .brk{color:#1a2433;background:linear-gradient(100deg,rgba(239,68,68,.10),rgba(255,255,255,.7) 28%,rgba(255,255,255,.6));border-color:rgba(15,23,42,.10)}html[data-theme=light] .brk-t,html[data-theme=light] .brk-t b,html[data-theme=light] .brk-t .bv{color:#111827}" +
      "html[data-theme=light] .brk-src,html[data-theme=light] .brk-t small,html[data-theme=light] .brk-t .bm{color:#5b6b80}html[data-theme=light] .brk-pill{color:#b91c1c}html[data-theme=light] .brk-pill.rel{color:#92400e}html[data-theme=light] .brk-a{color:#1d4ed8}" +
      "@media (max-width:760px){.brk-src{display:none}.brk-t .bm{display:none}}@media (prefers-reduced-motion:reduce){.brk-face.flip,.brk-pill i,.brk-prog{animation:none}}" +
      "#gnav .rc-btn{margin-left:auto;align-self:center;appearance:none;background:transparent;border:1px solid #d9b46a;color:#d9b46a;border-radius:999px;padding:4px 12px;font:600 12.5px 'IBM Plex Sans',system-ui,sans-serif;cursor:pointer;white-space:nowrap}" +
      "#gnav .rc-btn:hover,#gnav .rc-btn[aria-pressed=true]{background:rgba(217,180,106,.14)}" +
      "#rc-panel{position:fixed;right:16px;top:120px;z-index:9000;width:min(480px,calc(100vw - 32px));max-height:calc(100vh - 150px);display:flex;flex-direction:column;background:var(--panel,#0b1016);color:var(--ink,#e8edf3);border:1px solid #d9b46a;border-radius:10px;box-shadow:0 12px 40px rgba(0,0,0,.5);font-size:13px}" +
      "#rc-panel[hidden]{display:none}.rc-h{display:flex;align-items:center;gap:10px;padding:10px 12px;border-bottom:1px solid var(--line,#2a3442)}.rc-h b{color:#d9b46a}#rc-msg{flex:1;color:var(--muted,#8a97a8);font-size:12px}" +
      ".rc-x{appearance:none;background:transparent;border:0;color:inherit;font-size:16px;cursor:pointer}.rc-c{display:flex;flex-wrap:wrap;gap:6px;padding:8px 12px}.rc-gap{flex:1}" +
      ".rc-b{appearance:none;background:transparent;border:1px solid var(--line,#2a3442);color:inherit;border-radius:999px;padding:3px 10px;font-family:inherit;font-size:12px;font-weight:600;cursor:pointer}.rc-b:hover,.rc-r[aria-pressed=true]{border-color:#d9b46a;color:#d9b46a}" +
      ".rc-text{overflow:auto;padding:4px 12px 8px;flex:1 1 auto;min-height:60px}.rc-text p{margin:0 0 6px;padding:4px 6px;border-radius:6px;color:var(--muted,#8a97a8)}.rc-text p.on{background:rgba(217,180,106,.12);color:var(--ink,#e8edf3)}" +
      ".rc-lh{padding:6px 12px;font-size:11px;letter-spacing:.12em;text-transform:uppercase;color:var(--muted,#8a97a8);border-top:1px solid var(--line,#2a3442)}" +
      ".rc-log{list-style:none;margin:0;padding:0 12px 10px;max-height:160px;overflow:auto}.rc-log li{padding:3px 0;border-bottom:1px dashed var(--line,#2a3442)}.rc-log li span{font:11px 'IBM Plex Mono',monospace;color:var(--muted,#8a97a8);margin-right:6px}.rc-log li b{margin-right:4px}" +
      "";
    doc.head.appendChild(s);
  }
  css();
  var tries = 0; (function wait() { if (mount() || ++tries > 40) { banner(); return; } setTimeout(wait, 250); })();
  if (SY && SY.onvoiceschanged !== undefined) SY.onvoiceschanged = function () {};
  window.RECAP = { script: script, play: play, stop: stop, banner: banner, _log: function () { return LOG; }, _note: note };
})();

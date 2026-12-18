/* shell.js — the desk's app frame (owner mockup, Nov 30 2026): one look on every page.
   · Header: AGRITrade mark, the three workspaces as pills, live ET clock, zoom, theme, Recap, pop-out.
   · Hero cards: the key instruments from the Market pulse band, larger, with a 30-session sparkline (same band — still the one banner).
   · Left rail: the pages of the current workspace, with icons (the old horizontal page row).
   Nothing here makes data: every number is read from the pulse band tiles and the desk's price history. */
(function (root) {
  "use strict";
  var doc = root.document;
  function svg(p, w) { return '<svg viewBox="0 0 24 24" width="' + (w || 18) + '" height="' + (w || 18) + '" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + p + "</svg>"; }
  var IC = {
    markets: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>', intel: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.4 1 1.1 1 1.8V16h5v-.3c0-.7.4-1.4 1-1.8A6 6 0 0 0 12 3z"/>',
    tools: '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.2L3 17.8V21h3.2l6.3-6.3a4 4 0 0 0 5.2-5.4l-2.4 2.4-2.6-.6-.6-2.6z"/>',
    grains: '<path d="M12 21V8M12 8c0-3 2-5 4-5 0 3-2 5-4 5zM12 8c0-3-2-5-4-5 0 3 2 5 4 5zM12 13c0-2.5 2-4.5 4.5-4.5 0 2.5-2 4.5-4.5 4.5zM12 13c0-2.5-2-4.5-4.5-4.5 0 2.5 2 4.5 4.5 4.5zM12 18c0-2.5 2-4.5 4.5-4.5 0 2.5-2 4.5-4.5 4.5zM12 18c0-2.5-2-4.5-4.5-4.5 0 2.5 2 4.5 4.5 4.5z"/>',
    positioning: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/>',
    fx: '<path d="M7 7h11l-3-3M17 17H6l3 3M12 9.5v5M10.5 10.5c0-.6.7-1 1.5-1s1.5.4 1.5 1-.7 1-1.5 1-1.5.4-1.5 1 .7 1 1.5 1 1.5-.4 1.5-1"/>',
    macro: '<path d="M3 3v18h18M7 15l4-4 3 3 6-7"/>', world: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.5 3.8 5.5 3.8 9s-1.3 6.5-3.8 9c-2.5-2.5-3.8-5.5-3.8-9S9.5 5.5 12 3z"/>',
    indices: '<path d="M5 20v-6M10 20V9M15 20v-9M20 20V5"/>', treasury: '<path d="M3 10h18L12 4 3 10zM5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 21h18"/>',
    events: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>', overview: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    policy: '<path d="M12 3v18M5 7h14M5 7l-3 6a3 3 0 0 0 6 0L5 7zM19 7l-3 6a3 3 0 0 0 6 0l-3-6zM8 21h8"/>', usm: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M3 13h18"/>',
    aidebt: '<rect x="6" y="6" width="12" height="12" rx="2"/><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4M10 10h4v4h-4z"/>',
    india: '<path d="M4 19h16M6 19V9l6-5 6 5v10M10 19v-5h4v5"/>', usx: '<path d="M4 20V10M9 20V4M14 20v-8M19 20V7M3 20h18"/>', breakouts: '<path d="M13 2 4 14h7l-1 8 9-12h-7l1-8z"/>', health: '<path d="M3 12h4l3-8 4 16 3-8h4"/>'
  };
  IC.intel2 = IC.intel; IC.desk = IC.overview; IC.eqd = IC.indices; IC.fx = IC.fx; IC.earn = IC.usm; IC.oil = '<path d="M12 3c3 4.5 6 8 6 11a6 6 0 0 1-12 0c0-3 3-6.5 6-11z"/><path d="M9.5 15a2.5 2.5 0 0 0 2.5 2.5"/>'; IC.top6 = '<path d="M3 21h18M5 21V10M9.5 21V10M14.5 21V10M19 21V10M2 10l10-6 10 6z"/>'; IC.pmetals = '<path d="M4 16h7l-1.5-4h-4zM13 16h7l-1.5-4h-4zM8.5 10h7L14 6h-4zM3 19h18"/>';
  /* hero instrument marks — simple shapes, coloured, no photos */
  var HI = {
    corn: '<svg viewBox="0 0 32 32" width="30" height="30"><path d="M16 4c4 0 6 5 6 11s-2 11-6 11-6-5-6-11 2-11 6-11z" fill="#f3c93a"/><path d="M13 9h6M12.5 13h7M12.5 17h7M13 21h6M16 5v21" stroke="#c99a12" stroke-width="1.1"/><path d="M10 15c-3 3-4 8-2 13 3-2 6-5 7-9M22 15c3 3 4 8 2 13-3-2-6-5-7-9" fill="#4caf50"/></svg>',
    soybeans: '<svg viewBox="0 0 32 32" width="30" height="30"><path d="M6 22C4 15 9 7 17 6c7-1 11 4 9 10-2 7-10 11-16 9" fill="#8bc34a"/><circle cx="12" cy="18" r="3.4" fill="#c5e1a5"/><circle cx="17" cy="14" r="3.4" fill="#c5e1a5"/><circle cx="21.5" cy="10.5" r="2.8" fill="#c5e1a5"/></svg>',
    wheat: '<svg viewBox="0 0 32 32" width="30" height="30"><path d="M16 29V10" stroke="#d9a441" stroke-width="1.6"/><g fill="#e8b74a"><ellipse cx="13" cy="12" rx="2.2" ry="4" transform="rotate(-25 13 12)"/><ellipse cx="19" cy="12" rx="2.2" ry="4" transform="rotate(25 19 12)"/><ellipse cx="13" cy="18" rx="2.2" ry="4" transform="rotate(-25 13 18)"/><ellipse cx="19" cy="18" rx="2.2" ry="4" transform="rotate(25 19 18)"/><ellipse cx="16" cy="6.5" rx="2" ry="3.6"/></g></svg>',
    usdcad: '<svg viewBox="0 0 32 32" width="30" height="30"><circle cx="16" cy="16" r="12" fill="#1f6feb"/><path d="M16 9v14M19.5 12c0-1.4-1.6-2.4-3.5-2.4s-3.5 1-3.5 2.4 1.6 2.2 3.5 2.6 3.5 1.2 3.5 2.6-1.6 2.4-3.5 2.4-3.5-1-3.5-2.4" stroke="#fff" stroke-width="1.8" fill="none" stroke-linecap="round"/></svg>',
    wti: '<svg viewBox="0 0 32 32" width="30" height="30"><path d="M16 4c5 7 8 11 8 15a8 8 0 0 1-16 0c0-4 3-8 8-15z" fill="#c9d1d9"/><path d="M12.5 20a3.5 3.5 0 0 0 3.5 3.5" stroke="#fff" stroke-width="1.6" fill="none" stroke-linecap="round"/></svg>',
    gold: '<svg viewBox="0 0 32 32" width="30" height="30"><path d="M4 26l3-7h8l3 7zM14 26l3-7h8l3 7zM9 18l3-7h8l3 7z" fill="#f4c542" stroke="#b8860b" stroke-width=".8"/></svg>'
  };
  var HERO = [["corn", "Corn"], ["soybeans", "Soybeans"], ["wheat", "Wheat"], ["usdcad", "USD/CAD"], ["wti", "Crude oil"], ["gold", "Gold"]];
  var GNAME = { grains: "Grains & Oilseeds", fx: "USD/CAD", usm: "US Earnings", aidebt: "AI Debt", top6: "TOP 6", pmetals: "Precious Metals", oil: "Oil", health: "System" };

  /* ---------- header ---------- */
  var hd = doc.createElement("header"); hd.id = "app-hd"; hd.setAttribute("role", "banner");
  hd.innerHTML = '<a class="ah-brand" href="#" aria-label="AGRITrade home"><svg viewBox="0 0 40 40" width="34" height="34" aria-hidden="true"><path d="M20 36V14" stroke="#3fb97f" stroke-width="2.4" stroke-linecap="round"/>' +
    '<g fill="#3fb97f"><path d="M20 14c0-5 3-9 7-10 0 5-3 9-7 10zM20 14c0-5-3-9-7-10 0 5 3 9 7 10z"/></g><g fill="#e8b74a"><path d="M20 22c0-4 3-7 7-8 0 4-3 7-7 8zM20 22c0-4-3-7-7-8 0 4 3 7 7 8zM20 30c0-4 3-7 7-8 0 4-3 7-7 8zM20 30c0-4-3-7-7-8 0 4 3 7 7 8z"/></g></svg>' +
    '<span class="ah-n"><b>AGRI</b><i>Trade</i><small>Grain &amp; USD/CAD desk</small></span></a>' +
    '<div class="ah-ws" id="ah-ws"></div><div class="ah-r" id="ah-r"><span class="ah-clock" id="ah-clock"><u></u><span></span></span></div>';
  function clock() {
    var c = doc.getElementById("ah-clock"); if (!c) return; var n = new Date();
    c.querySelector("span").textContent = "Now " + n.toLocaleTimeString("en-US", { timeZone: "America/Toronto", hour: "numeric", minute: "2-digit", second: "2-digit" }) + " ET  |  " + n.toLocaleDateString("en-US", { timeZone: "America/Toronto", month: "short", day: "numeric", year: "numeric" });
    var open = root.MKT && MKT.grain ? !!MKT.grain() : null; c.classList.toggle("off", open === false); c.title = open === false ? "CBOT grains closed — tiles show the last session" : "Eastern Time";
  }

  /* ---------- hero cards ---------- */
  var hero = doc.createElement("div"); hero.id = "pb-hero"; hero.className = "pp no-nf no-tx"; hero.setAttribute("aria-label", "Market pulse");
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function spark(k, up) {
    var P = root.PRICE_CHART && PRICE_CHART.spark ? PRICE_CHART.spark(k, 30) : null; if (!P || P.length < 3) return "";
    var lo = Math.min.apply(null, P), hi = Math.max.apply(null, P), W = 116, H = 46, r = hi - lo || 1;
    var pts = P.map(function (v, i) { return (i / (P.length - 1) * W).toFixed(1) + "," + (4 + (hi - v) / r * (H - 8)).toFixed(1); });
    var c = up == null ? "#9aa7b4" : up ? "#34d27b" : "#ff5a5a", id = "hg" + k;
    return '<svg class="ph-sp" viewBox="0 0 ' + W + " " + H + '" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="' + id + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + c + '" stop-opacity=".35"/><stop offset="1" stop-color="' + c + '" stop-opacity="0"/></linearGradient></defs>' +
      '<polygon points="0,' + H + " " + pts.join(" ") + " " + W + "," + H + '" fill="url(#' + id + ')"/><polyline points="' + pts.join(" ") + '" fill="none" stroke="' + c + '" stroke-width="1.8" vector-effect="non-scaling-stroke" stroke-linejoin="round"/></svg>';
  }
  /* ---------- market panels (owner mockup, Nov 30 2026): the pulse band shown as grouped cards ----------
     Every number is read from the band's own tiles (#pulse-bar stays the data source, hidden). Click a market to cycle
     price → returns (1W/1M/3M/YTD) → moving averages → price; ↗ opens its price chart. */
  var GRP = [
    ["ag", "Agriculture & FX", ["corn", "soybeans", "wheat", "usdcad", "dxy", "w:eurusd", "w:usdjpy"], "corn", '<path d="M12 21V8M12 8c0-3 2-5 4-5 0 3-2 5-4 5zM12 8c0-3-2-5-4-5 0 3 2 5 4 5zM12 14c0-2.5 2-4.5 4.5-4.5 0 2.5-2 4.5-4.5 4.5zM12 14c0-2.5-2-4.5-4.5-4.5 0 2.5 2 4.5 4.5 4.5z"/>'],
    ["en", "Energy", ["wti", "brent", "wcs", "natgas", "w:heatoil", "brentwti"], "wti", '<path d="M12 3c4 5.5 6 9 6 12a6 6 0 0 1-12 0c0-3 2-6.5 6-12z"/>'],
    ["eq", "Equities & Risk", ["spx", "w:ndx", "ixic", "dji", "rut", "vix", "cugold"], "spx", '<path d="M4 20V14M9 20V9M14 20v-6M19 20V5M3 20h18"/>'],
    ["mt", "Precious Metals", ["gold", "silver", "platinum", "palladium", "w:copper"], "gold", '<path d="M3 20l2.5-6h7l2.5 6zM12 20l2.5-6h7l2.5 6zM7.5 13l2.5-6h7l2.5 6z"/>']];
  var RATES = ["fed", "boc", "ca2y", "usca2y"], CURVE = ["ust3M", "ust1Y", "ust2Y", "ust5Y", "ust10Y", "ust20Y", "ust30Y"];
  var MODE = {}; try { MODE = JSON.parse(localStorage.getItem("desk.pp.mode") || "{}") || {}; } catch (e) {}
  function tileOf(B, k) { return B.querySelector('.pb-t[data-pc="' + k + '"]'); }
  function rd(t) {
    var nm = ((t.querySelector("span") || {}).textContent || "").trim(), v = ((t.querySelector("b") || {}).textContent || "").trim();
    var ab = ((t.querySelector("i") || {}).textContent || "").replace(/^[▲▼]\s*/, "").trim(), pc = ((t.querySelector(".pb-pc") || {}).textContent || "").trim();
    var mo = (nm.match(/[A-Z][a-z]{2} '\d\d/) || [""])[0]; nm = nm.replace(mo, "").replace(/\s*[+−-]?\d[\d.,]*%\s*$/, "").trim();
    return { n: nm, mo: mo, v: v, ab: ab, pc: pc, up: t.classList.contains("up") ? 1 : t.classList.contains("dn") ? -1 : 0, old: t.classList.contains("pb-old"), sel: t.classList.contains("sel"), tip: t.getAttribute("title") || nm };
  }
  /* trading session per tile (MKT in desk-main.js: regular hours + exchange holidays, ET) */
  var SES = { corn: "grain", soybeans: "grain", wheat: "grain", usdcad: "fx", spx: "us", ixic: "us", dji: "us", rut: "us", vix: "us", fed: null, boc: null };
  var SESN = { grain: "CBOT grains", fx: "FX market", fut: "CME Globex futures", us: "US stock market", bond: "Treasury / bond market", nse: "NSE (India)" };
  function sesOf(k) { return k in SES ? SES[k] : /^ust|s2s10s|ca2y|usca2y/.test(k) ? "bond" : "fut"; }
  var NX = {};
  function nextFlip(ty) {   /* when the session next opens / closes: 15-minute steps, then to the minute; cached a minute */
    var c = NX[ty], now = Date.now(); if (c && now < c.at && now - c.made < 60000) return c;
    var f = MKT[ty], open = !!f(now), t0 = Math.floor(now / 6e4) * 6e4, t = t0 + 6e4, lim = now + 8 * 864e5;
    while (t < lim && !!f(t) === open) t += 9e5;
    if (t >= lim) return (NX[ty] = { open: open, at: Infinity, made: now });
    var x = Math.max(t0 + 6e4, t - 9e5 + 6e4); while (x < t && !!f(x) === open) x += 6e4;   /* first whole minute in the new state */
    return (NX[ty] = { open: open, at: x, made: now });
  }
  function dur(ms) { var s = Math.max(0, Math.round(ms / 1000)), d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60), x = s % 60;
    return d ? d + "d " + h + "h" : h ? h + "h " + ("0" + m).slice(-2) + "m" : m + "m " + ("0" + x).slice(-2) + "s"; }
  function stText(ty) {   /* open → green dot; closed → countdown to the next open and when; holiday → named (market-hours.js) */
    if (!ty || !root.MKT || !MKT[ty]) return null; var now = Date.now(), n = nextFlip(ty), left = n.at - now, fin = isFinite(n.at);
    var day = function (t) { return new Date(t).toLocaleString("en-US", { timeZone: "America/New_York", weekday: "short", hour: "numeric", minute: "2-digit" }); };
    if (n.open) { var ec = MKT.early && MKT.early(ty, now), soon = left < 36e5, eTxt = ec ? (ec.halt ? "halts " : "early close ") + day(n.at).replace(/^\w+ /, "") : "";
      return [soon ? "open soon" : "open", soon ? "Closes in " + dur(left) : "Open" + (ec ? " · " + eTxt : ""), SESN[ty] + " open" + (fin ? " · closes " + day(n.at) + " ET" : "") + (ec ? " · " + ec.n + " schedule" : "")]; }
    var hol = MKT.holiday && MKT.holiday(ty, now, fin ? n.at : now);
    if (hol) return ["hol", "Holiday · " + hol.n + (fin ? " · opens " + (left < 864e5 ? "in " + dur(left) : day(n.at)) : ""), SESN[ty] + " closed for " + hol.n + (fin ? " · opens " + day(n.at) + " ET" : "") + " (exchange holiday calendar)"];
    return ["shut", fin ? "Opens " + day(n.at) + " ET" : "Closed", SESN[ty] + " closed" + (fin ? " · opens " + day(n.at) + " ET (in " + dur(left) + ")" : "") + " (regular hours and exchange holidays, ET)"];   /* compact so it clears the DELAYED badge (owner, Dec 2) */
  }
  function stTick() { [].forEach.call(doc.querySelectorAll("[data-ppst]"), function (e) { var r = stText(e.getAttribute("data-ppst")); if (!r) return; e.className = "pp-st " + r[0]; e.title = r[2]; if (e.textContent !== r[1]) e.textContent = r[1]; }); }
  setInterval(stTick, 1000);
  function fx(v, d) { return v == null || !isFinite(v) ? "—" : Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d }); }
  function sgn(v, u) { if (v == null || !isFinite(v)) return '<i class="pp-na">—</i>'; return '<i class="' + (v > 0 ? "up" : v < 0 ? "dn" : "") + '">' + (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v).toFixed(u === "bp" ? 1 : 2) + (u === "bp" ? " bp" : "%") + "</i>"; }
  var SC = {};
  function modes(k) { var c = SC[k], now = Date.now(); if (!c || now - c.t > 60000 || (!c.S && now - c.t > 5000)) { var S = root.PRICE_CHART && PRICE_CHART.stats ? PRICE_CHART.stats(k) : null; c = SC[k] = { t: now, S: S }; }
    return { S: c.S, n: c.S ? (Object.keys(c.S.ma).length ? 3 : 2) : 1 }; }
  /* auto-rotate (owner, Nov 30 2026): every 30 s each tile moves price → returns → averages, unless pinned (📌) or the pointer is on the panels */
  var PIN = {}; try { PIN = JSON.parse(localStorage.getItem("desk.pp.pin") || "{}") || {}; } catch (e) {}
  setInterval(function () { if (doc.hidden || hero.matches(":hover") || hero.contains(doc.activeElement)) return; var B = doc.getElementById("pulse-bar"); if (!B) return;
    var any = false; [].forEach.call(hero.querySelectorAll(".pp-c[data-ppk]"), function (c) { var k = c.getAttribute("data-ppk"); if (PIN[k]) return; var n = modes(k).n; if (n > 1) { MODE[k] = ((MODE[k] || 0) + 1) % n; any = true; } });
    if (any) { lastH = ""; paintHero(); } }, 30000);
  /* World Markets quotes (world.json): session high/low for the range bar, and the markets the band does not carry */
  function wq(id) { try { var D = root.WORLD && WORLD._data(); return D && D.instruments.filter(function (x) { return x.id === id; })[0] || null; } catch (e) { return null; } }
  var WM = { spx: "spx", ixic: "ixic", dji: "dji", rut: "rut", vix: "vix", usdcad: "usdcad", dxy: "dxy", gold: "gold", silver: "silver", platinum: "platinum", palladium: "palladium", wti: "wti", brent: "brent", natgas: "natgas", corn: "corn", soybeans: "soy", wheat: "wheat" };
  var WN = { eurusd: ["EUR/USD", 5, "fx"], usdjpy: ["USD/JPY", 3, "fx"], gbpusd: ["GBP/USD", 5, "fx"], usdinr: ["USD/INR", 3, "fx"], ndx: ["Nasdaq 100", 2, "us"], heatoil: ["Diesel (ULSD)", 4, "fut"], copper: ["Copper", 4, "fut"] };
  function rbar(k, last) {   /* only when World Markets quotes the same contract the tile shows (prices within 0.3%) */
    var w = WM[k] && wq(WM[k]); if (!w || w.low == null || w.high == null || w.last == null || !(w.high > w.low)) return "";
    var sc = /^(corn|soybeans|wheat)$/.test(k) ? 0.01 : 1, lo = w.low * sc, hi = w.high * sc; if (!isFinite(last) || Math.abs(w.last * sc - last) / last > 0.003) return "";
    var p = Math.max(0, Math.min(100, (last - lo) / (hi - lo) * 100)), d = last >= 1000 ? 2 : last >= 10 ? 2 : 4;
    return '<span class="pp-rg" title="Session range ' + fx(lo, d) + " – " + fx(hi, d) + ' (World Markets)" aria-label="Session low ' + fx(lo, d) + ", high " + fx(hi, d) + '"><i style="left:' + p.toFixed(1) + '%"></i></span>';
  }
  /* FX pairs the browser stream carries tick by tick (OANDA via Finnhub): live price and change vs the feed's previous close */
  var WTK = { eurusd: "OANDA:EUR_USD", usdjpy: "OANDA:USD_JPY", gbpusd: "OANDA:GBP_USD" };
  function wlive(id, w) {
    var o = WTK[id] && root.DESK_TICKS && DESK_TICKS[WTK[id]], open = root.MKT && MKT.fx ? !!MKT.fx() : true;
    if (!o || !(o.p > 0) || !open || Date.now() - o.at > 120000 || !(w.prev_close > 0) || Math.abs(o.p / w.last - 1) > 0.03) return w;
    var x = {}; for (var k in w) x[k] = w[k];
    x.last = o.p; x.chg = o.p - w.prev_close; x.pct = (o.p / w.prev_close - 1) * 100; x.ts = new Date(o.at).toISOString(); x.provider = "live tick (OANDA via Finnhub)"; x._tick = 1;
    if (w.high != null && o.p > w.high) x.high = o.p; if (w.low != null && o.p < w.low) x.low = o.p;
    return x;
  }
  function wcell(id) {
    var w = wq(id), q = WN[id]; if (!w || w.last == null || !q) return ""; w = wlive(id, w); var up = w.pct > 0 ? 1 : w.pct < 0 ? -1 : 0, c = up > 0 ? "up" : up < 0 ? "dn" : "";
    return '<div class="pp-c pp-wc" data-ppk="w:' + id + '" title="' + esc(w.name + " · " + (w.provider || "World Markets") + (w.ts ? " · " + new Date(w.ts).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }) + " ET" : "")) + '">' +
      '<span class="pp-n"><button type="button" class="pp-go u-no" data-ppgo="world" title="Open World Markets">' + esc(q[0]) + "</button></span>" + '<span class="pp-st" data-ppst="' + q[2] + '"></span>' + (w._tick ? '<i hidden data-dkfk="tick"></i>' : "") +
      '<b class="pp-v">' + fx(w.last, q[1]) + '</b><span class="pp-d ' + c + '">' + (w.chg != null ? (w.chg < 0 ? "▼ −" : w.chg > 0 ? "▲ +" : "") + fx(Math.abs(w.chg), q[1]) : "&nbsp;") + "</span>" + (w.pct != null ? '<span class="pp-p ' + c + '">(' + (w.pct > 0 ? "+" : w.pct < 0 ? "−" : "") + Math.abs(w.pct).toFixed(2) + "%)</span>" : "") +
      (w.high > w.low ? '<span class="pp-rg" title="Session range ' + fx(w.low, q[1]) + " – " + fx(w.high, q[1]) + '"><i style="left:' + Math.max(0, Math.min(100, (w.last - w.low) / (w.high - w.low) * 100)).toFixed(1) + '%"></i></span>' : "") + "</div>";
  }
  function cell(B, k) {
    if (k.indexOf("w:") === 0) return wcell(k.slice(2));
    var t = tileOf(B, k); if (!t) return ""; var x = rd(t); if (root.IBKR_LIVE) x = IBKR_LIVE.patch(k, x); var M = modes(k), m = (MODE[k] || 0) % M.n, body;
    if (m === 1) body = '<em class="pp-m">Returns</em><span class="pp-g">' + ["1W", "1M", "3M", "YTD"].map(function (p) { return "<span>" + p + "</span>" + sgn(M.S.r[p], M.S.unit); }).join("") + "</span>";
    else if (m === 2) body = '<em class="pp-m">' + M.S.mt + " vs last</em><span class=\"pp-g\">" + Object.keys(M.S.ma).map(function (n) { var v = M.S.ma[n], up = M.S.last >= v;
      return "<span>" + n + "D</span><i class=\"" + (up ? "up" : "dn") + '" title="' + n + "-day " + M.S.mt + " " + fx(v, M.S.d) + " · last " + (up ? "above" : "below") + '">' + (up ? "▲ " : "▼ ") + fx(v, M.S.d) + "</i>"; }).join("") + "</span>";
    else body = '<b class="pp-v">' + esc(x.v) + (x.ibkr ? '<span class="pp-ib" title="IBKR live price on this computer">IBKR</span>' : "") + '</b><span class="pp-d ' + (x.up > 0 ? "up" : x.up < 0 ? "dn" : "") + '">' + (x.ab ? (/^[−-]/.test(x.ab) ? "▼ " : /^\+/.test(x.ab) ? "▲ " : "") + esc(x.ab) : "&nbsp;") + "</span>" + (x.pc ? '<span class="pp-p ' + (x.up > 0 ? "up" : x.up < 0 ? "dn" : "") + '">(' + esc(x.pc) + ")</span>" : "") + rbar(k, parseFloat(String(x.v).replace(/[^\d.\-]/g, "")));
    var dots = M.n > 1 ? '<span class="pp-dots" aria-hidden="true">' + [0, 1, 2].slice(0, M.n).map(function (j) { return "<u" + (j === m ? ' class="on"' : "") + "></u>"; }).join("") + "</span>" : "";
    return '<div class="pp-c' + (x.sel ? " sel" : "") + (x.old ? " old" : "") + '" data-ppk="' + k + '" role="button" tabindex="0" title="' + esc(x.tip) + (M.n > 1 ? " — click: price → returns → averages" : "") + '">' +
      '<span class="pp-n"><button type="button" class="pp-go u-no" data-ppgo="' + k + '" title="Open the ' + esc(x.n) + ' page">' + esc(x.n) + (x.mo ? " <small>" + esc(x.mo) + "</small>" : "") + "</button>" + '<button type="button" class="pp-x u-no" data-ppchart="' + k + '" title="Open the price chart" aria-label="Open the ' + esc(x.n) + ' price chart">↗</button>' + (M.n > 1 ? '<button type="button" class="pp-pin u-no' + (PIN[k] ? " on" : "") + '" data-pppin="' + k + '" title="' + (PIN[k] ? "Pinned — click to let it rotate again" : "Pin: stop this tile rotating every 30 s") + '" aria-pressed="' + !!PIN[k] + '">📌</button>' : "") + '</span>' + (sesOf(k) ? '<span class="pp-st" data-ppst="' + sesOf(k) + '"></span>' : "") + body + dots + "</div>";
  }
  function curve(B) {
    var P = CURVE.map(function (k) { var t = tileOf(B, k); if (!t) return null; var x = rd(t), v = parseFloat(x.v); return isFinite(v) ? [k.replace("ust", ""), v] : null; }).filter(Boolean);
    if (P.length < 3) return "";
    var lo = Math.min.apply(null, P.map(function (p) { return p[1]; })), hi = Math.max.apply(null, P.map(function (p) { return p[1]; })), W = 220, H = 84, L = 30, R = 6, T = 8, Bm = 18, r = (hi - lo) || 0.1;
    lo -= r * 0.15; hi += r * 0.15; r = hi - lo;
    var X = function (i) { return L + i * (W - L - R) / (P.length - 1); }, Y = function (v) { return T + (hi - v) / r * (H - T - Bm); };
    var g = ""; for (var j = 0; j <= 2; j++) { var v = lo + r * j / 2; g += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + Y(v).toFixed(1) + '" y2="' + Y(v).toFixed(1) + '" class="pp-gl"/><text x="' + (L - 4) + '" y="' + (Y(v) + 3).toFixed(1) + '" class="pp-yl">' + v.toFixed(1) + "%</text>"; }
    var pts = P.map(function (p, i) { return X(i).toFixed(1) + "," + Y(p[1]).toFixed(1); }).join(" ");
    return '<svg class="pp-cv rl-off" viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="US Treasury yield curve now">' + g + '<polyline points="' + pts + '" class="pp-cl"/>' +
      P.map(function (p, i) { return '<circle cx="' + X(i).toFixed(1) + '" cy="' + Y(p[1]).toFixed(1) + '" r="2.6" class="pp-cd"><title>' + p[0] + " " + p[1].toFixed(3) + "%</title></circle><text x=\"" + X(i).toFixed(1) + '" y="' + (H - 4) + '" class="pp-xl">' + p[0] + "</text>"; }).join("") + "</svg>";
  }
  function why(B) { var t = B.querySelector(".pb-tel"); if (!t) return ""; var w = t.querySelector(".wy"), fr = t.querySelector(".fr");
    var wh = ""; if (w) { var cl = w.cloneNode(true); [].forEach.call(cl.querySelectorAll(".wk:not(.br):not(.dt)"), function (e) { if (/^WHY/i.test(e.textContent.trim())) e.remove(); }); wh = cl.innerHTML; }
    return '<div class="pp-why"><b>WHY</b><span class="pp-wt">' + wh + "</span>" + (fr ? '<span class="pp-fr ' + esc(fr.className.replace("fr", "")) + '">' + esc(fr.textContent) + "</span>" : "") + '<button type="button" class="pp-rb u-no" data-ppgo="brief">Read brief ↗</button></div>'; }
  function gspark(k) { var P = root.PRICE_CHART && PRICE_CHART.spark ? PRICE_CHART.spark(k, 30) : null; if (!P || P.length < 3) return "";
    var up = P[P.length - 1] >= P[0], lo = Math.min.apply(null, P), hi = Math.max.apply(null, P), W = 90, H = 26, r = hi - lo || 1;
    return '<svg class="pp-sp ' + (up ? "up" : "dn") + '" viewBox="0 0 ' + W + " " + H + '" preserveAspectRatio="none" aria-hidden="true"><polyline points="' + P.map(function (v, i) { return (i / (P.length - 1) * W).toFixed(1) + "," + (2 + (hi - v) / r * (H - 4)).toFixed(1); }).join(" ") + '"/></svg>'; }
  var FXG = [["fx", "FX Rates", ["usdcad", "dxy", "w:eurusd", "w:usdjpy", "w:gbpusd", "w:usdinr"], "usdcad", '<path d="M4 8h13l-3-3M20 16H7l3 3"/>'],
    ["en", "Crude Oil", ["wti", "brent", "wcs", "brentwti"], "wti", '<path d="M12 3c4 5.5 6 9 6 12a6 6 0 0 1-12 0c0-3 2-6.5 6-12z"/>']];
  var EQG = [["eq", "Equities & Volatility", ["spx", "w:ndx", "ixic", "dji", "rut", "vix"], "spx", '<path d="M4 20V14M9 20V9M14 20v-6M19 20V5M3 20h18"/>']];
  var WSP = { desk: "desk", corn: "grains", soybeans: "grains", wheat: "grains", positioning: "grains", fx: "fx", indices: "eqd", world: "eqd", treasury: "eqd", aidebt: "eqd", macro: "macro",
    overview: "intel", policy: "intel", intel: "intel", usm: "usx", events: "intel", breakouts: "tools", health: "tools", india: "india", usx: "usx",
    earnings: "earn", top6: "earn", pmetals: "earn", oil: "earn", usmkt: "eqd", briefing: "intel" };   /* Earnings: search bar only, no market tiles (owner, Dec 2) */
  function wsNow() { var a = doc.querySelector(".tab-panel.active"); return a ? WSP[a.id.replace("panel-", "")] || "none" : "desk"; }
  var lastH = "";
  function paintHero() {
    var B = doc.getElementById("pulse-bar"); if (!B || !B.querySelector(".pb-t")) return;
    if (hero.parentNode !== B.parentNode || hero.nextSibling !== B) B.parentNode.insertBefore(hero, B);
    /* relevance per menu (owner, Dec 1 2026): Desk carries everything on its own page; every other menu shows only its markets */
    var ws = wsNow(), G = ws === "fx" ? FXG : ws === "eqd" ? EQG : ws === "desk" ? GRP : [];
    if (ws === "earn") { if (lastH !== "-") { hero.innerHTML = ""; lastH = "-"; } return; }   /* Earnings: the search bar alone */
    if (ws === "grains") { var gh = root.DESK_HOME && DESK_HOME.grains ? DESK_HOME.grains() : "";
      var h0 = why(B) + (gh ? '<div class="dk dk-hero">' + gh + "</div>" : ""); if (h0 !== lastH) { hero.innerHTML = h0; lastH = h0; stTick(); } return; }
    var h = why(B) + '<div class="pp-row">' + G.map(function (g) {
      var cells = g[2].map(function (k) { return cell(B, k); }).join(""); if (!cells) return "";
      return '<section class="pp-g pp-' + g[0] + '"><header><span class="pp-ic">' + svg(g[4], 16) + "</span><h3>" + g[1] + '</h3><span class="pp-sw" title="' + esc((rd(tileOf(B, g[3]) || B).n || "") + " · last 30 sessions") + '">' + gspark(g[3]) + "</span></header><div class=\"pp-cs\">" + cells + "</div></section>"; }).join("") + "</div>";
    var rc = RATES.filter(function (k) { return ws !== "macro" || (k !== "fed" && k !== "boc"); }).map(function (k) { return cell(B, k); }).join(""), cv = CURVE.concat(["s2s10s"]).map(function (k) { return cell(B, k); }).join("");
    if ((rc || cv) && (ws === "desk" || ws === "macro")) h += '<section class="pp-g pp-rt"><header><span class="pp-ic">' + svg('<circle cx="12" cy="12" r="9"/><path d="M9 15l6-6M9.5 9.5h.01M14.5 14.5h.01"/>', 16) + "</span><h3>" + (ws === "macro" ? "Bonds &amp; Yield Curves" : "Rates &amp; Yield Curves") + "</h3></header>" +
      '<div class="pp-rtb"><div class="pp-cs pp-rc">' + rc + '</div><div class="pp-ust"><div class="pp-sub">US Treasury yield curve</div><div class="pp-cs">' + cv + "</div></div>" + curve(B) + "</div></section>";
    if (h !== lastH) { var f = doc.activeElement && hero.contains(doc.activeElement) ? doc.activeElement.getAttribute("data-ppk") : null, was = heroVals(); hero.innerHTML = h; lastH = h; stTick(); heroFlash(was); if (f) { var e = hero.querySelector('[data-ppk="' + f + '"]'); if (e) e.focus(); } }
  }
  /* price flash (owner, Dec 18 2026: "the rates used to flash in the background when prices updated"): a tile whose price
     changed since the last paint flashes green (up) or red (down) behind the number */
  function heroVals() { var o = {}; [].forEach.call(hero.querySelectorAll(".pp-c[data-ppk] .pp-v"), function (b) { var v = parseFloat(b.textContent.replace(/[^\d.\-]/g, "")); if (isFinite(v)) o[b.closest(".pp-c").getAttribute("data-ppk")] = v; }); return o; }
  function heroFlash(was) { var now = heroVals(); Object.keys(now).forEach(function (k) { if (!(k in was) || was[k] === now[k]) return;
    var c = hero.querySelector('.pp-c[data-ppk="' + k + '"]'); if (c) c.classList.add(now[k] > was[k] ? "pp-fu" : "pp-fd"); }); }
  var htq = 0; root.addEventListener("desk:tick", function (e) { var s = e.detail && e.detail.s; if (htq || !/^OANDA:(USD_CAD|EUR_USD|USD_JPY|GBP_USD)$/.test(s) || doc.hidden) return;
    htq = setTimeout(function () { htq = 0; var w = wsNow(); if (w === "fx" || w === "desk") paintHero(); }, 400); });
  function cycle(k) { var M = modes(k); MODE[k] = ((MODE[k] || 0) + 1) % M.n; try { localStorage.setItem("desk.pp.mode", JSON.stringify(MODE)); } catch (e) {} lastH = ""; paintHero(); }
  hero.addEventListener("click", function (e) {
    var gk = e.target.closest("[data-ppgo]"); if (gk) { e.stopPropagation(); goKey(gk.getAttribute("data-ppgo")); return; }
    var pn = e.target.closest("[data-pppin]"); if (pn) { e.stopPropagation(); var pk = pn.getAttribute("data-pppin"); if (PIN[pk]) delete PIN[pk]; else PIN[pk] = 1; try { localStorage.setItem("desk.pp.pin", JSON.stringify(PIN)); } catch (x2) {} lastH = ""; paintHero(); return; }
    var x = e.target.closest("[data-ppchart]"); if (x) { e.stopPropagation(); var t = doc.querySelector('#pulse-bar .pb-t[data-pc="' + x.getAttribute("data-ppchart") + '"]'); if (t) t.click(); return; }   /* select + open its chart, as the band tile did */
    var c = e.target.closest(".pp-c"); if (c) cycle(c.getAttribute("data-ppk"));
  });
  hero.addEventListener("keydown", function (e) { var c = (e.key === "Enter" || e.key === " ") && e.target.classList && e.target.classList.contains("pp-c") ? e.target : null; if (c) { e.preventDefault(); cycle(c.getAttribute("data-ppk")); } });

  /* ---------- frame: header on top, page rail on the left ---------- */
  var frame = null;
  function settle() {
    var body = doc.body; if (!body) return;
    body.classList.add("shell");
    var B = doc.getElementById("pulse-bar"), G = doc.getElementById("gnav"), M = doc.querySelector("body > main") || (frame && frame.querySelector("main"));
    if (!hd.parentNode) { var ref = B || G || M; if (ref) ref.parentNode.insertBefore(hd, ref); else body.insertBefore(hd, body.firstChild); }
    var ws = doc.getElementById("ws-btn"), aw = doc.getElementById("ah-ws");
    if (ws && aw && ws.parentNode !== aw) { aw.appendChild(ws); [].forEach.call(ws.querySelectorAll(".ws-s"), function (s) { if (!s.querySelector("svg")) s.insertAdjacentHTML("afterbegin", svg(IC[s.getAttribute("data-ws")] || "", 17)); }); }
    var R = doc.getElementById("ah-r");
    ["dzSw", "themeSw"].forEach(function (id) { var e = doc.getElementById(id); if (e && e.parentNode !== R) R.appendChild(e); });
    if (G) [].forEach.call(G.querySelectorAll(".rc-btn"), function (e) { R.appendChild(e); });
    if (G) [].forEach.call(G.querySelectorAll(".gnav-b[data-gnav]"), function (b) {
      if (b.querySelector(".gi")) return; var id = b.getAttribute("data-gnav"); b.setAttribute("data-label", b.textContent.trim());
      b.insertAdjacentHTML("afterbegin", '<span class="gi">' + svg(IC[id] || IC.overview) + "</span>"); });
    /* body > [rail | page]: the rail is the page row turned vertical */
    if (G && M && !frame) {
      frame = doc.createElement("div"); frame.id = "app-frame";
      var page = doc.createElement("div"); page.id = "app-page";
      G.parentNode.insertBefore(frame, G); frame.appendChild(G); frame.appendChild(page);
      [].slice.call(doc.querySelectorAll("body > nav.tabs, body > #gsub, body > #grains-head, body > main, body > footer.foot")).forEach(function (e) { page.appendChild(e); });
    }
    placeSn(); paintHero(); clock();
  }
  function boot() { settle(); var n = 0, iv = setInterval(function () { settle(); if (++n > 20) clearInterval(iv); }, 500); }
  if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", boot); else boot();
  root.addEventListener("load", function () { setTimeout(settle, 300); });
  root.addEventListener("desk:unlock", function () { setTimeout(settle, 300); });
  setInterval(clock, 1000);
  var ht = 0, MO = new MutationObserver(function () { clearTimeout(ht); ht = setTimeout(function () { placeSn(); paintHero(); }, 150); }), obs = {};
  function watch() { ["pulse-bar", "gnav", "sn"].forEach(function (id) { var e = doc.getElementById(id); if (e && obs[id] !== e) { obs[id] = e; MO.observe(e, { childList: true, subtree: true, attributes: true, attributeFilter: ["class", "aria-current"] }); } }); }
  setInterval(watch, 2000); watch();
  if (root.PRICE_CHART && PRICE_CHART.ready) PRICE_CHART.ready(function () { lastH = ""; paintHero(); });
  /* one left panel (owner, Nov 30 2026): the open menu's pages and sections (shell-nav.js #sn) nest under its rail item */
  var SNI = { corn: "grains", wheat: "grains", soybeans: "grains" };
  function placeSn() {
    var G = doc.getElementById("gnav"), sn = doc.getElementById("sn"); if (!G || !sn) return;
    var act = G.querySelector(".gnav-b[aria-current=page]");
    if (act && sn.previousElementSibling !== act) act.parentNode.insertBefore(sn, act.nextSibling);
    if (!placeSn.css) { placeSn.css = 1; var st = doc.createElement("style"), r = "";
      Object.keys(IC).concat(Object.keys(SNI)).forEach(function (k) { var ic = IC[SNI[k] || k]; if (!ic) return;
        var u = "url(\"data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#000" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + ic + "</svg>") + "\")";
        r += 'body.shell #gnav #sn .sn-p[data-snp="' + k + '"]::before{-webkit-mask:' + u + " center/15px no-repeat;mask:" + u + " center/15px no-repeat}"; });
      st.textContent = r; doc.head.appendChild(st); }
  }
  /* uniform controls: every small text button in a page gets the same size, font and on-state */
  function tagButtons() {
    [].forEach.call(doc.querySelectorAll("main button:not(.u-btn):not(.u-no)"), function (b) {
      var r = b.getBoundingClientRect(); if (!r.width) return;
      var t = (b.textContent || "").trim(), big = b.querySelector("div,p,table,canvas,img,h2,h3,h4,ul,ol");
      if (r.height >= 18 && r.height <= 42 && t.length >= 2 && t.length <= 30 && !big && !/\b(gl|zoom-x|ph-c|gr-tile|sn-k)\b/.test(b.className)) b.classList.add("u-btn"); else b.classList.add("u-no");
    });
  }
  var tbT = 0, mm = doc.querySelector("main"); if (mm) new MutationObserver(function () { clearTimeout(tbT); tbT = setTimeout(tagButtons, 400); }).observe(mm, { childList: true, subtree: true }); setTimeout(tagButtons, 800);
  /* ---------- where each market's own page is (tile title click) ---------- */
  var GO = { corn: ["corn", "overview", "grains"], soybeans: ["soybeans", "overview", "grains"], wheat: ["wheat", "overview", "grains"], usdcad: ["fx", null, "fx"], dxy: ["fx", null, "fx"],
    ca2y: ["fx", null, "fx"], usca2y: ["fx", null, "fx"], fed: ["policy", null, "policy"], boc: ["policy", null, "policy"], brief: ["briefing", null, "overview"],
    spx: ["indices", null, "indices"], ixic: ["indices", null, "indices"], dji: ["indices", null, "indices"], rut: ["indices", null, "indices"], vix: ["indices", null, "indices"] };
  GO.treasury = ["treasury", null, "treasury"]; GO.events = ["events", null, "events"]; GO.usx = ["usx", null, "usx"]; GO.india = ["india", null, "india"]; GO.world = ["world", null, "world"]; GO["fx:ysm"] = ["fx", "ysm", "fx"];
  function goKey(k) { if (!GO[k] && /^fx:/.test(k)) k = "usdcad"; var g = GO[k] || (/^ust|s2s10s/.test(k) ? ["world", null, "world"] : ["world", null, "world"]);
    var b = doc.querySelector('#gnav .gnav-b[data-gnav="' + g[2] + '"]'); if (b) b.click();
    if (root.DESK_NAV) setTimeout(function () { DESK_NAV.go(g[0], g[1], g[2]); }, 60); root.scrollTo({ top: 0, behavior: "smooth" }); }

  /* ---------- keyboard + quick jump (owner brief): 1–7 tabs, B breakouts, H health, / or ⌘K search ---------- */
  function ws(i) { var b = doc.querySelectorAll("#ah-ws .ws-s")[i]; if (b) b.click(); }
  function gname(g) { var b = doc.querySelector('#gnav .gnav-b[data-gnav="' + g + '"]'); return b ? (b.getAttribute("data-label") || b.textContent.trim()) : g; }
  var pal = null;
  function palette(open) {
    if (!pal) { pal = doc.createElement("div"); pal.id = "ah-pal"; pal.hidden = true; pal.setAttribute("role", "dialog"); pal.setAttribute("aria-label", "Jump to a page");
      pal.innerHTML = '<div class="pal-b"><input type="search" placeholder="Jump to… (page, section, market)" aria-label="Jump to"><ul role="listbox"></ul><p>↑ ↓ to move · Enter to open · Esc to close · keys 1–7 switch tabs, B Breakouts, H Health</p></div>';
      doc.body.appendChild(pal); var inp = pal.querySelector("input");
      inp.addEventListener("input", function () { list(inp.value); });
      pal.addEventListener("click", function (e) { if (e.target === pal) palette(false); var li = e.target.closest("li[data-i]"); if (li) pick(+li.getAttribute("data-i")); });
      inp.addEventListener("keydown", function (e) { var L = pal.querySelectorAll("li"), c = pal.querySelector("li.on"), i = c ? [].indexOf.call(L, c) : -1;
        if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); i = Math.max(0, Math.min(L.length - 1, i + (e.key === "ArrowDown" ? 1 : -1))); [].forEach.call(L, function (x, j) { x.classList.toggle("on", j === i); }); if (L[i]) L[i].scrollIntoView({ block: "nearest" }); }
        else if (e.key === "Enter" && c) pick(+c.getAttribute("data-i")); else if (e.key === "Escape") palette(false); }); }
    pal.hidden = !open; if (open) { var inp2 = pal.querySelector("input"); inp2.value = ""; list(""); setTimeout(function () { inp2.focus(); }, 0); }
  }
  var PL = [];
  function list(q) {
    var M = root.GNAV_MAP || {}; PL = [];
    Object.keys(M).forEach(function (g) { M[g].forEach(function (e) { PL.push({ g: g, p: e[0], s: e[1], t: (g === "grains" ? "" : gname(g) + " › ") + e[2], d: e[3] || "" }); }); });
    ["corn", "soybeans", "wheat"].forEach(function (k) { [["overview", "Overview"], ["deriv", "Derivatives"], ["inputs", "Input costs"], ["fund", "Fundamentals USDA"], ["prices", "Prices"]].forEach(function (x) { PL.push({ g: "grains", p: k, s: x[0], t: k[0].toUpperCase() + k.slice(1) + " › " + x[1], d: "" }); }); });
    q = q.toLowerCase().trim(); var L = PL.map(function (x, i) { x.i = i; return x; }).filter(function (x) { return !q || (x.t + " " + x.d).toLowerCase().indexOf(q) >= 0; }).slice(0, 40);
    pal.querySelector("ul").innerHTML = L.map(function (x, j) { return '<li role="option" data-i="' + x.i + '"' + (j ? "" : ' class="on"') + "><b>" + esc(x.t) + "</b>" + (x.d ? "<span>" + esc(x.d) + "</span>" : "") + "</li>"; }).join("") || "<li>No match</li>";
  }
  function pick(i) { var x = PL[i]; if (!x) return; palette(false); var b = doc.querySelector('#gnav .gnav-b[data-gnav="' + x.g + '"]'); if (b) b.click(); if (root.DESK_NAV) setTimeout(function () { DESK_NAV.go(x.p, x.s, x.g); }, 60); }
  doc.addEventListener("keydown", function (e) {
    var t = e.target, typing = t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
    if ((e.key === "k" || e.key === "K") && (e.metaKey || e.ctrlKey)) { e.preventDefault(); palette(!pal || pal.hidden); return; }
    if (typing || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === "/") { e.preventDefault(); palette(true); return; }
    if (/^[1-9]$/.test(e.key)) { ws(+e.key - 1); return; }
    if (e.key === "b" || e.key === "B") { var bb = doc.querySelector('#gnav .gnav-b[data-gnav="breakouts"]'); if (bb) bb.click(); return; }
    if (e.key === "h" || e.key === "H") { var hb = doc.querySelector('#gnav .gnav-b[data-gnav="health"]'); if (hb) hb.click(); }
  });

  /* ---------- system health pill (health.json, every 10 min): providers up / total; click → System Health ---------- */
  function healthPill() {
    var R = doc.getElementById("ah-r"); if (!R) return; var e = doc.getElementById("ah-hp");
    if (!e) { e = doc.createElement("button"); e.type = "button"; e.id = "ah-hp"; e.className = "ah-hp u-no"; e.addEventListener("click", function () { var hb = doc.querySelector('#gnav .gnav-b[data-gnav="health"]'); if (hb) hb.click(); });
      var k = doc.createElement("button"); k.type = "button"; k.className = "ah-k u-no"; k.title = "Jump to any page (/ or Ctrl/⌘ K)"; k.innerHTML = "⌕ <kbd>/</kbd>"; k.addEventListener("click", function () { palette(true); });
      R.insertBefore(k, R.firstChild); R.insertBefore(e, k.nextSibling); }
    var H = root.HEALTH && HEALTH.data ? HEALTH.data() : null, a = H && H.api, sc = a && a.score;
    if (!sc) { e.className = "ah-hp u-no off"; e.innerHTML = "<u></u>FEEDS —"; e.title = "System health: loading"; return; }
    var st = a.status === "green" ? "ok" : a.status === "amber" ? "warn" : "bad";
    e.className = "ah-hp u-no " + st; e.innerHTML = "<u></u>FEEDS " + sc.providers_up + "/" + sc.providers;
    e.title = "Data providers up " + sc.providers_up + " of " + sc.providers + " · " + (sc.stale || 0) + " stale feed(s) · success " + sc.success_rate + "% · checked " + new Date(H.updated_at).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }) + " ET — click for System Health";
  }
  function hLoad() { if (root.HEALTH && HEALTH.load && !root.DESK_LOCKED) { var p = HEALTH.load(); if (p && p.then) p.then(healthPill); } }
  setTimeout(function () { healthPill(); hLoad(); }, 4000); setInterval(hLoad, 600000); setInterval(healthPill, 15000);

  /* ---------- Desk is the landing screen of every new visit; on Desk the market panels fold to the WHY strip ---------- */
  /* Grains isolation (owner brief, Dec 1 2026): on Corn / Soybeans / Wheat only grain markets show, with a sticky commodity
     switcher that keeps the section you are on */
  var GSW = null;
  function gsw(on, cur) {
    if (!GSW) { GSW = doc.createElement("div"); GSW.id = "gsw"; GSW.setAttribute("role", "group"); GSW.setAttribute("aria-label", "Commodity");
      GSW.addEventListener("click", function (e) { var b = e.target.closest("[data-gsw]"); if (!b) return; var k = b.getAttribute("data-gsw"), a = doc.querySelector(".tab-panel.active"), sb = a && /^panel-(corn|soybeans|wheat)$/.test(a.id) && a.querySelector('.subbtn[aria-selected="true"]');   /* from a non-commodity grains page: that grain's overview */
        if (root.DESK_NAV) DESK_NAV.go(k, sb ? sb.getAttribute("data-sub") : "overview", "grains", true); }); }
    var pg = doc.getElementById("app-page"), m = pg && pg.querySelector("main"); if (pg && m && GSW.parentNode !== pg) pg.insertBefore(GSW, m);
    GSW.hidden = !on; if (!on) return;
    var h = [["corn", "Corn", "ZC"], ["soybeans", "Soybeans", "ZS"], ["wheat", "Wheat", "ZW"]].map(function (g) { return '<button type="button" class="u-no" data-gsw="' + g[0] + '" aria-pressed="' + (cur === g[0]) + '">' + g[1] + " <small>(" + g[2] + ")</small></button>"; }).join("");
    if (GSW._h !== h) { GSW.innerHTML = h; GSW._h = h; }
  }
  function onDesk() { var a = doc.querySelector(".tab-panel.active"), id = a ? a.id.replace("panel-", "") : "", gr = /^(corn|soybeans|wheat)$/.test(id);
    doc.body.classList.toggle("on-desk", id === "desk"); doc.body.classList.toggle("on-india", id === "india"); doc.body.classList.toggle("on-grains", gr);
    gsw(gr || wsNow() === "grains" || id === "positioning", id); brk();   /* owner, Dec 4: the commodity switch never disappears inside the Grains menu */ var w = wsNow(); if (w !== LWS) { LWS = w; paintHero(); } }
  var LWS = "";
  /* Breakouts as a header trigger (Tools pill folds into it): live count of today's events */
  /* the Breakouts header button is removed (owner, Dec 15 2026); Breakouts stays on the Desk and behind the B key */
  function brk() { var o = doc.getElementById("ah-bk"); if (o) o.remove(); }
  function brkOld() { var R = doc.getElementById("ah-r"), hp = doc.getElementById("ah-hp"); if (!R || !hp) return; var e = doc.getElementById("ah-bk");
    if (!e) { e = doc.createElement("button"); e.type = "button"; e.id = "ah-bk"; e.className = "ah-hp u-no bk"; e.title = "Breakouts scanner (B)"; e.addEventListener("click", function () { var b = doc.querySelector('#gnav .gnav-b[data-gnav="breakouts"]'); if (b) b.click(); }); R.insertBefore(e, hp); }
    var D = root.BREAKOUTS && BREAKOUTS.data && BREAKOUTS.data(), n = D && D.events ? D.events.length : null, h = "⚡ BREAKOUTS" + (n != null ? " <b>" + n + (n >= 600 ? "+" : "") + "</b> <small>today</small>" : "");
    /* say what it is (owner, Dec 15 2026: "don't even know what it is for") */
    var tt = "Breakouts scanner — open it with a click or the B key.\n" + (n != null ? (n >= 600 ? "600+ (the scanner keeps the latest 600)" : n) + " price events so far today: " : "Price events: ") +
      "new day / 52-week highs and lows and moving-average crossings across the S&P 100, your watchlist, North American indexes and currencies.\nYahoo prices, about 15 min delayed; scanned every 5 min on weekdays.";
    if (e.title !== tt) e.title = tt;
    if (e._h !== h) { e.innerHTML = h; e._h = h; } }
  setInterval(onDesk, 500);
  /* link guard (security review, Dec 18 2026): links built from feed data (news, prediction markets, filings) only ever open
     http(s) / mailto / in-page targets; a javascript: or data: URL injected upstream never runs */
  doc.addEventListener("click", function (e) { var a = e.target.closest && e.target.closest("a[href]"); if (!a) return;
    var h = (a.getAttribute("href") || "").replace(/[\u0000-\u0020]/g, "").toLowerCase(); if (/^(javascript|data|vbscript):/.test(h)) { e.preventDefault(); e.stopPropagation(); } }, true);
  function land() { var done = false; try { done = sessionStorage.getItem("desk.landed") === "1"; } catch (e) {} if (done) return;
    var b = doc.querySelector('#gnav .gnav-b[data-gnav="desk"]'); if (!b) { setTimeout(land, 300); return; } b.click(); try { sessionStorage.setItem("desk.landed", "1"); } catch (e) {} }
  root.addEventListener("load", function () { setTimeout(land, 1500); }); if (doc.readyState === "complete") setTimeout(land, 1500);
  root.SHELL = { settle: settle, hero: function () { lastH = ""; paintHero(); }, ws: wsNow, tag: tagButtons, status: stText, tick: stTick, go: goKey, modes: modes, palette: palette };
})(window);
/* grain overview in two columns (owner terminal brief, Nov 30 2026): with every section shown, the chart, forecast fan,
   performance and seasonality run down a 65% column and the KPI dashboard, evidence, insight, volatility cone and Ask Claude
   down a 35% column; the five-number KPI strip spans both. One section chosen = the single column as before. */
(function (root) {
  "use strict";
  var doc = root.document, RIGHT = { snap: 1, evidence: 1, insight: 1, ask: 1 }, t = 0;
  /* priority (owner, Dec 1 2026): futures chart and volatility cone lead the wide column; KPIs lead the narrow one */
  var PRI = ["chart", "cone", "signals", "perf", "season", "snap", "evidence", "insight", "ask"];
  function colOf(el) { var s = el.getAttribute("data-sec"); if (el.classList.contains("kpi-strip") || el.classList.contains("gm-tile")) return null; if (RIGHT[s]) return "r"; return "l"; }
  function lay() {
    ["corn", "wheat", "soybeans"].forEach(function (g) {
      var S = doc.querySelector("#panel-" + g + ' [data-subpanel="overview"]'); if (!S) return;
      var L = S.querySelector(":scope > .gl-l"), R = S.querySelector(":scope > .gl-r");
      if (!L) { L = doc.createElement("div"); L.className = "gl-col gl-l"; S.appendChild(L); }
      if (!R) { R = doc.createElement("div"); R.className = "gl-col gl-r"; S.appendChild(R); }
      [L, R].forEach(function (c) { if (c.hasAttribute("data-sec")) { c.removeAttribute("data-sec"); c.removeAttribute("data-sec-lab"); } c.classList.remove("st-off"); });
      [].slice.call(S.children).forEach(function (el) { if (el === L || el === R || !el.getAttribute("data-sec") || el.classList.contains("st-nav")) return; var c = colOf(el); if (c) (c === "l" ? L : R).appendChild(el); });
      [L, R].forEach(function (c) { var K = [].slice.call(c.children), rk = function (e) { var i = PRI.indexOf(e.getAttribute("data-sec")); return i < 0 ? 99 : i; };
        var sorted = K.slice().sort(function (a, b) { return rk(a) - rk(b) || K.indexOf(a) - K.indexOf(b); }); if (sorted.some(function (e, i) { return e !== K[i]; })) sorted.forEach(function (e) { c.appendChild(e); }); });
      if (S.lastElementChild !== R) { S.appendChild(L); S.appendChild(R); }
      var tiles = S.querySelectorAll(".gl-col > [data-sec]"), all = tiles.length && ![].some.call(S.querySelectorAll("[data-sec]"), function (e) { return e.classList.contains("st-off") && !e.classList.contains("st-nav"); });
      S.classList.toggle("gl-on", !!all);
    });
  }
  function soon() { clearTimeout(t); t = setTimeout(lay, 120); }
  /* lay out in the observer itself (before the browser paints) so a re-drawn overview never shows a one-frame layout and then
     jumps; its own moves are discarded from the queue (owner Dec 2: commodity switch on the cone must be smooth) */
  var OBS = [];
  function now() { if (lay.busy) return; lay.busy = 1; try { lay(); } catch (e) {} OBS.forEach(function (o) { o.takeRecords(); }); lay.busy = 0; }
  ["corn", "wheat", "soybeans"].forEach(function (g) { var P = doc.getElementById("panel-" + g); if (P && root.MutationObserver) { var o = new MutationObserver(now); OBS.push(o); o.observe(P, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] }); } });
  root.addEventListener("load", soon); setTimeout(lay, 1500);
})(window);

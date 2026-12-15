/* market-ui.js — INDIA MARKETS and US MARKETS tabs (owner briefs, Dec 1 2026): market pulse, index radar, sector strength,
   fresh highs & lows, an index detail view and (India) an index Breakouts tab.
   Data: <market>.json on its own branch (`india`, `usx`), written by scripts/markets.py every 15 min in the exchange session plus
   an end-of-day pass. Values come from Yahoo Finance (delayed; for India not an NSE licensed feed) and every section shows its
   status (DELAYED · EOD · STALE), source time in ET and source. Nothing here is estimated: an index without daily history shows
   only its session figures and stays out of the breakout scanner.
   India: institutional flows, F&O participant positions, bulk/block deals and stock-level scanners need NSE reports and are not
   shown until a permitted source is in place. */
(function (root) {
  "use strict";
  var MK = {
    india: { panel: "india", branch: "india", file: "india.json", ses: "nse", title: "India Markets", sub: "NSE &amp; BSE indices", locale: "en-IN", pulse: ["nifty50", "banknifty", "sensex", "indiavix"],
             strength: ["sector", "bank"], strTitle: "Sectoral and banking indices", tabs: [["overview", "Overview"], ["breakouts", "Breakouts"], ["fiidii", "FII / DII"], ["flows", "FPI flows"], ["options", "Options chain"], ["deriv", "Derivatives insights"], ["vol", "Volatility &amp; ranges"], ["stockoi", "Stock OI"], ["hilo", "Highs & lows"], ["deals", "Bulk & block"]], flows: { branch: "inflows", file: "inflows.json" },
             src: "Yahoo Finance (delayed)", wait: "The data job runs every 15 minutes in the NSE session; the page fills in on its first run." },
    us: { panel: "usx", branch: "usx", file: "usx.json", ses: "us", title: "US Markets", sub: "US indices &amp; S&amp;P 500 sectors", locale: "en-US", pulse: ["spx", "ndx", "dji", "vix"],
          strength: ["sector"], strTitle: "S&amp;P 500 sectors (Select Sector SPDR ETFs)", tabs: [["overview", "Overview"], ["options", "Options chain"], ["vol", "Volatility &amp; ranges"], ["svol", "Stock volatility"]],
          src: "Yahoo Finance (delayed)", wait: "The data job runs every 15 minutes in the NYSE session; the page fills in on its first run." }
  };
  Object.keys(MK).forEach(function (key) { page(key, MK[key]); });
  function page(KEY, C) {
  var doc = root.document, REPO = (root.LIVE_CONFIG && root.LIVE_CONFIG.liveRepo) || "anirudhpdoshi/AGRITrade";
  var RAW = "https://raw.githubusercontent.com/" + REPO + "/" + C.branch + "/" + C.file, API = "https://api.github.com/repos/" + REPO + "/contents/" + C.file + "?ref=" + C.branch;
  var D = null, lastTry = 0, err = null, lastH = "";
  var V = { per: "1D", sel: null, cp: "1Y", tab: "overview", bl: "prev_week", bd: "high", bs: "all", th: 1, sk: "all" };
  try { Object.assign(V, JSON.parse(localStorage.getItem("desk." + KEY) || "{}")); V.sel = null; } catch (e) {}
  if (!C.tabs.some(function (t) { return t[0] === V.tab; })) V.tab = "overview";
  function save() { try { localStorage.setItem("desk." + KEY, JSON.stringify({ per: V.per, cp: V.cp, tab: V.tab, bl: V.bl, bd: V.bd, bs: V.bs, th: V.th, sk: V.sk })); } catch (e) {} }
  function esc(s) { return root.DeskCore ? DeskCore.esc(s) : String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function nf(v, d) { return v == null || !isFinite(v) ? "—" : (+v).toLocaleString(C.locale, { minimumFractionDigits: d, maximumFractionDigits: d }); }
  function sg(v, d, u) { return v == null || !isFinite(v) ? "—" : (v > 0 ? "+" : v < 0 ? "−" : "") + nf(Math.abs(v), d) + (u || ""); }
  function cls(v) { return v > 0 ? "up" : v < 0 ? "dn" : ""; }
  function et(iso, withDay) { if (!iso) return ""; return new Date(iso).toLocaleString("en-US", { timeZone: "America/New_York", month: withDay ? "short" : undefined, day: withDay ? "numeric" : undefined, hour: "numeric", minute: "2-digit" }) + " ET"; }
  function P() { return doc.getElementById("panel-" + C.panel); }
  function active() { var p = P(); return !!(p && p.classList.contains("active")); }
  function byId(id) { return D && (D.indices || []).filter(function (x) { return x.id === id; })[0]; }
  function grp(g) { return D ? (D.indices || []).filter(function (x) { return x.group === g; }) : []; }

  function load(force) {
    if (!force && Date.now() - lastTry < 60000) return; lastTry = Date.now();
    fetch(RAW + "?t=" + Date.now(), { cache: "no-store" }).then(function (r) { if (!r.ok) throw r.status; return r.json(); })
      .catch(function () { return fetch(API, { headers: { Accept: "application/vnd.github.raw" }, cache: "no-store" }).then(function (r) { if (!r.ok) throw r.status; return r.json(); }); })
      .then(function (j) { D = j; err = null; lastH = ""; paint(); })
      .catch(function (e) { err = e; lastH = ""; paint(); });
  }

  /* FPI flows (NSDL) — own branch, loaded when the tab is opened */
  var FD = null, fTry = 0, fErr = null;
  function loadF() { if (!C.flows || Date.now() - fTry < 10 * 6e4) return; fTry = Date.now();
    var u = "https://raw.githubusercontent.com/" + REPO + "/" + C.flows.branch + "/" + C.flows.file;
    fetch(u + "?t=" + Date.now(), { cache: "no-store" }).then(function (r) { if (!r.ok) throw r.status; return r.json(); })
      .catch(function () { return fetch("https://api.github.com/repos/" + REPO + "/contents/" + C.flows.file + "?ref=" + C.flows.branch, { headers: { Accept: "application/vnd.github.raw" }, cache: "no-store" }).then(function (r) { if (!r.ok) throw r.status; return r.json(); }); })
      .then(function (j) { FD = j; fErr = null; lastH = ""; paint(); }).catch(function (e) { fErr = e; lastH = ""; paint(); }); }

  /* ---------- pieces ---------- */
  function spark(v, up) {
    if (!v || v.length < 2) return "";
    var lo = Math.min.apply(null, v), hi = Math.max.apply(null, v), W = 120, H = 28, n = v.length;
    var pts = v.map(function (x, i) { return (i / (n - 1) * W).toFixed(1) + "," + (hi > lo ? (H - 2 - (x - lo) / (hi - lo) * (H - 4)) : H / 2).toFixed(1); }).join(" ");
    return '<svg class="in-sp rl-off" viewBox="0 0 ' + W + " " + H + '" preserveAspectRatio="none" aria-hidden="true"><polyline points="' + pts + '" fill="none" stroke="' + (up > 0 ? "#34d27b" : up < 0 ? "#ff6b6b" : "#5aa9ff") + '" stroke-width="1.6" vector-effect="non-scaling-stroke"/></svg>';
  }
  function range(lo, hi, v, d) { if (lo == null || hi == null || !(hi > lo)) return ""; var p = Math.max(0, Math.min(100, (v - lo) / (hi - lo) * 100));
    return '<div class="dk-rg"><span>L ' + nf(lo, d) + '</span><i><b style="width:' + p.toFixed(1) + '%"></b><em style="left:' + p.toFixed(1) + '%"></em></i><span>H ' + nf(hi, d) + "</span></div>"; }
  var FL = [["new_52w_high", "52W HIGH", "up"], ["above_prev_month_high", "> prev-month high", "up"], ["above_prev_week_high", "> prev-week high", "up"],
    ["new_52w_low", "52W LOW", "dn"], ["below_prev_month_low", "< prev-month low", "dn"], ["below_prev_week_low", "< prev-week low", "dn"]];
  function chips(r) { var f = r.flags || {}, out = [], hiDone = false, loDone = false;
    FL.forEach(function (x) { if (!f[x[0]]) return; if (x[2] === "up") { if (hiDone) return; hiDone = true; } else { if (loDone) return; loDone = true; } out.push('<span class="in-ch ' + x[2] + '">' + x[1] + "</span>"); });
    return out.join(""); }
  function tile(r, big) {
    var d = r.id === "indiavix" ? 2 : 2, dir = r.pct > 0 ? 1 : r.pct < 0 ? -1 : 0;
    var w = r.w52 ? '<div class="in-w52"><span title="Distance below the 52-week high">' + sg(r.w52.pct_from_high, 1, "%") + " vs 52W high</span><span>" + sg(r.w52.pct_from_low, 1, "%") + " vs low</span></div>" : "";
    return '<div class="dk-c dk-gc in-t ' + (dir > 0 ? "t-up" : dir < 0 ? "t-dn" : "t-fl") + (big ? " in-big" : "") + '" role="button" tabindex="0" data-qk="m:' + r.id + '" data-inx="' + r.id + '" title="' + esc(r.name + " · " + r.sym + " · open the detail view") + '">' +
      '<div class="dk-h"><span class="pp-st" data-ppst="' + C.ses + '"></span><b class="dk-t">' + esc(r.short) + "</b></div>" +
      '<b class="dk-v">' + nf(r.last, d) + '</b><span class="dk-d ' + cls(r.pct) + '">' + (dir > 0 ? "▲ " : dir < 0 ? "▼ " : "") + sg(r.chg, 2) + " (" + sg(r.pct, 2, "%") + ")</span>" +
      spark(r.spark, dir) + range(r.low, r.high, r.last, d) +
      '<div class="in-pc">Prev close <b>' + nf(r.prev_close, d) + "</b>" + (r.quality ? ' <span class="in-q q-' + r.quality.toLowerCase() + '">' + r.quality + "</span>" : "") + "</div>" + w +
      (chips(r) ? '<div class="in-chs">' + chips(r) + "</div>" : "") + "</div>";
  }
  function sec(id, title, body, head, note) { return '<section class="dk-q dk-sec in-' + id + '"><header><h3>' + title + "</h3>" + (head || "") + "</header>" + body + (note ? '<p class="in-note">' + note + "</p>" : "") + "</section>"; }

  /* ---------- sections ---------- */
  function headStrip() {
    var S = D.session || {}, h = D.health || {}, q = (byId(C.pulse[0]) || {}).quality || "";
    var tabs = C.tabs.length > 1 ? '<span class="dk-tg in-tabs" role="tablist">' + C.tabs.map(function (t) { return '<button type="button" role="tab" class="u-no" data-intab="' + t[0] + '" aria-pressed="' + (V.tab === t[0]) + '">' + t[1] + "</button>"; }).join("") + "</span>" : "";
    return '<div class="in-hd"><div><h2>' + C.title + '</h2><span class="in-sub">' + C.sub + " · " + esc(S.hours || "") + (KEY === "india" ? ' <small>(' + istET() + ")</small>" : "") + "</span>" + tabs + "</div>" +
      '<div class="in-meta"><span class="pp-st" data-ppst="' + C.ses + '"></span>' + (KEY !== "india" && root.MKT && MKT.usSess ? (function () { var x = MKT.usSess(); return x && x !== "regular" ? '<span class="in-q" title="US stocks and ETFs trade 23/5 on Nasdaq and NYSE Arca from Dec 6 2026. Index levels are calculated in the core session only; the free feed here carries no overnight stock prints, so index tiles hold the last close while E-mini futures stay live.">' + { overnight: "Stocks: overnight session (9 PM–4 AM ET)", pre: "Stocks: pre-market (4–9:30 AM ET)", post: "Stocks: after-hours (4–8 PM ET)" }[x] + "</span>" : ""; })() : "") + (q ? '<span class="in-q q-' + q.toLowerCase() + '">' + q + "</span>" : "") +
      "<span>Updated " + et(D.updated_at, true) + "</span><span>" + (h.ok || 0) + "/" + (h.expected || 0) + " indices</span><span class=\"in-src\" title=\"" + esc(D.provider || "") + "\">Source: " + C.src + "</span></div></div>";
  }
  function istET() { var t = new Date(); t.setUTCHours(3, 45, 0, 0); var a = t.toLocaleTimeString("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "2-digit" }); t.setUTCHours(10, 0, 0, 0);
    return a + "–" + t.toLocaleTimeString("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "2-digit" }) + " ET"; }
  function pulse() {
    var tiles = C.pulse.map(byId).filter(Boolean).map(function (r) { return tile(r, true); }).join("");
    var rest = (D.indices || []).filter(function (x) { return x.group !== "pulse" && x.pct != null; }), up = rest.filter(function (x) { return x.pct > 0; }).length, dn = rest.filter(function (x) { return x.pct < 0; }).length, un = rest.length - up - dn;
    var sect = strGroups().filter(function (x) { return x.pct != null; }).sort(function (a, b) { return b.pct - a.pct; });
    var lead = sect.slice(0, 3), lag = sect.slice(-3).reverse();
    var li = function (x) { return '<li data-inx="' + x.id + '"><span>' + esc(x.short) + '</span><b class="' + cls(x.pct) + '">' + sg(x.pct, 2, "%") + "</b></li>"; };
    var br = rest.length ? '<div class="dk-gc in-br t-fl"><div class="dk-h"><b class="dk-t">Index breadth</b></div><div class="in-brn"><b class="up">' + up + '</b> up · <b class="dn">' + dn + "</b> down" + (un ? " · " + un + " flat" : "") + "</div>" +
      '<div class="in-bar"><i class="up" style="width:' + (up / rest.length * 100).toFixed(1) + '%"></i><i class="dn" style="width:' + (dn / rest.length * 100).toFixed(1) + '%"></i></div>' +
      '<div class="in-ll"><div><small>Leading sectors</small><ul>' + lead.map(li).join("") + '</ul></div><div><small>Lagging sectors</small><ul>' + lag.map(li).join("") + "</ul></div></div>" +
      '<p class="in-note">Counts the ' + rest.length + " indices on this page that moved today — index breadth, not advancing/declining stocks.</p></div>" : "";
    return sec("pulse", esc(((D.groups || [])[0] || [0, "Market pulse"])[1]), '<div class="dk-tiles in-pt">' + tiles + br + "</div>");
  }
  function radar() {
    return (D.groups || []).filter(function (g) { return g[0] !== "pulse"; }).map(function (g) {
      var L = grp(g[0]); if (!L.length) return "";
      return sec("g-" + g[0], esc(g[1]) + " <small>" + L.length + " indices</small>", '<div class="dk-tiles">' + L.map(function (r) { return tile(r); }).join("") + "</div>");
    }).join("");
  }
  function strGroups() { var o = []; C.strength.forEach(function (g) { o = o.concat(grp(g)); }); return o; }
  var PER = [["1D", "Today"], ["1W", "1W"], ["1M", "1M"], ["3M", "3M"], ["YTD", "YTD"], ["1Y", "1Y"]];
  function strength() {
    var L = strGroups().map(function (x) { return { r: x, v: V.per === "1D" ? x.pct : x.returns && x.returns[V.per] }; }).filter(function (o) { return o.v != null; }).sort(function (a, b) { return b.v - a.v; });
    if (!L.length) return "";
    var mx = Math.max.apply(null, L.map(function (o) { return Math.abs(o.v); })) || 1;
    var head = '<span class="dk-tg in-per" role="group" aria-label="Period">' + PER.map(function (p) { return '<button type="button" class="u-no" data-inper="' + p[0] + '" aria-pressed="' + (V.per === p[0]) + '">' + p[1] + "</button>"; }).join("") + "</span>";
    var rows = L.map(function (o, i) { var w = Math.abs(o.v) / mx * 50;
      return '<li data-inx="' + o.r.id + '"><span class="in-rk">' + (i + 1) + "</span><span class=\"in-nm\">" + esc(o.r.short) + '</span><span class="in-bx"><i class="' + cls(o.v) + '" style="' + (o.v >= 0 ? "left:50%" : "right:50%") + ";width:" + w.toFixed(1) + '%"></i></span><b class="' + cls(o.v) + '">' + sg(o.v, 2, "%") + "</b></li>"; }).join("");
    return sec("str", "Sector strength", '<ol class="in-sl">' + rows + "</ol>", head, C.strTitle + " ranked by return over the chosen period (close-to-close; today = change from the previous close).");
  }
  function fresh() {
    var L = (D.indices || []).filter(function (r) { var f = r.flags || {}; return Object.keys(f).some(function (k) { return f[k]; }); });
    var row = function (r) { return '<li data-inx="' + r.id + '"><span class="in-nm">' + esc(r.short) + "</span>" + chips(r) + '<b class="' + cls(r.pct) + '">' + sg(r.pct, 2, "%") + "</b></li>"; };
    var hi = L.filter(function (r) { var f = r.flags; return f.new_52w_high || f.above_prev_month_high || f.above_prev_week_high; }), lo = L.filter(function (r) { var f = r.flags; return f.new_52w_low || f.below_prev_month_low || f.below_prev_week_low; });
    if (!hi.length && !lo.length) return "";
    return sec("fr", "Fresh highs &amp; lows <small>today vs completed prior periods</small>", '<div class="in-fr"><div><h4>Breaking higher</h4>' + (hi.length ? "<ul>" + hi.map(row).join("") + "</ul>" : '<p class="in-note">None today.</p>') +
      "</div><div><h4>Breaking lower</h4>" + (lo.length ? "<ul>" + lo.map(row).join("") + "</ul>" : '<p class="in-note">None today.</p>') + "</div></div>",
      "", "Today's high (low) tested against the previous completed week, month and 52 weeks, today excluded. Intraday until the close, then the day's final range.");
  }
  /* ---------- breakouts tab: index-level scanner (owner, Dec 1 2026) ----------
     Each index's today's range against its previous completed week, month, 20 sessions and 52 weeks (today excluded); the
     time is the first 5-min bar beyond the level; "holding" = last value still beyond it, "failed" = back inside; "near" =
     within the chosen distance and not yet broken. Intraday until the close, then the day's final range and close. */
  var BL = [["prev_week", "Previous week"], ["prev_month", "Previous month"], ["d20", "20 sessions"], ["w52", "52 weeks"]];
  function breakouts() {
    var all = (D.indices || []).filter(function (r) { return r.breaks; }), none = (D.indices || []).length - all.length;
    var open = root.MKT && MKT[C.ses] && MKT[C.ses](), key = V.bl + "_" + V.bd;
    var cnt = function (lv, dir, f) { return all.filter(function (r) { var b = r.breaks[lv + "_" + dir]; return b && f(b); }).length; };
    var sum = BL.map(function (l) { return '<div class="dk-gc in-bs ' + (V.bl === l[0] ? "on " : "") + 't-fl" role="button" tabindex="0" data-inbk="bl:' + l[0] + '"><div class="dk-h"><b class="dk-t">' + l[1] + '</b></div>' +
      '<div class="in-bsn"><span class="up">▲ ' + cnt(l[0], "high", function (b) { return b.hit; }) + '</span><span class="dn">▼ ' + cnt(l[0], "low", function (b) { return b.hit; }) + "</span></div>" +
      '<small>broke the high · broke the low</small><small>' + cnt(l[0], "high", function (b) { return b.failed; }) + " failed above · " + cnt(l[0], "low", function (b) { return b.failed; }) + " failed below</small></div>"; }).join("");
    var tg = function (k, opts) { return '<span class="dk-tg" role="group">' + opts.map(function (o) { return '<button type="button" class="u-no" data-inbk="' + k + ":" + o[0] + '" aria-pressed="' + (String(V[k]) === String(o[0])) + '">' + o[1] + "</button>"; }).join("") + "</span>"; };
    var ctl = '<div class="in-bctl">' + tg("bl", BL) + tg("bd", [["high", "Highs"], ["low", "Lows"]]) + tg("bs", [["all", "All"], ["hit", "Broken"], ["holding", "Holding"], ["failed", "Failed"], ["near", "Near"]]) +
      '<span class="in-thl">Near =</span>' + tg("th", [[0.5, "0.5%"], [1, "1%"], [2, "2%"]]) + "</div>";
    var rows = all.map(function (r) { var b = r.breaks[key]; if (!b) return null; var away = b.dist_pct, near = !b.hit && away != null && Math.abs(away) <= V.th;
      var st = b.holding ? "holding" : b.failed ? "failed" : near ? "near" : "none"; return { r: r, b: b, st: st }; }).filter(function (o) {
      if (!o) return false; if (V.bs === "all") return true; if (V.bs === "hit") return o.b.hit; return o.st === V.bs; });
    var rank = { holding: 0, failed: 1, near: 2, none: 3 };
    rows.sort(function (a, b) { return rank[a.st] - rank[b.st] || Math.abs(a.b.dist_pct || 0) - Math.abs(b.b.dist_pct || 0); });
    var stTxt = function (o) { var cl = !open ? " (close)" : "";
      return o.st === "holding" ? '<span class="in-ch ' + (V.bd === "high" ? "up" : "dn") + '">' + (V.bd === "high" ? "Above" : "Below") + cl + "</span>" :
        o.st === "failed" ? '<span class="in-ch fl">Failed' + (open ? " — back inside" : " at close") + "</span>" : o.st === "near" ? '<span class="in-ch nr">Near · ' + sg(Math.abs(o.b.dist_pct), 2, "%") + " away</span>" : '<span class="in-nb">' + sg(o.b.dist_pct, 2, "%") + "</span>"; };
    var body = rows.length ? '<div class="in-tw"><table class="in-bt no-nf no-tx"><thead><tr><th>Index</th><th class="r">Last</th><th class="r">Day %</th><th class="r">Level</th><th class="r">vs level</th><th>Status</th><th>Broke at</th><th class="r" title="Consecutive sessions with a higher high (lower low), counting today">Streak</th></tr></thead><tbody>' +
      rows.map(function (o) { var r = o.r, b = o.b, sk = r.streak ? (V.bd === "high" ? r.streak.higher_highs : r.streak.lower_lows) : null;
        return '<tr data-inx="' + r.id + '" class="st-' + o.st + '"><th>' + esc(r.short) + '</th><td class="r">' + nf(r.last, 2) + '</td><td class="r ' + cls(r.pct) + '">' + sg(r.pct, 2, "%") + '</td><td class="r">' + nf(b.level, 2) +
          '</td><td class="r ' + cls(b.dist_pct) + '">' + sg(b.dist_pct, 2, "%") + "</td><td>" + stTxt(o) + "</td><td>" + (b.at ? et(b.at, true) : b.since ? new Date(b.since + "T12:00:00Z").toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" }) : b.hit ? "—" : "") + '</td><td class="r">' + (sk != null ? sk + (sk >= 3 ? " 🔥" : "") : "—") + "</td></tr>"; }).join("") + "</tbody></table></div>"
      : '<p class="in-note">No index matches this filter today.</p>';
    var lead = all.filter(function (r) { return r.streak && r.streak.higher_highs >= 2; }).sort(function (a, b) { return b.streak.higher_highs - a.streak.higher_highs; }).slice(0, 10);
    var ld = lead.length ? '<ol class="in-sl">' + lead.map(function (r, i) { return '<li data-inx="' + r.id + '"><span class="in-rk">' + (i + 1) + '</span><span class="in-nm">' + esc(r.short) + '</span><span class="in-stk">' + r.streak.higher_highs + ' higher highs in a row</span><b class="' + cls(r.pct) + '">' + sg(r.pct, 2, "%") + "</b></li>"; }).join("") + "</ol>" : "";
    /* signal stream: same events as the US Breakouts scanner — new day highs/lows (after the first 15 min), 20/50/100/200-day MA and
       21/50/200-day EMA crossings (provisional intraday, confirmed at the close), MA crossovers, 52-week touches — newest first */
    var SK = [["all", "All"], ["day", "Day high / low"], ["ma", "MA & EMA"], ["cross", "Crossovers"], ["w52", "52-week"]];
    var ev = []; (D.indices || []).forEach(function (r) { (r.signals || []).forEach(function (x) { ev.push({ r: r, x: x }); }); });
    var evf = ev.filter(function (o) { return V.sk === "all" || o.x.kind === V.sk || (V.sk === "ma" && o.x.kind === "close"); }).sort(function (a, b) { return a.x.t < b.x.t ? 1 : -1; }).slice(0, 60);
    var cntk = function (k) { return ev.filter(function (o) { return k === "all" || o.x.kind === k || (k === "ma" && o.x.kind === "close"); }).length; };
    var stream = '<div class="in-bctl"><span class="dk-tg" role="group">' + SK.map(function (k) { return '<button type="button" class="u-no" data-inbk="sk:' + k[0] + '" aria-pressed="' + (V.sk === k[0]) + '">' + k[1] + " <small>" + cntk(k[0]) + "</small></button>"; }).join("") + "</span></div>" +
      (evf.length ? '<div class="in-tw"><table class="in-bt no-nf no-tx"><thead><tr><th>Time (ET)</th><th>Index</th><th>Signal</th><th class="r">Price</th><th class="r">Day %</th></tr></thead><tbody>' +
        evf.map(function (o) { return '<tr data-inx="' + o.r.id + '"><td>' + et(o.x.t, true) + "</td><th>" + esc(o.r.short) + '</th><td class="' + (o.x.dir > 0 ? "up" : "dn") + '">' + (o.x.dir > 0 ? "▲ " : "▼ ") + esc(o.x.txt) + '</td><td class="r">' + nf(o.x.px, 2) + '</td><td class="r ' + cls(o.r.pct) + '">' + sg(o.r.pct, 2, "%") + "</td></tr>"; }).join("") + "</tbody></table></div>"
        : '<p class="in-note">No signals in this filter for the latest session.</p>');
    var MAK = [["sma20", "20 MA"], ["sma50", "50 MA"], ["sma100", "100 MA"], ["sma200", "200 MA"], ["ema9", "9 EMA"], ["ema21", "21 EMA"], ["ema50", "50 EMA"], ["ema200", "200 EMA"]];
    var maRows = all.filter(function (r) { return r.ma; }).map(function (r) { return '<tr data-inx="' + r.id + '"><th>' + esc(r.short) + '</th><td class="r">' + nf(r.last, 2) + "</td>" +
      MAK.map(function (k) { var m = r.ma[k[0]]; return m ? '<td class="r ' + cls(m.dist) + '" title="' + k[1] + " " + nf(m.v, 2) + '">' + (m.dist >= 0 ? "▲ " : "▼ ") + sg(m.dist, 1, "%") + "</td>" : "<td class=\"r\">—</td>"; }).join("") + "</tr>"; }).join("");
    var maTbl = maRows ? '<div class="in-tw"><table class="in-bt no-nf no-tx"><thead><tr><th>Index</th><th class="r">Last</th>' + MAK.map(function (k) { return '<th class="r">' + k[1] + "</th>"; }).join("") + "</tr></thead><tbody>" + maRows + "</tbody></table></div>" : "";
    return sec("bks", "Breakout summary <small>" + all.length + " indices with daily history</small>", '<div class="dk-tiles in-bsw">' + sum + "</div>", "",
        none ? none + " indices have no daily history from the source and are left out of the scanner." : "") +
      sec("bkt", "Breakout scanner <small>" + esc((BL.filter(function (l) { return l[0] === V.bl; })[0] || [])[1]) + " " + (V.bd === "high" ? "high" : "low") + "</small>", ctl + body, "",
        "Today's " + (V.bd === "high" ? "high" : "low") + " against the " + esc(((BL.filter(function (l) { return l[0] === V.bl; })[0] || [])[1] || "").toLowerCase()) + " " + V.bd + ", today excluded. Broke at = first 5-min bar beyond the level today (ET), or the day it first broke earlier this week / month. " + (open ? "Intraday — confirmed at the close." : "Session closed — status uses the final close.")) +
      sec("bks2", "Signal stream <small>" + ev.length + " signals · latest session</small>", stream, "", "Day highs/lows count after the first 15 minutes (the opening bars set the range). MA and EMA crossings compare today's price with the side of the average at the previous close — intraday until the close, then “Closed above / below”. Crossovers use completed closes.") +
      (maTbl ? sec("bkm", "Moving averages <small>distance of the last value from each average</small>", maTbl, "", "Simple 20/50/100/200-day and exponential 9/21/50/200-day averages of completed daily closes; ▲ = above.") : "") +
      (ld ? sec("bkl", "Consecutive higher highs", ld, "", "Sessions in a row in which the index made a higher high than the session before, counting today.") : "");
  }
  /* ---------- detail ---------- */
  function ser(r) { var S = r.series; if (!S || !S.c) return []; if (S._x) return S._x; var t = Date.parse(S.t0 + "T00:00:00Z"), out = [[S.t0, S.c[0]]];
    for (var i = 0; i < S.dd.length; i++) { t += S.dd[i] * 864e5; out.push([new Date(t).toISOString().slice(0, 10), S.c[i + 1]]); } S._x = out; return out; }
  var CP = [["1D", 0], ["1W", 7], ["1M", 30], ["3M", 91], ["6M", 182], ["YTD", -1], ["1Y", 365], ["5Y", 1827]];
  function chart(r) {
    var pts, lab;
    if (V.cp === "1D") { pts = (r.spark || []).map(function (v, i) { return [i, v]; }); lab = r.spark_t ? r.spark_t.join(" – ") + " IST" : ""; }
    else { var s = ser(r); if (!s.length) return '<p class="in-note">No daily history from the source for this index — session figures only.</p>';
      var end = new Date(s[s.length - 1][0] + "T00:00:00Z"), c = CP.filter(function (x) { return x[0] === V.cp; })[0], from;
      if (c[1] === -1) from = new Date(Date.UTC(end.getUTCFullYear(), 0, 1)); else { from = new Date(end); from.setUTCDate(from.getUTCDate() - c[1]); }
      var f = from.toISOString().slice(0, 10); pts = s.filter(function (x) { return x[0] >= f; }).map(function (x) { return [x[0], x[1]]; }); lab = pts.length ? pts[0][0] + " → " + pts[pts.length - 1][0] : ""; }
    if (pts.length < 2) return '<p class="in-note">Not enough points for this period.</p>';
    var W = 760, H = 240, L = 58, R = 12, T = 12, B = 26, pw = W - L - R, ph = H - T - B, vs = pts.map(function (p) { return p[1]; }), lo = Math.min.apply(null, vs), hi = Math.max.apply(null, vs);
    if (hi === lo) { hi += 1; lo -= 1; } var pad = (hi - lo) * 0.06; hi += pad; lo -= pad;
    var X = function (i) { return L + i / (pts.length - 1) * pw; }, Y = function (v) { return T + (hi - v) / (hi - lo) * ph; };
    var up = vs[vs.length - 1] >= vs[0], col = up ? "#34d27b" : "#ff6b6b", grid = "", k;
    for (k = 0; k <= 4; k++) { var gv = lo + (hi - lo) * k / 4; grid += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + Y(gv).toFixed(1) + '" y2="' + Y(gv).toFixed(1) + '" stroke="rgba(255,255,255,.08)"/><text x="' + (L - 6) + '" y="' + (Y(gv) + 4).toFixed(1) + '" text-anchor="end" font-size="10.5" fill="#8f9db3">' + nf(gv, 0) + "</text>"; }
    var line = pts.map(function (p, i) { return X(i).toFixed(1) + "," + Y(p[1]).toFixed(1); }).join(" ");
    var area = "M" + X(0).toFixed(1) + "," + (T + ph) + " L" + line.replace(/ /g, " L") + " L" + X(pts.length - 1).toFixed(1) + "," + (T + ph) + "Z";
    var rl = { T: T, hi: hi, lo: lo, ph: ph, d: 2, x: pts.map(function (p, i) { return +X(i).toFixed(1); }), s: [{ n: r.short, c: col, main: 1, v: vs }] };
    var xl = V.cp === "1D" ? "" : '<text x="' + L + '" y="' + (H - 6) + '" font-size="10.5" fill="#8f9db3">' + pts[0][0] + '</text><text x="' + (W - R) + '" y="' + (H - 6) + '" text-anchor="end" font-size="10.5" fill="#8f9db3">' + pts[pts.length - 1][0] + "</text>";
    return '<svg class="in-ch2" viewBox="0 0 ' + W + " " + H + "\" data-rl='" + JSON.stringify(rl).replace(/'/g, "&#39;") + "'>" + grid + '<path d="' + area + '" fill="' + col + '" opacity=".08"/><polyline points="' + line + '" fill="none" stroke="' + col + '" stroke-width="2"/>' + xl + "</svg>" +
      '<div class="in-cl">' + esc(lab) + " · " + (V.cp === "1D" ? "5-min closes" : V.cp === "1W" || V.cp === "1M" || V.cp === "3M" || V.cp === "6M" || V.cp === "YTD" || V.cp === "1Y" ? "daily closes" : "weekly closes before the last year, daily after") + " · return " + sg((vs[vs.length - 1] / vs[0] - 1) * 100, 2, "%") + "</div>";
  }
  function detail() {
    var r = V.sel && byId(V.sel); if (!r) return "";
    var lv = r.levels || {}, d = 2;
    var LV = [["Today", lv.day || [r.high, r.low]], ["This week", lv.week], ["Previous week", lv.prev_week], ["This month", lv.month], ["Previous month", lv.prev_month], ["Year to date", lv.ytd], ["52 weeks", lv.w52], [(r.history_years ? Math.min(5, r.history_years) + "-year" : "History") + " high / low", lv.max]];
    var rows = LV.filter(function (x) { return x[1] && x[1][0] != null; }).map(function (x) { return "<tr><th>" + x[0] + "</th><td>" + nf(x[1][0], d) + '</td><td class="' + cls(r.last - x[1][0]) + '">' + sg((r.last / x[1][0] - 1) * 100, 2, "%") + "</td><td>" + nf(x[1][1], d) + '</td><td class="' + cls(r.last - x[1][1]) + '">' + sg((r.last / x[1][1] - 1) * 100, 2, "%") + "</td></tr>"; }).join("");
    var RT = r.returns ? ["1W", "1M", "3M", "6M", "YTD", "1Y", "5Y"].filter(function (k) { return r.returns[k] != null; }).map(function (k) { return '<div><small>' + k + '</small><b class="' + cls(r.returns[k]) + '">' + sg(r.returns[k], 2, "%") + "</b></div>"; }).join("") : "";
    var cpb = '<span class="dk-tg" role="group" aria-label="Chart period">' + CP.filter(function (c) { return c[0] === "1D" ? r.spark : r.series; }).map(function (c) { return '<button type="button" class="u-no" data-incp="' + c[0] + '" aria-pressed="' + (V.cp === c[0]) + '">' + c[0] + "</button>"; }).join("") + "</span>";
    var body = '<div class="in-dt"><div class="in-dl"><div class="in-dv"><b class="dk-v">' + nf(r.last, d) + '</b><span class="dk-d ' + cls(r.pct) + '">' + sg(r.chg, 2) + " (" + sg(r.pct, 2, "%") + ")</span>" +
      '<span class="in-pc">O ' + nf(r.open, d) + " · H " + nf(r.high, d) + " · L " + nf(r.low, d) + " · Prev " + nf(r.prev_close, d) + "</span>" + (chips(r) ? '<div class="in-chs">' + chips(r) + "</div>" : "") + "</div>" + cpb + chart(r) + "</div>" +
      '<div class="in-dr">' + (rows ? '<table class="in-lv no-nf no-tx"><thead><tr><th>Level</th><th>High</th><th>vs high</th><th>Low</th><th>vs low</th></tr></thead><tbody>' + rows + "</tbody></table>" : '<p class="in-note">No daily history from the source, so period highs, lows and returns are not available for this index.</p>') +
      (RT ? '<div class="in-rt">' + RT + "</div>" : "") + '<p class="in-note">' + esc(r.sym) + " · session " + esc(r.session_date) + " · source time " + et(r.ts, true) + " · " + esc(r.quality || "") + (r.history_from ? " · history from " + esc(r.history_from) : "") + "</p></div></div>";
    return sec("det", esc(r.name) + ' <small>detail</small>', body, '<button type="button" class="dk-l u-no" data-inclose="1">Close ✕</button>');
  }

  /* ---------- FPI flows tab (owner India brief, Dec 1 2026): NSDL's custodian-confirmed FPI trades, previous trading day ---------- */
  var DEBT = ["debt_gl", "debt_vrr", "debt_far"], DN = { idx_fut: "Index futures", idx_opt: "Index options", stk_fut: "Stock futures", stk_opt: "Stock options", irf: "Interest-rate futures", ccy_fut: "Currency futures", ccy_opt: "Currency options", cmd_fut: "Commodity futures", cmd_opt: "Commodity options" };
  function fsub(c, k) { var x = c[k]; return x && x["Sub-total"]; }
  function fsum(c, ks) { var o = null; ks.forEach(function (k) { var v = fsub(c, k); if (!v) return; o = o || [0, 0, 0, 0]; for (var i = 0; i < 4; i++) o[i] += v[i]; }); return o; }
  function fdate(d) { return new Date(d + "T12:00:00Z").toLocaleDateString("en-US", { timeZone: "UTC", weekday: "short", month: "short", day: "numeric", year: "numeric" }); }
  /* bars + average lines (owner, Dec 2 2026): one SVG, zero line, bars coloured by sign, each average a polyline */
  function fchart(P, L, cap) {
    var n = P.length; if (n < 2) return "";
    var W = 960, Hh = 230, pl = 58, pr = 12, pt = 10, pb = 26, vals = P.map(function (p) { return p.v; });
    L.forEach(function (l) { l.v.forEach(function (x) { if (x != null) vals.push(x); }); });
    var mx = Math.max.apply(null, vals.concat([0])), mn = Math.min.apply(null, vals.concat([0])); if (mx === mn) mx = mn + 1;
    var pad = (mx - mn) * 0.06; mx += pad; mn -= pad;
    var bw = (W - pl - pr) / n, y = function (v) { return pt + (mx - v) / (mx - mn) * (Hh - pt - pb); }, x = function (i) { return pl + bw * (i + 0.5); };
    var tk = [], st = Math.pow(10, Math.floor(Math.log10((mx - mn) / 4))), m5 = (mx - mn) / 4 / st; st *= m5 > 5 ? 10 : m5 > 2 ? 5 : m5 > 1 ? 2 : 1;
    for (var t = Math.ceil(mn / st) * st; t <= mx; t += st) tk.push(t);
    var g = tk.map(function (t) { return '<line x1="' + pl + '" x2="' + (W - pr) + '" y1="' + y(t).toFixed(1) + '" y2="' + y(t).toFixed(1) + '" class="' + (t === 0 ? "z" : "g") + '"/><text x="' + (pl - 6) + '" y="' + (y(t) + 3.5).toFixed(1) + '" text-anchor="end">' + nf(t, 0) + "</text>"; }).join("");
    var bars = P.map(function (p, i) { var a = y(Math.max(p.v, 0)), b = y(Math.min(p.v, 0)); return '<rect class="' + (p.v < 0 ? "dn" : "up") + '" x="' + (x(i) - bw * 0.36).toFixed(1) + '" y="' + a.toFixed(1) + '" width="' + (bw * 0.72).toFixed(1) + '" height="' + Math.max(0.8, b - a).toFixed(1) + '"><title>' + esc(p.l) + ": ₹" + sg(p.v, 0) + " cr</title></rect>"; }).join("");
    var lines = L.map(function (l) { var seg = [], cur = []; l.v.forEach(function (v, i) { if (v == null) { if (cur.length) seg.push(cur); cur = []; } else cur.push(x(i).toFixed(1) + "," + y(v).toFixed(1)); }); if (cur.length) seg.push(cur);
      return seg.map(function (c) { return '<polyline class="' + l.c + '" points="' + c.join(" ") + '"/>'; }).join(""); }).join("");
    var ev = Math.max(1, Math.ceil(n / 10)), xl = P.map(function (p, i) { return i % ev && i !== n - 1 ? "" : '<text x="' + x(i).toFixed(1) + '" y="' + (Hh - 8) + '" text-anchor="middle">' + esc(p.s) + "</text>"; }).join("");
    var key = L.map(function (l) { return '<span><i class="' + l.c + '"></i>' + l.n + (l.last != null ? " <b>₹" + sg(l.last, 0) + " cr</b>" : "") + "</span>"; }).join("");
    return '<div class="in-fc rl-off"><div class="in-fck"><span><i class="bar"></i>' + cap + "</span>" + key + '</div><svg viewBox="0 0 ' + W + " " + Hh + '" preserveAspectRatio="none" role="img" aria-label="' + esc(cap) + '">' + g + bars + lines + xl + "</svg></div>";
  }
  function avg(a, k) { return a.map(function (_, i) { if (i < k - 1) return null; var s = 0, c = 0; for (var j = i - k + 1; j <= i; j++) if (a[j] != null) { s += a[j]; c++; } return c === k ? s / k : null; }); }

  function flows() {
    if (!FD) { loadF(); return sec("fl", "FPI flows", '<p class="in-note" style="padding:12px 14px">' + (fErr ? "FPI flow data is not available yet (" + esc(String(fErr)) + ")." : "Loading NSDL FPI data…") + "</p>"); }
    var days = Object.keys(FD.daily || {}).sort(), last = days[days.length - 1], L = last ? FD.daily[last] : null;
    if (!L) return sec("fl", "FPI flows", '<p class="in-note" style="padding:12px 14px">No reporting day parsed yet.</p>');
    var c = L.cash || {}, cr = function (v) { return v == null ? "—" : sg(v, 0); };
    var cats = [["Equity", fsub(c, "equity")], ["Debt", fsum(c, DEBT)], ["Hybrid", fsub(c, "hybrid")], ["Mutual funds", fsub(c, "mf")], ["AIFs", fsub(c, "aif")], ["Total", fsub(c, "total")]].filter(function (x) { return x[1]; });
    var tiles = cats.map(function (x) { var v = x[1], d = v[2] > 0 ? "t-up" : v[2] < 0 ? "t-dn" : "t-fl";
      return '<div class="dk-gc ' + d + '"><div class="dk-h"><b class="dk-t">' + x[0] + '</b></div><b class="dk-v ' + cls(v[2]) + '">₹' + cr(v[2]) + ' cr</b><span class="dk-d ' + cls(v[3]) + '">US$ ' + sg(v[3], 1) + " mn</span>" +
        '<small class="dk-ts">Buy ₹' + nf(v[0], 0) + " cr · Sell ₹" + nf(v[1], 0) + " cr</small></div>"; }).join("");
    /* month to date, streak, recent days */
    var mo = last.slice(0, 7), mtd = days.filter(function (d) { return d.slice(0, 7) === mo; }), mE = 0, mT = 0;
    mtd.forEach(function (d) { var cc = FD.daily[d].cash || {}, e = fsub(cc, "equity"), t = fsub(cc, "total"); if (e) mE += e[2]; if (t) mT += t[2]; });
    var st = 0, sd = 0; for (var i = days.length - 1; i >= 0; i--) { var e = fsub(FD.daily[days[i]].cash || {}, "equity"); if (!e || !e[2]) break; var s0 = e[2] > 0 ? 1 : -1; if (!sd) sd = s0; if (s0 !== sd) break; st++; }
    var head = '<span class="in-sub">Reporting date <b>' + fdate(last) + "</b> · trades of the previous trading day" + (L.fx ? " · ₹" + nf(L.fx, 4) + " per US$" : "") + "</span>";
    var sum = '<div class="in-fls"><span>Month to date (' + mtd.length + " reporting day" + (mtd.length === 1 ? "" : "s") + '): equity <b class="' + cls(mE) + '">₹' + cr(mE) + ' cr</b> · all assets <b class="' + cls(mT) + '">₹' + cr(mT) + " cr</b></span>" +
      (st ? '<span>Equity streak: <b class="' + (sd > 0 ? "up" : "dn") + '">' + st + " day" + (st > 1 ? "s" : "") + " of net " + (sd > 0 ? "buying" : "selling") + "</b></span>" : "") + "</div>";
    var eq = c.equity || {}, rt = ["Stock Exchange", "Primary market & others", "Sub-total"].filter(function (k) { return eq[k]; }).map(function (k) { var v = eq[k];
      return "<tr><td>" + esc(k === "Sub-total" ? "Equity total" : k) + '</td><td class="r">' + nf(v[0], 2) + '</td><td class="r">' + nf(v[1], 2) + '</td><td class="r ' + cls(v[2]) + '">' + sg(v[2], 2) + '</td><td class="r ' + cls(v[3]) + '">' + sg(v[3], 2) + "</td></tr>"; }).join("");
    var a = sec("fl", "FPI investments <small>NSDL · ₹ crore</small>", '<div class="in-flh">' + head + "</div>" + '<div class="dk-tiles">' + tiles + "</div>" + sum +
      (rt ? '<table class="in-lv no-nf no-tx"><thead><tr><th>Equity by route</th><th class="r">Gross buy</th><th class="r">Gross sell</th><th class="r">Net ₹ cr</th><th class="r">Net US$ mn</th></tr></thead><tbody>' + rt + "</tbody></table>" : ""));
    /* trend: daily net with 5- and 20-day averages; monthly net with a 3-month average and the period average */
    var FK = { equity: ["Equity", function (cc) { var e = fsub(cc, "equity"); return e && e[2]; }], debt: ["Debt", function (cc) { var d = fsum(cc, DEBT); return d && d[2]; }], all: ["All assets", function (cc) { var t = fsub(cc, "total"); return t && t[2]; }] };
    var fk = FK[V.fk] ? V.fk : "equity", pick = FK[fk][1], dd = days.slice(-80).filter(function (d) { return pick(FD.daily[d].cash || {}) != null; });
    var dv = dd.map(function (d) { return pick(FD.daily[d].cash || {}); }), a5 = avg(dv, 5), a20 = avg(dv, 20);
    var sd = function (d) { return new Date(d + "T12:00:00Z").toLocaleDateString("en-US", { timeZone: "UTC", month: "short", day: "numeric" }); };
    var tg = '<span class="dk-tg" role="group">' + Object.keys(FK).map(function (k) { return '<button type="button" class="u-no" data-inbk="fk:' + k + '" aria-pressed="' + (k === fk) + '">' + FK[k][0] + "</button>"; }).join("") + "</span>";
    var dch = fchart(dd.map(function (d, i) { return { v: dv[i], l: fdate(d), s: sd(d) }; }), [{ v: a5, c: "fl1", n: "5-day average", last: a5[a5.length - 1] }, { v: a20, c: "fl2", n: "20-day average", last: a20[a20.length - 1] }], "Daily net, ₹ crore");
    var M0 = FD.months || {}, mk0 = Object.keys(M0).sort().slice(-24), mcol = fk === "all" ? "total" : fk;
    var mv = mk0.map(function (k) { var m = M0[k]; return mcol === "debt" ? (m.debt_gl || 0) + (m.debt_vrr || 0) + (m.debt_far || 0) : m[mcol]; });
    var ma3 = avg(mv, 3), mav = mv.length ? mv.reduce(function (a, b) { return a + b; }, 0) / mv.length : null;
    var mch = fchart(mk0.map(function (k, i) { var t = new Date(k + "-15T12:00:00Z"); return { v: mv[i], l: t.toLocaleDateString("en-US", { timeZone: "UTC", month: "long", year: "numeric" }), s: t.toLocaleDateString("en-US", { timeZone: "UTC", month: "short" }) + (k.slice(5) === "01" ? " '" + k.slice(2, 4) : "") }; }),
      [{ v: ma3, c: "fl1", n: "3-month average", last: ma3[ma3.length - 1] }, { v: mv.map(function () { return mav; }), c: "fl3", n: mv.length + "-month average", last: mav }], "Monthly net, ₹ crore");
    var tr = sec("flt", "FPI flow trend <small>" + FK[fk][0].toLowerCase() + " · bars = net buying (+) or selling (−), lines = averages</small>",
      '<div class="in-bctl">' + tg + "</div>" + (dch || '<p class="in-note" style="padding:8px 14px">Daily history is still loading from the NSDL archive.</p>') + mch,
      "", "Daily: " + (dd.length ? fdate(dd[0]) + " – " + fdate(dd[dd.length - 1]) : "—") + ". Monthly: NSDL calendar-year totals; the current month runs to the latest reporting date.");

    /* derivatives */
    var prev = days.length > 1 ? FD.daily[days[days.length - 2]].der || {} : {}, dv = L.der || {};
    var dr = Object.keys(DN).filter(function (k) { var v = dv[k]; return v && (v[0] || v[2] || v[4]); }).map(function (k) { var v = dv[k], p = prev[k], oc = p ? v[4] - p[4] : null;
      return "<tr><td>" + DN[k] + '</td><td class="r">' + nf(v[0], 0) + '</td><td class="r">' + nf(v[1], 2) + '</td><td class="r">' + nf(v[2], 0) + '</td><td class="r">' + nf(v[3], 2) + '</td><td class="r ' + cls(v[1] - v[3]) + '">' + sg(v[1] - v[3], 2) +
        '</td><td class="r">' + nf(v[4], 0) + '</td><td class="r ' + cls(oc) + '">' + (oc == null ? "—" : sg(oc, 0)) + '</td><td class="r">' + nf(v[5], 2) + "</td></tr>"; }).join("");
    var b = dr ? sec("fld", "FPI derivatives <small>contracts · ₹ crore</small>", '<div class="in-dr"><table class="in-lv no-nf no-tx"><thead><tr><th>Product</th><th class="r">Buy contracts</th><th class="r">Buy ₹ cr</th><th class="r">Sell contracts</th><th class="r">Sell ₹ cr</th><th class="r">Net ₹ cr</th><th class="r">Open interest</th><th class="r">OI change</th><th class="r">OI ₹ cr</th></tr></thead><tbody>' + dr + "</tbody></table></div>",
      "", "OI change is versus the previous reporting day collected" + (days.length > 1 ? "" : " (shown from the second day collected)") + ".") : "";
    /* recent reporting days */
    var rd = days.slice(-15).reverse().map(function (d) { var cc = FD.daily[d].cash || {}, e = fsub(cc, "equity"), db = fsum(cc, DEBT), t = fsub(cc, "total");
      return "<tr><td>" + fdate(d) + '</td><td class="r ' + cls(e && e[2]) + '">' + (e ? sg(e[2], 0) : "—") + '</td><td class="r ' + cls(db && db[2]) + '">' + (db ? sg(db[2], 0) : "—") + '</td><td class="r ' + cls(t && t[2]) + '">' + (t ? sg(t[2], 0) : "—") + '</td><td class="r ' + cls(t && t[3]) + '">' + (t ? sg(t[3], 1) : "—") + "</td></tr>"; }).join("");
    var r = sec("flr", "Daily net by reporting date <small>₹ crore</small>", '<table class="in-lv no-nf no-tx"><thead><tr><th>Reporting date</th><th class="r">Equity</th><th class="r">Debt</th><th class="r">All assets</th><th class="r">All, US$ mn</th></tr></thead><tbody>' + rd + "</tbody></table>",
      "", "Daily history builds up from " + fdate(days[0]) + ", when collection started.");
    /* calendar-year months */
    var M = FD.months || {}, mk = Object.keys(M).sort().slice(-12), mx = Math.max.apply(null, mk.map(function (k) { return Math.max(Math.abs(M[k].equity || 0), Math.abs(M[k].total || 0)); }).concat([1]));
    var bar = function (v) { var w = Math.abs(v) / mx * 50; return '<i class="in-fb"><b class="' + (v < 0 ? "dn" : "up") + '" style="' + (v < 0 ? "right:50%" : "left:50%") + ";width:" + w.toFixed(1) + '%"></b></i>'; };
    var mr = mk.map(function (k) { var m = M[k]; return "<tr><td>" + new Date(k + "-15T12:00:00Z").toLocaleDateString("en-US", { timeZone: "UTC", month: "short", year: "numeric" }) + '</td><td class="r ' + cls(m.equity) + '">' + sg(m.equity, 0) + "</td><td>" + bar(m.equity) + '</td><td class="r ' + cls(m.total) + '">' + sg(m.total, 0) + "</td><td>" + bar(m.total) + "</td></tr>"; }).join("");
    var m = mr ? sec("flm", "Monthly FPI net <small>calendar year · ₹ crore</small>", '<table class="in-lv in-flmt no-nf no-tx"><thead><tr><th>Month</th><th class="r">Equity</th><th></th><th class="r">All assets</th><th></th></tr></thead><tbody>' + mr + "</tbody></table>",
      "", "The current month runs to the latest NSDL reporting date.") : "";
    return a + tr + b + r + m + '<p class="in-note">Source: NSDL FPI Monitor (fpi.nsdl.co.in), custodian-confirmed FPI trades. FPI only: DII, proprietary and client flows and NSE participant-wise F&amp;O positions come from NSE reports, which are not collected (NSE terms prohibit automated collection).</p>';
  }

  function paint() {
    var p = P(); if (!p || !active()) return;
    var h;
    if (!D) h = '<div class="in-wrap"><div class="in-hd"><div><h2>' + C.title + '</h2></div></div><p class="in-note">' + (err ? C.title + " data is not available yet (" + esc(String(err)) + "). " + C.wait : "Loading " + C.title + " data…") + "</p></div>";
    else h = '<div class="in-wrap dk-v2">' + headStrip() + detail() + (V.tab === "breakouts" ? breakouts() : V.tab === "flows" ? flows() : V.tab === "options" ? (root.IXCHAIN ? IXCHAIN.html(KEY) : "") : V.tab === "deriv" ? (root.INDIADERIV ? INDIADERIV.html() : "") : V.tab === "vol" ? (root.RANGES ? RANGES.html(KEY === "india" ? "india" : "us") : "") : V.tab === "svol" ? (root.SVOL ? SVOL.html() : "") : /^(fiidii|hilo|deals|stockoi)$/.test(V.tab) ? (root.INDIAEOD ? INDIAEOD.html(V.tab) : "") : pulse() + radar() + strength() + fresh() + (KEY === "india" && root.INDIAEOD ? INDIAEOD.html("positioning") : "")) + "</div>";
    if (h === lastH) return; lastH = h;
    var y = root.scrollY, R = p.querySelector(":scope > .mk-root");   /* own root: cards other modules add to the page (US: index gamma) survive a redraw */
    if (!R) { p.innerHTML = ""; R = doc.createElement("div"); R.className = "mk-root"; p.appendChild(R); }
    R.innerHTML = h; if (root.RANGES && V.tab === "vol") RANGES.scan(R); if (root.SVOL && V.tab === "svol") SVOL.scan(R); if (root.SHELL && SHELL.tick) SHELL.tick(); root.scrollTo(0, y);
  }
  doc.addEventListener("click", function (e) {
    if (!e.target.closest || !e.target.closest("#panel-" + C.panel)) return;
    var b = e.target.closest("[data-intab]"); if (b) { V.tab = b.getAttribute("data-intab"); V.sel = null; save(); lastH = ""; paint(); return; }
    b = e.target.closest("[data-inbk]"); if (b) { var kv = b.getAttribute("data-inbk").split(":"); V[kv[0]] = kv[0] === "th" ? +kv[1] : kv[1]; save(); lastH = ""; paint(); return; }
    b = e.target.closest("[data-inper]"); if (b) { V.per = b.getAttribute("data-inper"); save(); lastH = ""; paint(); return; }
    b = e.target.closest("[data-incp]"); if (b) { V.cp = b.getAttribute("data-incp"); save(); lastH = ""; paint(); return; }
    if (e.target.closest("[data-inclose]")) { V.sel = null; lastH = ""; paint(); return; }
    b = e.target.closest("[data-inx]"); if (b) { V.sel = b.getAttribute("data-inx"); var r = byId(V.sel); if (r && V.cp !== "1D" && !r.series) V.cp = "1D"; if (r && V.cp === "1D" && !r.spark && r.series) V.cp = "1Y"; lastH = ""; paint(); var t = P().querySelector(".in-det"); if (t) t.scrollIntoView({ behavior: "smooth", block: "start" }); }
  });
  doc.addEventListener("keydown", function (e) { if ((e.key === "Enter" || e.key === " ") && e.target.matches && e.target.matches("#panel-" + C.panel + " [data-inx][role=button]")) { e.preventDefault(); e.target.click(); } });
  setInterval(function () { if (!active()) return; var open = root.MKT && MKT[C.ses] && MKT[C.ses](), age = D ? Date.now() - Date.parse(D.updated_at) : Infinity;
    if (!D || (open && age > 16 * 6e4) || (!open && Date.now() - lastTry > 30 * 6e4)) load(); paint(); }, 5000);   /* the job runs every 15 min in the NSE session */
  root.MKTPAGE = root.MKTPAGE || {}; root.MKTPAGE[KEY] = { load: load, data: function () { return D; }, tab: function () { return V.tab; }, repaint: function () { lastH = ""; paint(); } };
  }
})(window);

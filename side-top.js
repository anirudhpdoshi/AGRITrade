/* side-top.js — Market pulse band under the menu (Nov 24 2026) + the frozen top of the right-hand panel (owner, Nov 23 2026), above the feed:
     1. Market pulse — Corn · Soybeans · Wheat as their own tiles (click one: that commodity across the reports), then USD/CAD,
        US 10Y and 2Y, US–CA 10Y spread, WTI, DXY, Fed funds, BoC rate — the desk's own data, as the Overview pulse had it
     2. Key events — the next high- and medium-impact releases and central-bank dates, rolling one line at a time
     3. Breakouts — the three newest live breakout / breakdown events
   The feed scrolls underneath; this block stays put. */
(function () {
  "use strict";
  var root = window, doc = document;
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function nf(v, d) { return v == null || !isFinite(v) ? "—" : (+v).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d }); }
  function sg(v, d, u) { return v == null || !isFinite(v) ? "" : (v > 0 ? "+" : v < 0 ? "−" : "") + nf(Math.abs(v), d) + (u || ""); }
  function cls(v) { return v > 0 ? "up" : v < 0 ? "dn" : "neu"; }
  function hm(t) { return new Date(t).toLocaleTimeString("en-US", { timeZone: "America/Toronto", hour: "numeric", minute: "2-digit" }) + " ET"; }
  function day(t) { var a = new Date(t).toLocaleDateString("en-CA", { timeZone: "America/Toronto" }), b = new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" }), c = new Date(Date.now() + 864e5).toLocaleDateString("en-CA", { timeZone: "America/Toronto" });
    return a === b ? "Today" : a === c ? "Tomorrow" : new Date(t).toLocaleDateString("en-US", { timeZone: "America/Toronto", weekday: "short" }); }

  /* ---------- 1. market pulse ---------- */
  var GR = [["corn", "Corn"], ["soybeans", "Soybeans"], ["wheat", "Wheat"]];
  /* the old Execution Tiles strip is hidden (owner, Nov 24 2026) — its buttons still carry the commodity-switch logic, so the band drives them */
  root.PULSE_PICK = function (k) {
    var gk = k === "usdcad" ? "fx" : k, cur = active(); if (!/^(corn|soybeans|wheat|fx)$/.test(gk)) return false;
    if (["corn", "soybeans", "wheat", "fx", "positioning"].indexOf(cur) < 0 && !(cur === "intel" && gk !== "fx")) return false;
    var b = doc.querySelector('#grains-head [data-grain-pick="' + gk + '"]'); if (!b) return false;
    b.click(); setTimeout(paint, 150); return true;   /* sub-page and section stay as they are (nav-ui keeps the sub, sectabs keeps the section) */
  };
  function onGrainPage() { return doc.body.classList.contains("gr3"); }
  function vis(k) { return onGrainPage() ? doc.querySelector('#grains-head [data-grain-pick="' + k + '"]') : null; }
  function isOn(k) { var b = vis(k); return b ? b.getAttribute("aria-pressed") === "true" || b.classList.contains("on") || b.classList.contains("sel") : active() === k; }
  function active() { var a = doc.querySelector(".tab-panel.active"); return a ? a.id.replace("panel-", "") : ""; }
  function gq(k, c) { try { var Q = DATA.grains[k].quotes[c]; return Q ? { ts: Q.ts, src: (Q.src || "Yahoo").replace(/ \(delayed\)/, ""), fk: "delayed" } : null; } catch (e) { return null; } }
  /* contract month on the grain tiles (owner, Nov 30 2026): the futures month the price is, and the option month the desk's
     options read uses (the first unexpired listed month, plus the nearest weekly) */
  var MON = { F: "Jan", G: "Feb", H: "Mar", J: "Apr", K: "May", M: "Jun", N: "Jul", Q: "Aug", U: "Sep", V: "Oct", X: "Nov", Z: "Dec" };
  function mon(c) { var m = /([FGHJKMNQUVXZ])(\d{2})$/.exec(c || ""); return m ? MON[m[1]] + " '" + m[2] : ""; }
  function optMo(k) {
    try { var td = new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" }), C = (DATA.optflow[k].chains || []).filter(function (c) { return c.expires && c.expires >= td; });
      var m = C.filter(function (c) { return !/weekly/i.test(c.chain || ""); })[0], w = C.filter(function (c) { return /weekly/i.test(c.chain || ""); })[0];
      var dd = function (d) { return new Date(d + "T12:00:00Z").toLocaleDateString("en-US", { timeZone: "UTC", month: "short", day: "numeric" }); };
      return m ? "Options " + m.chain.replace("-", " '") + " on " + m.contract + ", expire " + dd(m.expires) + (w ? " · weekly to " + dd(w.expires) : "") : ""; } catch (e) { return ""; }
  }
  /* change basis (Nov 30 2026): CBOT's evening session (from 7pm CT / 8pm ET) belongs to the next trading day, so its change is
     against the settle published that afternoon — the fan's anchor can still be the day before. Picks the latest settle on file
     dated before the quote's trading day; falls back to the anchor. */
  function sessDay(ts) { var d = ts ? new Date(ts) : new Date(), p = {}; new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto", year: "numeric", month: "2-digit", day: "2-digit", hour: "numeric", hourCycle: "h23" }).formatToParts(d).forEach(function (x) { p[x.type] = x.value; });
    var day = p.year + "-" + p.month + "-" + p.day; if (+p.hour >= 20) { var n = new Date(day + "T12:00:00Z"); n.setUTCDate(n.getUTCDate() + 1); while (n.getUTCDay() === 0 || n.getUTCDay() === 6) n.setUTCDate(n.getUTCDate() + 1); day = n.toISOString().slice(0, 10); } return day; }
  function settleBase(g, c, ts, A, ad) {
    var sd = sessDay(ts), best = A && ad && ad < sd ? [ad, A] : null;
    (g.curve || []).concat(g.roll || []).forEach(function (r) { if (r.contract !== c) return;
      if (r.settle != null && r.settle_date && r.settle_date < sd && (!best || r.settle_date > best[0])) best = [r.settle_date, +r.settle];
      else if (r.prev != null && r.settle_date && r.settle_date >= sd && !best) best = ["", +r.prev]; });
    return best ? best[1] : A;
  }
  root.GRAIN_BASE = { sessDay: sessDay, settleBase: settleBase };
  function grain(k) {
    try { var g = DATA.grains[k], f = g.fan, L = +f.intraday[0], A = +f.anchor, c = (g.roll && g.roll[0] && g.roll[0].contract) || ""; if (!isFinite(L)) return null;
      A = settleBase(g, c, f.intraday_ts, A, f.settle_date);
      return { k: k, px: L, ch: A ? (L - A) * 100 : null, pct: A ? (L / A - 1) * 100 : null, c: c }; } catch (e) { return null; }
  }
  function pulse() {
    var D = root.DATA; if (!D) return "";
    var tiles = GR.map(function (x) { var g = grain(x[0]); if (!g) return "";
      return '<button type="button" class="st-g ' + cls(g.ch) + (isOn(x[0]) ? " on" : "") + '" data-st-grain="' + x[0] + '" title="Open ' + x[1] + ' — keeps the report you are on"><span class="st-gn">' + x[1] + ' <small>' + esc(g.c) + '</small></span>' +
        '<b class="st-gv">' + nf(g.px, 4) + '</b><span class="st-gc ' + cls(g.ch) + '">' + (g.ch == null ? "" : sg(g.ch, 2, "¢") + "<br>" + sg(g.pct, 2, "%")) + "</span></button>"; }).join("");
    var fx = D.fx || {}, Y = fx.yields_live || {}, y10 = Y["10Y"] || {}, y2 = Y["2Y"] || {}, w = (fx.energy || [])[0] || {}, x = fx.fxcross || {}, P = fx.policy || {};
    var el = doc.getElementById("fx-spot-big"), lv = el ? parseFloat(el.textContent.replace(/[^\d.]/g, "")) : NaN, bsx = root.PRICE_SYNC && PRICE_SYNC.best && PRICE_SYNC.best("CAD=X");
    var spot = isFinite(lv) && lv > 0.5 ? lv : (bsx && bsx.px) || (fx.feed && +fx.feed.mid), ref = fx.spot && +fx.spot.ref, ch = spot && ref ? (spot / ref - 1) * 100 : null;
    var fedM = /(\d{3})-(\d{3})/.exec(P.fed_range || ""), boc = P.boc_decided && P.boc_decided.rate != null ? P.boc_decided.rate : P.corra_now;
    function k(n, v, c, s, pick) { return '<div class="st-k ' + (c || "flat") + (pick ? " st-kp" : "") + '"' + (pick ? ' data-st-grain="' + pick + '" role="button" tabindex="0"' : "") + '><span>' + n + "</span><b>" + v + '</b><i class="' + (c || "") + '">' + (s || "") + "</i></div>"; }
    var ks = (spot ? k("USD/CAD", nf(spot, 4), cls(ch), sg(ch, 2, "%"), "fx") : "") +
      (y10.y != null ? k("US 10Y", nf(+y10.y, 3) + "%", cls(y10.chg_bp), sg(y10.chg_bp, 1, " bp")) : "") +
      (y2.y != null ? k("US 2Y", nf(+y2.y, 3) + "%", cls(y2.chg_bp), sg(y2.chg_bp, 1, " bp")) : "") +
      (y10.sp_ca != null ? k("US–CA 10Y", nf(+y10.sp_ca, 1) + " bp", "", "spread") : "") +
      (w.last != null ? k("WTI", "$" + nf(+w.last, 2), cls(+w.pct), sg(+w.pct, 2, "%")) : "") +
      (x.dxy != null ? k("DXY", nf(+x.dxy, 2), cls(+x.dxy_chg), sg(+x.dxy_chg, 2, "%")) : "") +
      (fedM ? k("Fed funds", (+fedM[1] / 100).toFixed(2) + "–" + (+fedM[2] / 100).toFixed(2), "", "target %") : "") +
      (boc != null ? k("BoC", nf(+boc, 2) + "%", "", "overnight") : "");
    return '<section class="st-sec"><div class="st-h"><b>Market pulse</b><span>desk data</span></div><div class="st-gs">' + tiles + '</div><div class="st-ks">' + ks + "</div></section>";
  }

  /* ---------- 1b. market pulse as a full-width band under the menu (owner, Nov 24 2026):
     Grains · FX · US Treasuries (every tenor + curve) · Crude · Precious metals · Policy, each tile tinted by today's move ---------- */
  function wi(id) { try { var W = root.WORLD && WORLD._data(); return W && W.instruments.filter(function (x) { return x.id === id; })[0] || null; } catch (e) { return null; } }
  /* change line: ▲/▼ absolute (and %) — colour carries direction, the arrow carries it too for colour-blind reading */
  /* movement line: "▲ +58.18 pts · +0.80%" — absolute move in the asset's own unit against the previous close, then %.
     Either part is left out when the data does not carry it; nothing is derived from a guess. */
  function chg(c, abs, pct) { if (abs == null && pct == null) return ""; var ar = c === "up" ? "▲" : c === "dn" ? "▼" : "";
    var a = (ar ? '<u class="pb-ar">' + ar + "</u>" : "");
    return abs != null && abs !== "" && pct != null ? a + abs + "\u0001" + pct : a + (abs != null && abs !== "" ? abs : pct); }
  /* % sits top-right on the name line, the absolute move under the price — same three lines, no extra width */
  function tail(s) { s = s || "&nbsp;"; var k = s.indexOf("\u0001"); return k < 0 ? "<i>" + s + "</i>" : '<em class="pb-pc">' + s.slice(k + 1) + "</em><i>" + s.slice(0, k) + "</i>"; }
  function mv(abs, d, unit, pre) { return abs == null || !isFinite(abs) ? null : (abs > 0 ? "+" : abs < 0 ? "−" : "") + (pre || "") + nf(Math.abs(abs), d) + (unit || "").replace(/^ /, "\u2009"); }
  var SELK = ""; try { SELK = localStorage.getItem("desk.pb.sel") || ""; } catch (e) {}
  /* every tile opens its price chart (pricechart.js): data-pc = chart key, data-pv = the live value for the chart's last point */
  function T(n, v, c, s, extra, tip, key, raw, ld, fm) { return '<div class="pb-t ' + (c || "flat") + (extra || "") + (fm && fm.sus ? " pb-sus" : "") + (key ? " pb-btn" : "") + (key && key === SELK ? " sel" : "") + '"' + (ld ? ' data-last="LAST · ' + ld.toUpperCase() + '"' : "") + (key ? ' data-pc="' + key + '" role="button" tabindex="0"' + (raw != null && isFinite(raw) ? ' data-pv="' + raw + '"' : "") : "") + (tip ? ' title="' + esc(tip) + '"' : "") + fma(fm) + "><span>" + n + "</span><b>" + v + "</b>" + tail(s) + "</div>"; }
  /* freshness (owner, Nov 29 2026 audit item 2): every tile carries its quote time, source and kind (live / delayed / daily) */
  function fma(fm) { return fm ? (fm.ts ? ' data-ts="' + esc(fm.ts) + '"' : "") + (fm.src ? ' data-src="' + esc(fm.src) + '"' : "") + ' data-fk="' + (fm.fk || "delayed") + '"' : ""; }
  function grp(name, tiles) { return tiles ? '<div class="pb-g"><em>' + name + '</em><div class="pb-r">' + tiles + "</div></div>" : ""; }
  function lastDay(ts) { if (!ts) return ""; var t = Date.parse(ts), a = new Date(t).toLocaleDateString("en-CA", { timeZone: "America/Toronto" });
    return a === new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" }) ? "" : new Date(t).toLocaleDateString("en-US", { timeZone: "America/Toronto", weekday: "short" }); }
  function wt(id, n, d, pre, unit) { var x = wi(id); if (!x || x.last == null) return ""; var c = cls(x.pct), ld = lastDay(x.ts);
    var ab = x.chg != null && x.prev_close != null ? mv(+x.chg, d, unit || "", unit ? "" : pre) : null;
    /* not today's session (holiday, weekend, pre-open): the move shown is that session's, tagged LAST · day */
    return T(n, (pre || "") + nf(x.last, d), c, chg(c, ab, sg(x.pct, 2, "%")), ld ? " pb-old" : "", x.name + " · " + (x.provider || "delayed") + (x.ts ? " · " + (ld ? ld + " " : "") + hm(Date.parse(x.ts)) : "") + (ld ? " · market closed — last session's move" : "") + " · click for the price chart", id, x.last, ld, { ts: x.ts, src: (x.provider || "Yahoo Finance (delayed)").replace(/ \(delayed\)/, ""), fk: "delayed", sus: x.suspect }); }
  function bar() {
    var D = root.DATA; if (!D) return "";
    var fx = D.fx || {}, Y = fx.yields_live || {}, x = fx.fxcross || {}, P = fx.policy || {};
    var gr = GR.map(function (q) { var g = grain(q[0]); if (!g) return ""; var c = cls(g.ch);
      return '<button type="button" class="pb-t pb-btn ' + c + (SELK === q[0] ? " sel" : "") + (root.MKT && MKT.grain && !MKT.grain() ? ' pb-old" data-last="CBOT CLOSED' : "") + '" data-pc="' + q[0] + '" data-ct="' + esc(g.c) + '" data-opt="' + esc(optMo(q[0])) + '"' + fma(gq(q[0], g.c)) + ' data-pv="' + g.px + '" title="' + q[1] + " futures " + esc(mon(g.c)) + " (" + esc(g.c) + ")" + (optMo(q[0]) ? " · " + esc(optMo(q[0])) : "") + ' — click for the price chart' + (g.ch == null ? "" : " · " + sg(g.ch, 2, "¢") + " today") + '"><span>' + q[1] + ' <u class="pb-mo">' + esc(mon(g.c)) + "</u></span><b>" + nf(g.px, 4) + "</b>" +
        tail(g.ch == null ? "" : chg(c, mv(g.ch, 2, "¢"), sg(g.pct, 2, "%"))) + "</button>"; }).join("");
    var el = doc.getElementById("fx-spot-big"), lv = el ? parseFloat(el.textContent.replace(/[^\d.]/g, "")) : NaN, bsx = root.PRICE_SYNC && PRICE_SYNC.best && PRICE_SYNC.best("CAD=X");
    var spot = isFinite(lv) && lv > 0.5 ? lv : (bsx && bsx.px) || (fx.feed && +fx.feed.mid), ref = fx.spot && +fx.spot.ref, ch = spot && ref ? (spot / ref - 1) * 100 : null, cc = cls(ch);
    var ucw = wi("usdcad"), pcl = ucw && ucw.prev_close ? +ucw.prev_close : ref; if (spot && pcl) { ch = (spot / pcl - 1) * 100; cc = cls(ch); }
    gr += (spot ? '<div class="pb-t pb-btn ' + cc + (SELK === "usdcad" ? " sel" : "") + '" data-pc="usdcad" data-pv="' + spot + '" role="button" tabindex="0" title="USD/CAD — click for the price chart"><span>USD/CAD</span><b>' + nf(spot, 4) + "</b>" + tail(chg(cc, pcl ? mv((spot - pcl) * 1e4, 1, " pips") : null, sg(ch, 2, "%"))) + "</div>" : "") +
      (wi("dxy") ? wt("dxy", "DXY", 2, "", " pts") : x.dxy != null ? T("DXY", nf(+x.dxy, 2), cls(+x.dxy_chg), chg(cls(+x.dxy_chg), null, sg(+x.dxy_chg, 2, "%")), "", "US Dollar Index", "dxy", +x.dxy) : "");
    var E = fx.energy || [], ew = function (nm) { return E.filter(function (e) { return e.name === nm; })[0]; };
    var eT = function (n, e, tip, key) { if (!e || e.last == null) return ""; var c = cls(+e.pct); return T(n, "$" + nf(+e.last, 2), c, chg(c, e.chg != null ? mv(+e.chg, 2, "", "$") : null, sg(+e.pct, 2, "%")), "", tip || e.name, key, +e.last); };
    var wti = wi("wti"), brent = wi("brent");
    var cru = (wti ? wt("wti", "WTI", 2, "$") : eT("WTI", ew("WTI Crude"), "", "wti")) + (brent ? wt("brent", "Brent", 2, "$") : eT("Brent", ew("Brent Crude"), "", "brent")) +
      eT("WCS", ew("Western Canadian Select"), "Western Canadian Select · " + ((ew("Western Canadian Select") || {}).delay || ""), "wcs") + wt("natgas", "Nat gas", 3, "$");
    if (wti && brent && wti.last && brent.last) cru += T("Brent–WTI", "$" + nf(brent.last - wti.last, 2), "flat", "spread", " pb-dv", "Brent minus WTI", "brentwti", brent.last - wti.last);
    var fedM = /(\d{3})-(\d{3})/.exec(P.fed_range || ""), boc = P.boc_decided && P.boc_decided.rate != null ? P.boc_decided.rate : P.corra_now;
    var pol = (fedM ? T("Fed funds", (+fedM[1] / 100).toFixed(2) + "–" + (+fedM[2] / 100).toFixed(2) + "%", "flat", "target", "", "Fed funds target range", "fed", +fedM[2] / 100) : "") + (boc != null ? T("BoC", nf(+boc, 2) + "%", "flat", "overnight", "", "Bank of Canada policy rate", "boc", +boc) : "");
    var TR = fx.treasury || {};
    var ust = ["3M", "1Y", "2Y", "5Y", "10Y", "20Y", "30Y"].map(function (t) { var y = Y[t];
      /* no live quote for this tenor (its futures proxy is shut, e.g. on a US holiday): show the latest official Treasury close, dulled, no move */
      if ((!y || y.y == null) && TR[t] != null) return T(t, nf(+TR[t], 3) + "%", "flat", "close", " pb-old", "US " + t + " · latest official U.S. Treasury par yield (no live quote right now)", "ust" + t, +TR[t], "", { src: "U.S. Treasury official close", fk: "daily" });
      if (!y || y.y == null) return ""; var c = cls(y.chg_bp);
      var py = y.chg_bp != null ? +y.y - y.chg_bp / 100 : null;
      return T(t, nf(+y.y, 3) + "%", c, chg(c, mv(+y.chg_bp, 1, " bp"), py ? sg((+y.y / py - 1) * 100, 2, "%") : null), "", "US " + t + " · " + (y.src || "") + (y.label ? " · " + y.label : ""), "ust" + t, +y.y); }).join("");
    var c2 = Y["2Y"], c10 = Y["10Y"], c3 = Y["3M"];
    if (c2 && c10 && c2.y != null && c10.y != null) { var sp = (c10.y - c2.y) * 100; ust += T("2s10s", (sp >= 0 ? "+" : "−") + nf(Math.abs(sp), 1) + " bp", "flat", sp < 0 ? "inverted" : "positive", " pb-dv", "10Y minus 2Y — below zero = inverted curve" + (c3 && c3.y != null ? " · 3M10Y " + ((c10.y - c3.y) * 100).toFixed(1) + " bp" : ""), "s2s10s", sp); }
    var gold = wi("gold"), silver = wi("silver");
    var pm = wt("gold", "Gold", 1, "$") + wt("silver", "Silver", 3, "$") + wt("platinum", "Platinum", 1, "$") + wt("palladium", "Palladium", 1, "$");
    if (gold && silver && gold.last && silver.last) pm = pm.replace('title="' + esc(gold.name), 'title="Gold/silver ratio ' + nf(gold.last / silver.last, 1) + "× · " + esc(gold.name));   /* ratio lives in the gold tile's tooltip to keep the band at two rows */
    var wy = function (id, n, tip) { var q = wi(id); if (!q || q.last == null) return ""; var bp = q.kind === "spread" ? q.chg : q.chg != null ? q.chg * 100 : null, c = cls(bp);
      return T(n, q.kind === "spread" ? nf(q.last, 1) + " bp" : nf(q.last, 3) + "%", c, chg(c, sg(bp, 1, " bp"), null), q.kind === "spread" ? " pb-dv" : "", tip || q.name); };
    var pair = function (a, b, n, sp, tip) { var A = wi(a), Bq = wi(b); if (!A || !Bq || A.last == null || Bq.last == null) return "";
      var ca = sp ? A.chg : A.chg * 100, cb = sp ? Bq.chg : Bq.chg * 100, c = cls((ca || 0) + (cb || 0));
      return T(n, sp ? nf(A.last, 0) + " / " + nf(Bq.last, 0) + " bp" : nf(A.last, 2) + " / " + nf(Bq.last, 2) + "%", c, chg(c, ca != null && cb != null ? mv(ca, 1, "") + " / " + mv(cb, 1, " bp") : null, null), sp ? " pb-dv" : "", tip, a, A.last); };
    var can = pair("ca2y", "ca10y", "CA 2Y / 10Y", false, "Government of Canada 2Y and 10Y yields · change in bp") + pair("usca2y", "usca10y", "US–CA 2Y / 10Y", true, "US minus Canada yield gap, 2Y and 10Y — wider = more USD/CAD support");
    var vix = wi("vix"), cu = wi("copper"), rk = "";
    /* VIX is a Cboe index: on a US exchange holiday its feed keeps printing — treat it like the other US quotes (last session) */
    var usShut = root.MKT && MKT.us && !MKT.us() && wi("spx") && lastDay(wi("spx").ts);
    if (vix && vix.last != null) { var vc = usShut ? "flat" : vix.pct > 0 ? "dn" : vix.pct < 0 ? "up" : "flat"; rk += T("VIX", nf(vix.last, 2), vc, chg(vix.pct > 0 ? "up" : vix.pct < 0 ? "dn" : "", vix.chg != null && vix.prev_close != null ? mv(+vix.chg, 2, " pts") : null, sg(vix.pct, 2, "%")), "", "S&P 500 implied volatility — rising VIX = risk-off (shown red)", "vix", vix.last).replace('class="pb-t ', usShut ? 'class="pb-t pb-old ' : 'class="pb-t '); }
    if (cu && gold && cu.last && gold.last) { var r = cu.last / gold.last * 1000, r0 = cu.prev_close && gold.prev_close ? cu.prev_close / gold.prev_close * 1000 : null, rc = cls(r0 ? r - r0 : null);
      rk += T("Cu/Gold", nf(r, 3), rc, r0 ? chg(rc, null, sg((r / r0 - 1) * 100, 2, "%")) : "×1000", " pb-dv", "Copper ($/lb) ÷ gold ($/oz) × 1000 — rising = growth optimism, falling = defensive", "cugold", r); }
    var eq = wt("spx", "S&amp;P 500", 2, "", " pts") + wt("ixic", "Nasdaq", 2, "", " pts") + wt("dji", "Dow", 2, "", " pts") + wt("rut", "Russell 2000", 2, "", " pts");   /* US indices (owner, Nov 24 2026) */
    return grp("Grains &amp; FX", gr) + grp("Crude &amp; gas", cru) + grp("Policy", pol) + grp("Canada", can) + grp("US indices &amp; risk", eq + rk) + grp("US Treasuries", ust) + grp("Precious metals", pm);
  }
  /* selected tile: stays selected until another tile is picked; clicking it again changes nothing (no redraw, no movement) */
  doc.addEventListener("click", function (e) {
    var t = e.target.closest && e.target.closest("#pulse-bar [data-pc]"); if (!t) return;
    var k = t.getAttribute("data-pc"); if (k === SELK) return;
    SELK = k; try { localStorage.setItem("desk.pb.sel", k); } catch (x) {}
    [].forEach.call(doc.querySelectorAll("#pulse-bar .pb-t.sel"), function (x) { x.classList.remove("sel"); }); t.classList.add("sel");
    var B = doc.getElementById("pulse-bar"); if (B) { tel(B); B._h = ""; }   /* next paint bakes the selection into the markup */
  }, true);
  /* ← / → move the selection along the band; with a chart open, the chart follows */
  doc.addEventListener("keydown", function (e) {
    if ((e.key !== "ArrowLeft" && e.key !== "ArrowRight") || e.altKey || e.ctrlKey || e.metaKey) return;
    var a = doc.activeElement; if (a && (/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) || a.isContentEditable)) return;
    var L = [].slice.call(doc.querySelectorAll("#pulse-bar .pb-t[data-pc]")); if (!L.length) return;
    var i = L.findIndex(function (x) { return x.classList.contains("sel"); }), j = Math.max(0, Math.min(L.length - 1, (i < 0 ? 0 : i) + (e.key === "ArrowRight" ? 1 : -1))); if (j === i) return;
    e.preventDefault(); var t = L[j], k = t.getAttribute("data-pc");
    SELK = k; try { localStorage.setItem("desk.pb.sel", k); } catch (x) {}
    L.forEach(function (x) { x.classList.toggle("sel", x === t); });
    var B = doc.getElementById("pulse-bar"); if (B) { tel(B); B._h = ""; }
    if (doc.body.classList.contains("pc-open") && root.PRICE_CHART) PRICE_CHART.open(k);
  });
  function mountBar() {
    var g = doc.getElementById("gnav"); if (!g) return;
    var B = doc.getElementById("pulse-bar");
    /* the band sits above the menu and is frozen at the very top; the menu freezes right under it (live.js sizes --strip-h from the band) */
    if (!B) { B = doc.createElement("div"); B.id = "pulse-bar"; B.className = "no-nf no-tx"; B.setAttribute("aria-label", "Market pulse"); }
    var gf = doc.getElementById("app-frame"); if (gf && gf.contains(g)) g = gf;   /* shell.js frame: the band sits above the rail + page */
    if (B.nextSibling !== g) g.parentNode.insertBefore(B, g);
    var h = bar(); if (B._h !== h) { B.innerHTML = '<div class="pb-tel" aria-live="polite"></div>' + h; B._h = h; decorate(B); }
  }
  /* >3% movers get the edge; the active-feed line mirrors the selected tile */
  function decorate(B) {
    [].forEach.call(B.querySelectorAll(".pb-t"), function (t) { var p = t.querySelector(".pb-pc"), v = p ? parseFloat(p.textContent.replace(/[^\d.\-−+]/g, "").replace("−", "-")) : NaN; t.classList.toggle("pb-mv", isFinite(v) && Math.abs(v) > 3); });
    var now = Date.now(), et = new Date(new Date().toLocaleString("en-US", { timeZone: "America/Toronto" })), dw = et.getDay(), hh = et.getHours();
    var fut = !(dw === 6 || (dw === 0 && hh < 18) || (dw === 5 && hh >= 17) || hh === 17);   /* CME Globex hours, ET */
    [].forEach.call(B.querySelectorAll(".pb-t[data-ts]"), function (t) {
      var k = t.getAttribute("data-pc") || "", ts = Date.parse(t.getAttribute("data-ts")), open = /^(corn|soybeans|wheat)$/.test(k) ? (root.MKT && MKT.grain ? MKT.grain() : fut) :
        /^(spx|ixic|dji|rut|vix)$/.test(k) ? (root.MKT && MKT.us ? MKT.us() : fut) : fut;
      t.classList.toggle("pb-stale", !!open && isFinite(ts) && now - ts > 45 * 60000 && !t.classList.contains("pb-old"));
    });
    tel(B);
  }
  function tel(B) {
    var E = B.querySelector(".pb-tel"), t = B.querySelector(".pb-t.sel") || B.querySelector(".pb-t[data-pc]"); if (!E || !t) return;
    var k = t.getAttribute("data-pc"), g = t.closest(".pb-g"), gn = g ? g.querySelector("em").textContent : "", n = t.querySelector("span").textContent, v = t.querySelector("b").textContent,
      pc = t.querySelector(".pb-pc"), ab = t.querySelector("i"), dir = t.classList.contains("up") ? "up" : t.classList.contains("dn") ? "dn" : "", x = wi(k === "usdcad" ? "usdcad" : k), d = x && x.dec != null ? Math.min(x.dec, 4) : 2;
    var rng = x && x.high != null && x.low != null && !t.classList.contains("pb-old") ? '<span>DAY RANGE <b>' + nf(x.low, d) + " – " + nf(x.high, d) + "</b></span>" : "";
    var h = '<span class="k">ACTIVE</span><b>' + esc(n) + '</b><span class="g">' + esc(gn) + "</span><b>" + esc(v) + "</b>" + (pc ? '<span class="' + dir + '">' + esc(pc.textContent) + "</span>" : "") +
      (ab && ab.textContent.trim() ? '<span class="' + dir + '">' + esc(ab.textContent) + "</span>" : "") + rng + (t.getAttribute("data-ct") && /\d{2}$/.test(t.getAttribute("data-ct")) ? '<span>FUT <b>' + esc(mon(t.getAttribute("data-ct"))) + "</b> " + esc(t.getAttribute("data-ct")) + (t.getAttribute("data-opt") ? " · " + esc(t.getAttribute("data-opt").replace(/^Options /, "OPT ")) : "") + "</span>" : "") + (t.classList.contains("pb-old") ? "<span>market closed · last session</span>" : "") + fresh(t) +
      whyHTML(B, k);
    if (E._h !== h) { E.innerHTML = h; E._h = h; }
  }
  function fresh(t) {
    var fk = t.getAttribute("data-fk"); if (!fk) return "";
    var ts = Date.parse(t.getAttribute("data-ts") || ""), src = t.getAttribute("data-src") || "", tm = isFinite(ts) ? new Date(ts).toLocaleString("en-US", { timeZone: "America/Toronto", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) + " ET" : "";
    var lab = t.classList.contains("pb-sus") ? "CHECK · move outside normal range" : t.classList.contains("pb-stale") ? "STALE" : fk === "daily" ? "DAILY CLOSE" : fk === "live" ? "LIVE" : "DELAYED";
    return '<span class="fr ' + (t.classList.contains("pb-stale") || t.classList.contains("pb-sus") ? "bad" : fk) + '">' + lab + "</span><span>" + esc(src) + (tm ? " · " + tm : "") + "</span>";
  }
  /* WHY line (owner, Nov 29 2026): when a market makes a material move - a big % day, a moving-average cross or a new
     20-day high/low - the band names the fundamental reason found by the cue engine (cues.json, top sources), rotating
     through every mover and every correlation break. No reason found = said so; nothing is invented. */
  var WROT = 0;
  function pcnum(t) { var p = t.querySelector(".pb-pc"); return p ? parseFloat(p.textContent.replace("\u2212", "-").replace(/[^\d.\-+]/g, "")) : NaN; }
  /* level triggers only when the tile and the cue engine price the same contract (a Dec tile vs a Mar MA would lie) */
  function sameCt(ct, m, pv) {
    var MO = { jan: "F", feb: "G", mar: "H", apr: "J", may: "K", jun: "M", jul: "N", aug: "Q", sep: "U", oct: "V", nov: "X", dec: "Z" };
    var a = /\.(CBT|NYM|CMX|NYB)$/.test(m.sym || "") ? m.sym.replace(/\..*$/, "").slice(-3) : "";
    if (ct && a) { var x = ct.match(/([FGHJKMNQUVXZ])\s?'?(\d{2})\b/) || ct.match(/(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\w*\s?'?(?:20)?(\d{2})\b/i);
      if (x) return (MO[x[1].slice(0, 3).toLowerCase()] || x[1].toUpperCase()) + x[2] === a; }
    return Math.abs(pv / m.last - 1) < 0.02;
  }
  function movers(B) {
    var C = root.CUES; if (!C || !C.markets) return [];
    var out = [];
    [].forEach.call(B.querySelectorAll(".pb-t[data-pc]"), function (t) {
      var k = t.getAttribute("data-pc"), m = C.markets[k]; if (!m || t.classList.contains("pb-sus") || t.classList.contains("pb-stale")) return; var old = t.classList.contains("pb-old");
      var p = pcnum(t), pv = parseFloat(t.getAttribute("data-pv")), why = [];
      if (isFinite(p) && Math.abs(p) >= m.th / 4) why.push((p > 0 ? "+" : "") + p.toFixed(2) + "%");
      if (isFinite(pv) && m.prev != null && sameCt(t.getAttribute("data-ct"), m, pv)) {
        ["200", "100", "50"].forEach(function (n) { var a = m.ma[n]; if (a == null) return;
          if (m.prev < a && pv >= a) why.push("crossed above " + n + "D " + nf(a, Math.min(m.dec, 4))); else if (m.prev > a && pv <= a) why.push("broke below " + n + "D " + nf(a, Math.min(m.dec, 4))); });
        if (pv > m.hi20 && !(p < 0)) why.push("new 20-day high"); else if (pv < m.lo20 && !(p > 0)) why.push("new 20-day low");
      }
      if (!why.length) return;
      if (old) why.push("last session");
      var dir = isFinite(p) ? (p >= 0 ? "up" : "down") : (pv >= m.prev ? "up" : "down"), W = C.why && C.why[k] && C.why[k][dir] || [];
      out.push({ k: k, n: t.querySelector("span").textContent, dir: dir, trig: why, h: W.map(function (i) { return C.heads[i]; }).filter(Boolean), score: Math.abs(p || 0) / m.th });
    });
    out.sort(function (a, b) { return b.score - a.score; });
    return out;
  }
  function whyHTML(B, sel) {
    var C = root.CUES, L = movers(B), lab = function (k) { return C.markets[k] ? C.markets[k].name : k; };
    (C && C.breaks || []).forEach(function (r) { L.push({ brk: r }); });
    if (!L.length) return '<span class="r">click a tile to inspect · <kbd>←</kbd><kbd>→</kbd> move</span>';
    var i = 0; for (var j = 0; j < L.length; j++) if (L[j].k === sel) { i = j; break; }
    var x = L[(i + WROT) % L.length], h;
    if (x.brk) { var r = x.brk;
      h = '<span class="wk br">CORRELATION</span><b>' + esc(lab(r.a)) + '</b> <span class="' + (r.a_chg >= 0 ? "up" : "dn") + '">' + (r.a_chg > 0 ? "+" : "") + r.a_chg + '%</span> with <b>' + esc(lab(r.b)) + '</b> <span class="' + (r.b_chg >= 0 ? "up" : "dn") + '">' + (r.b_chg > 0 ? "+" : "") + r.b_chg + "%</span> — they normally move " + (r.rho < 0 ? "opposite" : "together") + " (90D ρ " + r.rho.toFixed(2) + ")";
    } else {
      var hd = x.h[0];
      h = '<span class="wk">WHY ' + (x.dir === "up" ? "▲" : "▼") + '</span>' + (hd && hd.data ? '<span class="wk dt">DATA</span>' : "") + '<b>' + esc(x.n) + '</b> <span class="' + (x.dir === "up" ? "up" : "dn") + '">' + esc(x.trig.join(" · ")) + "</span> — " +
        (hd ? (function () { var dv = (C.drivers || []).filter(function (d) { return (hd.drivers || []).indexOf(d.id) >= 0 && d.markets.indexOf(x.k) >= 0; })[0]; return dv ? esc(dv.label) + ": " : ""; })() +
          '<a href="' + (root.safeUrl ? safeUrl(hd.url) : "#") + '" target="_blank" rel="noopener">' + esc(hd.title) + '</a> <span class="ws">' + esc(hd.outlet) + " · " + new Date(hd.ts).toLocaleTimeString("en-US", { timeZone: "America/Toronto", hour: "numeric", minute: "2-digit" }) + " ET</span>"
          : '<span class="ws">no fundamental cause reported yet in top sources</span>');
    }
    return '<span class="wy" title="' + esc(h.replace(/<[^>]+>/g, "")) + '">' + h + (L.length > 1 ? ' <span class="ws">' + ((i + WROT) % L.length + 1) + "/" + L.length + "</span>" : "") + "</span>";
  }


  /* ---------- 2. key events, rolling, with a countdown to the next one ---------- */
  var EVI = 0, NEXT = null;
  function cd(t) { var s = Math.max(0, Math.round((t - Date.now()) / 1000)), d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60), x = s % 60;
    return (d ? d + "d " : "") + (d || h ? h + "h " : "") + ("0" + m).slice(-2) + "m " + ("0" + x).slice(-2) + "s"; }
  function tick() { var b = doc.querySelector("[data-st-cd]"); if (!b) return; var t = +b.getAttribute("data-st-cd"); if (t <= Date.now()) { paint(); return; } var v = cd(t); if (b.textContent !== v) b.textContent = v; }
  function evList() {
    var now = Date.now(), L = [], seen = {};
    try { for (var d = 0; d < 7; d++) (EVENTS.on(now + d * 864e5) || []).forEach(function (e) {
      var lb = String(e.label || "").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
      if (!(e.t > now) || !lb || /refresh|on the desk|session opens|session closes|settlement|grains (open|close)|hard exit|desk rule/i.test(lb) || seen[lb + e.t]) return; seen[lb + e.t] = 1; L.push({ t: e.t, lb: lb, hi: !!e.high, imp: e.high || e.impact === "High" ? "h" : e.impact === "Medium" ? "m" : "l" }); }); } catch (e) {}
    L.sort(function (a, b) { return a.t - b.t; });
    var hi = L.filter(function (e) { return e.hi; }); return (hi.length >= 3 ? hi : L).slice(0, 8);
  }
  function events() {
    var L = evList(); if (!L.length) return '<section class="st-sec st-ev"><div class="st-h"><b>Key events</b></div><div class="st-evw"><p class="st-none">Nothing scheduled in the next 7 days on the loaded calendar.</p></div></section>';
    NEXT = L[0];
    var IMP = { h: ["HIGH", "Red = high importance"], m: ["MED", "Amber = medium importance"], l: ["LOW", "Grey = low importance"] };
    return '<section class="st-sec st-ev"><div class="st-h"><b>Key events</b><span>' + L.length + ' upcoming · <a href="#" data-evgo="events:">all</a></span></div>' +
      '<div class="st-cd ' + L[0].imp + '"><span class="st-cdl">Next</span><b class="st-cdt" data-st-cd="' + L[0].t + '">' + cd(L[0].t) + '</b><span class="st-cdn" title="' + esc(L[0].lb) + '">' + esc(L[0].lb) + "</span></div>" +
      '<div class="st-evw" aria-live="polite"><ul class="st-evl">' +
      L.map(function (e) { return '<li class="i' + e.imp + '"><i class="st-imp" title="' + IMP[e.imp][1] + '">' + IMP[e.imp][0] + "</i><time>" + day(e.t) + " " + hm(e.t) + '</time><span title="' + esc(e.lb) + '">' + esc(e.lb) + "</span></li>"; }).join("") + "</ul></div></section>";
  }
  function roll() {   /* one line at a time, sliding up every 4 s */
    var ul = doc.querySelector(".st-evl"); if (!ul || ul.children.length < 2 || doc.hidden) return;
    var n = ul.children.length; EVI = (EVI + 1) % n;
    ul.style.transform = "translateY(" + (-EVI * 22) + "px)";
  }

  /* ---------- 3. breakouts, three lines ---------- */
  /* one-line read: "Crossed below its 200-day MA (615.15) — provisional…" -> "▼ Below 200D MA 615.15 *" (full text in the tooltip) */
  function brShort(t, dir) {
    var ar = dir > 0 ? "▲ " : dir < 0 ? "▼ " : "", pv = /provisional/i.test(t) ? " *" : "", m;
    t = t.replace(/\s*—\s*provisional.*$/i, "");
    if ((m = /^(Crossed|Closed) (above|below) its (\d+)-day (EMA|MA)\s*\(([^)]+)\)/i.exec(t))) return ar + (m[1] === "Closed" ? "Closed " + m[2] : m[2][0].toUpperCase() + m[2].slice(1)) + " " + m[3] + "D " + m[4].toUpperCase() + " " + m[5] + pv;
    if ((m = /^New (day|52-week|intraday) (high|low)\s*([\d.,]+)?/i.exec(t))) return ar + (m[1] === "52-week" ? "52W " : "Day ") + m[2] + (m[3] ? " " + m[3] : "") + pv;
    return ar + t + pv;
  }
  function breakouts() {
    var B = root.BREAKOUTS && BREAKOUTS.data && BREAKOUTS.data(), E = (B && B.events || []).slice().sort(function (a, b) { return Date.parse(b.t) - Date.parse(a.t); }).slice(0, 3);
    return '<section class="st-sec st-br"><div class="st-h"><b>Breakouts</b><span title="* = provisional until the close · hover a line for the full text">* until close · live · <a href="#" data-st-go="breakouts">open</a></span></div>' +
      (E.length ? '<ul class="st-brl">' + E.map(function (e) { var nmv = (BREAKOUTS.name && BREAKOUTS.name(e)) || e.n || e.s;
        nmv = ({ "S&P/TSX Composite": "TSX", "Mexico IPC": "IPC", "Dow Jones Industrial": "Dow", "Nasdaq Composite": "Nasdaq", "Russell 2000": "Russell", "Euro Stoxx 50": "Stoxx 50", "Hang Seng": "HSI", "Nikkei 225": "Nikkei" })[nmv] || nmv.replace(/ (Composite|Industrial Average|Index)$/, "");   /* the name, not the ticker (owner, Nov 24 2026) */
        var full = String(e.txt || "").replace(/^\S+\s+—\s+/, "");
        return '<li class="' + (e.dir > 0 ? "u" : "d") + '" data-st-id="' + esc(e.id) + '" title="' + esc(nmv + " (" + e.s + ") — " + full) + '"><time>' + hm(Date.parse(e.t)) + "</time><b>" + esc(nmv) + "</b><span>" + esc(brShort(full, e.dir)) + "</span></li>"; }).join("") + "</ul>"
        : '<p class="st-none">No breakouts yet today — the scanner runs every 5 min, 8 AM–6 PM ET on weekdays.</p>') + "</section>";
  }

  /* ---------- mount inside the feed drawer, above the feed ---------- */
  var lastBr = "";
  function paint() {
    var host = doc.querySelector(".fr-drawer .fr-top"); if (!host) { mountBar(); return; }
    mountBar();
    var p = "", e = events(), b = breakouts();
    var P = host.querySelector(".st-w1"), Ev = host.querySelector(".st-w2"), Br = host.querySelector(".st-w3");
    if (!P) { host.innerHTML = '<div class="st-w1"></div><div class="st-w2"></div><div class="st-w3"></div>'; P = host.querySelector(".st-w1"); Ev = host.querySelector(".st-w2"); Br = host.querySelector(".st-w3"); }
    if (P._h !== p) { P.innerHTML = p; P._h = p; P.style.display = p ? "" : "none"; }
    var ek = e.replace(/(data-st-cd="\d+">)[^<]*/, "$1");   /* the countdown ticks on its own — not a reason to redraw */
    if (Ev._h !== ek) { Ev.innerHTML = e; Ev._h = ek; EVI = 0; }
    if (Br._h !== b) { var first = !Br._h; Br.innerHTML = b; Br._h = b; var top = Br.querySelector(".st-brl li"); if (top && !first && top.getAttribute("data-st-id") !== lastBr) top.classList.add("st-new"); lastBr = top ? top.getAttribute("data-st-id") : ""; }
  }
  doc.addEventListener("click", function (ev) {
    var g = ev.target.closest && ev.target.closest("[data-st-grain]");
    if (g) { var k = g.getAttribute("data-st-grain");
      /* on a grain or USD/CAD page (Grains or Positioning) keep the report and switch the commodity; elsewhere open Grains on it */
      var pick = vis(k);
      if (pick) pick.click();
      else { var gb = doc.querySelector('[data-gnav="grains"]'); if (gb) gb.click(); setTimeout(function () { var p2 = doc.querySelector('[data-grain-pick="' + k + '"]'); if (p2) p2.click(); }, 60); }
      setTimeout(paint, 120); return; }
    var go = ev.target.closest && ev.target.closest("[data-st-go]");
    if (go) { ev.preventDefault(); var b = doc.querySelector('[data-gnav="' + go.getAttribute("data-st-go") + '"]'); if (b) b.click(); }
  });
  setInterval(paint, 2000); setInterval(roll, 4000); setInterval(function () { var B = doc.getElementById("pulse-bar"); if (B && !(B.matches && B.matches(":hover"))) { WROT++; tel(B); } }, 8000); root.addEventListener("cues:update", function () { var B = doc.getElementById("pulse-bar"); if (B) tel(B); }); setInterval(tick, 1000); setTimeout(paint, 800);

  var st = doc.createElement("style");
  st.textContent =
    ".fr-top{flex:0 0 auto;display:flex;flex-direction:column;gap:8px;margin:0 0 10px;padding-right:22px}.fr-top:empty{display:none}" +
    ".st-sec{border:1px solid rgba(255,255,255,.10);border-radius:9px;background:rgba(255,255,255,.03);padding:7px 8px}" +
    ".st-h{display:flex;justify-content:space-between;align-items:baseline;gap:8px;margin-bottom:5px}.st-h b{font:700 10.5px 'IBM Plex Mono',monospace;letter-spacing:.12em;text-transform:uppercase;color:#d9b46a}.st-h span{font-size:10.5px;color:var(--muted)}.st-h a{color:var(--cyan)}" +
    ".st-gs{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:5px;margin-bottom:6px}" +
    ".st-g{appearance:none;text-align:left;border:1px solid rgba(255,255,255,.12);background:rgba(0,0,0,.18);border-radius:7px;padding:5px 7px;cursor:pointer;color:var(--ink);display:flex;flex-direction:column;gap:1px;min-width:0}" +
    ".st-g:hover{border-color:#d9b46a}.st-g.on{border-color:#d9b46a;box-shadow:inset 0 -2px 0 #d9b46a}.st-gn{font:600 11px 'IBM Plex Sans',sans-serif;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.st-gn small{display:block;font:10px 'IBM Plex Mono',monospace;color:var(--faint)}" +
    ".st-gv{font:700 15px 'IBM Plex Mono',monospace;font-variant-numeric:tabular-nums}.st-gc{font:600 10.5px/1.3 'IBM Plex Mono',monospace;white-space:nowrap}.st-gc.up,.st-k i.up{color:#3fb97f}.st-gc.dn,.st-k i.dn{color:#ff6b62}" +
    ".st-ks{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:4px 6px}.st-k{min-width:0}.st-k span{display:block;font:600 9.5px 'IBM Plex Mono',monospace;color:var(--faint);text-transform:uppercase;letter-spacing:.04em;white-space:nowrap}" +
    ".st-k b{display:block;font:600 12px 'IBM Plex Mono',monospace;color:var(--ink);font-variant-numeric:tabular-nums;white-space:nowrap}.st-k i{display:block;font:normal 10px 'IBM Plex Mono',monospace;color:var(--faint);white-space:nowrap}.st-kp{cursor:pointer}.st-kp:hover b{color:#d9b46a}" +
    ".st-evw{height:22px;overflow:hidden;position:relative}.st-evl{list-style:none;margin:0;padding:0;transition:transform .55s cubic-bezier(.3,.7,.2,1)}.st-evl li{height:22px;display:flex;gap:7px;align-items:center;font-size:12px;white-space:nowrap}" +
    ".st-evl time{font:600 10.5px 'IBM Plex Mono',monospace;color:var(--cyan);flex:0 0 auto}.st-evl li.hi time{color:#e3c14d}.st-evl span{overflow:hidden;text-overflow:ellipsis;color:var(--ink)}" +
    ".st-brl{list-style:none;margin:0;padding:0}.st-brl li{display:grid;grid-template-columns:auto minmax(0,max-content) minmax(0,1fr);gap:6px;align-items:baseline;font-size:11.5px;line-height:1.4;border-left:2px solid transparent;padding:3px 0 3px 6px;white-space:nowrap}" +
    ".st-brl li b{max-width:120px;overflow:hidden;text-overflow:ellipsis}.st-brl li span{overflow:hidden!important;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;white-space:normal!important}" +
    ".st-brl li.u{border-left-color:#3fb97f}.st-brl li.d{border-left-color:#4f8cff}.st-brl li.u b,.st-brl li.u span{color:#3fb97f}.st-brl li.d b,.st-brl li.d span{color:#6ea2ff}.st-brl time{font:10.5px 'IBM Plex Mono',monospace;color:var(--faint)}.st-brl b{font:700 11px 'IBM Plex Mono',monospace}.st-brl span{color:var(--ink);white-space:normal;overflow-wrap:anywhere}.st-brl time{white-space:nowrap}.st-brl b{white-space:nowrap}" +
    ".st-brl li.st-new{animation:stIn .6s ease-out}@keyframes stIn{from{opacity:0;background:rgba(217,180,106,.25)}to{opacity:1;background:transparent}}" +
    ".st-g.up{background:rgba(63,185,127,.13);border-color:rgba(63,185,127,.45)}.st-g.dn{background:rgba(255,107,98,.13);border-color:rgba(255,107,98,.45)}" +
    ".st-k{border-radius:6px;padding:3px 5px;border:1px solid transparent}.st-k.up{background:rgba(63,185,127,.12);border-color:rgba(63,185,127,.35)}.st-k.dn{background:rgba(255,107,98,.12);border-color:rgba(255,107,98,.35)}.st-k.flat{background:rgba(255,255,255,.03)}" +
    ".st-cd{display:grid;grid-template-columns:auto auto 1fr;gap:6px;align-items:baseline;padding:4px 6px;margin-bottom:4px;border-radius:6px;background:rgba(255,255,255,.04);border-left:3px solid #8f9db3}.st-cd.h{border-left-color:#ff5a52;background:rgba(255,90,82,.10)}.st-cd.m{border-left-color:#e3a33a}" +
    ".st-cdl{font:700 9.5px 'IBM Plex Mono',monospace;letter-spacing:.1em;text-transform:uppercase;color:var(--faint)}.st-cdt{font:700 13px 'IBM Plex Mono',monospace;color:var(--ink);font-variant-numeric:tabular-nums;white-space:nowrap}.st-cdn{font-size:11.5px;color:var(--muted);overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;white-space:normal}" +
    ".st-imp{font:700 8.5px 'IBM Plex Mono',monospace;font-style:normal;padding:1px 4px;border-radius:3px;flex:0 0 auto;letter-spacing:.04em}.st-evl li.ih .st-imp{background:#ff5a52;color:#fff}.st-evl li.im .st-imp{background:#e3a33a;color:#1a1a1a}.st-evl li.il .st-imp{background:rgba(143,157,179,.3);color:var(--muted)}" +
    ".st-evl li.ih time{color:#ff7a72}" +
    /* Market pulse band — soft, matte, easy on the eye (owner, Nov 26 2026): hairline borders, % in soft pills, >3% movers get a
       2px edge, the selected tile gets a cyan ring + faint top sheen + a live dot; nothing shifts layout */
    "#pulse-bar{position:sticky;top:0;z-index:42;display:flex;flex-wrap:wrap;gap:5px 0;align-items:flex-start;padding:5px 14px 7px;margin:0;background:var(--bg,#05080c);border-bottom:1px solid rgba(255,255,255,.06);box-shadow:0 8px 18px -14px rgba(0,0,0,.6)}" +
    "#pulse-bar:empty{display:none}.pb-g{display:flex;flex-direction:column;gap:3px;flex:0 0 auto;padding:0 5px;border-left:1px solid rgba(255,255,255,.05)}.pb-g:first-child{border-left:0;padding-left:0}" +
    ".pb-g>em{font:600 9.5px 'IBM Plex Mono',monospace;font-style:normal;letter-spacing:.09em;text-transform:uppercase;color:#cdb07a;border-left:2px solid rgba(217,180,106,.7);padding-left:6px;line-height:1.1}" +
    ".pb-r{display:flex;gap:3px}" +
    ".pb-t{appearance:none;position:relative;min-width:0;border:1px solid rgba(255,255,255,.065);border-radius:6px;padding:2px 5px 2px;background:rgba(255,255,255,.022);color:var(--ink);line-height:1.22;font:inherit;" +
      "display:grid;grid-template-columns:auto auto;justify-content:center;text-align:center;column-gap:4px;row-gap:0;transition:border-color .15s,background-color .15s,box-shadow .15s,transform .15s}" +
    ".pb-t span{grid-column:1;grid-row:1;font:600 8.5px 'IBM Plex Mono',monospace;color:rgba(214,222,235,.62);text-transform:uppercase;letter-spacing:.04em;white-space:nowrap;align-self:center}" +
    ".pb-t .pb-pc{grid-column:2;grid-row:1;justify-self:end;align-self:center;font:600 8.5px 'IBM Plex Mono',monospace;font-style:normal;white-space:nowrap;padding:0 3px;border-radius:3px;color:rgba(214,222,235,.6);background:rgba(255,255,255,.05)}" +
    ".pb-t b{grid-column:1/3;grid-row:2;justify-self:center;font:600 12.5px 'IBM Plex Mono',monospace;font-variant-numeric:tabular-nums;white-space:nowrap;color:#e6ebf3}" +
    ".pb-t i{grid-column:1/3;grid-row:3;justify-self:center;font:500 9.5px 'IBM Plex Mono',monospace;font-style:normal;font-variant-numeric:tabular-nums;color:rgba(214,222,235,.5);white-space:nowrap}" +
    ".pb-t.up .pb-pc{color:#7fd3a8;background:rgba(80,190,140,.12)}.pb-t.up i{color:#7fd3a8}.pb-t.dn .pb-pc{color:#f2a19b;background:rgba(240,120,110,.12)}.pb-t.dn i{color:#f2a19b}" +
    ".pb-t.pb-mv.up{box-shadow:inset 2px 0 0 rgba(127,211,168,.75)}.pb-t.pb-mv.dn{box-shadow:inset 2px 0 0 rgba(242,161,155,.75)}" +
    ".pb-t u,.pb-t s{text-decoration:none}.pb-ar{font-size:7px;margin-right:2px;vertical-align:1px}" +
    ".pb-btn{cursor:pointer}.pb-btn:hover{border-color:rgba(255,255,255,.16);background-color:rgba(255,255,255,.045)}" +
    /* selected */
    "#pulse-bar .pb-t.sel{border-color:#6ed2eb;box-shadow:0 0 0 1.5px rgba(110,210,235,.45),0 5px 14px -6px rgba(110,210,235,.45);transform:translateY(-1px);" +
      "background:radial-gradient(120% 70% at 50% 0%,rgba(110,210,235,.14),rgba(110,210,235,0) 70%),rgba(255,255,255,.035)}" +
    "#pulse-bar .pb-t.sel span{color:#bfe9f4}#pulse-bar .pb-t.sel b{color:#f5f8fc}#pulse-bar .pb-t.sel span::after{content:'';display:inline-block;width:5px;height:5px;border-radius:50%;background:#6ed2eb;margin-left:4px;vertical-align:1px;animation:pbDot 1.8s ease-in-out infinite}" +
    "@keyframes pbDot{0%,100%{opacity:1;box-shadow:0 0 0 0 rgba(110,210,235,.55)}50%{opacity:.55;box-shadow:0 0 0 3px rgba(110,210,235,0)}}" +
    ".pb-btn:focus-visible{outline:1px solid rgba(217,180,106,.9);outline-offset:1px}" +
    "#pulse-bar .pb-t.pb-old{background:rgba(143,157,179,.05);border-color:rgba(143,157,179,.12);box-shadow:none;filter:saturate(.2);opacity:.72}#pulse-bar .pb-t.sel.pb-old{filter:none;opacity:1}" +
    /* active-feed line: what is selected, at a glance */
    ".pb-tel{flex:0 0 100%;display:flex;flex-wrap:nowrap;align-items:center;gap:10px;overflow:hidden;white-space:nowrap;font:500 10px 'IBM Plex Mono',monospace;color:rgba(214,222,235,.55);padding:1px 0 3px;border-bottom:1px solid rgba(255,255,255,.04);margin-bottom:1px}" +
    ".pb-tel .k{color:#6ed2eb;letter-spacing:.1em;font-weight:600}.pb-tel .k::before{content:'';display:inline-block;width:5px;height:5px;border-radius:50%;background:#6ed2eb;margin-right:5px;vertical-align:1px;animation:pbDot 1.8s ease-in-out infinite}" +
    ".pb-tel .wy{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;margin-left:auto;text-align:right;animation:pbWy .6s ease}.pb-tel .wy a{color:#d9e2ee;text-decoration:none;border-bottom:1px dotted rgba(255,255,255,.25)}.pb-tel .wy a:hover{color:#fff}" +
    ".pb-tel .wk{color:#d9b46a;letter-spacing:.1em;font-weight:600;margin-right:6px}.pb-tel .wk.br{color:#b9a3f0}.pb-tel .wk.dt{color:#6ed2eb;border:1px solid rgba(110,210,235,.35);border-radius:3px;padding:0 3px;font-size:8.5px}.pb-tel .ws{color:rgba(214,222,235,.45);font-size:9.5px}@keyframes pbWy{from{opacity:0;transform:translateY(3px)}to{opacity:1;transform:none}}" +
    ".pb-tel .fr{font-size:8.5px;letter-spacing:.08em;border:1px solid rgba(255,255,255,.14);border-radius:3px;padding:0 3px;color:rgba(214,222,235,.7)}.pb-tel .fr.live{color:#7fd3a8;border-color:rgba(127,211,168,.4)}.pb-tel .fr.bad{color:#f2a19b;border-color:rgba(242,161,155,.45)}" +
    "#pulse-bar .pb-t.pb-stale{opacity:.55;outline:1px dashed rgba(242,161,155,.35);outline-offset:-1px}#pulse-bar .pb-t.pb-sus b{text-decoration:underline dotted rgba(242,161,155,.7)}" +
    "#pulse-bar .pb-t .pb-mo{text-decoration:none;font-size:8.5px;letter-spacing:.04em;color:#cdb07a;opacity:.85;margin-left:2px;text-transform:none}" +
    ".pb-tel b{color:#e6ebf3;font-weight:600}.pb-tel .g{text-transform:uppercase;letter-spacing:.06em;font-size:9px}.pb-tel .up{color:#7fd3a8}.pb-tel .dn{color:#f2a19b}.pb-tel .r{margin-left:auto;font-size:9.5px}.pb-tel kbd{font:inherit;border:1px solid rgba(255,255,255,.12);border-radius:3px;padding:0 3px;margin:0 1px}" +
    "@media (max-width:760px){#pulse-bar{position:relative;top:auto!important;flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none;padding:6px 10px}#pulse-bar::-webkit-scrollbar{display:none}.pb-tel{display:none}}" +
    ".pb-t.pb-dv{border-style:dashed}" +
    "body.locked #pulse-bar{display:none}#status-strip{display:none!important}.topbar h1,.topbar .sub{display:none!important}#grains-head{display:none!important}body.gr3 main{display:block!important}" +
    ".st-none{margin:0;font-size:11.5px;color:var(--muted)}" +
    "@media (prefers-reduced-motion:reduce){.st-evl{transition:none}.st-brl li.st-new{animation:none}}";
  doc.head.appendChild(st);
  root.SIDE_TOP = { paint: paint };
})();

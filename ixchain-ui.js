/* ixchain-ui.js — index options chain, Bloomberg-style ladder (owner, Dec 2 2026). US Markets › Options chain (S&P 500, Nasdaq 100,
   Dow Jones) and India › Options chain (NIFTY 50, BANK NIFTY, SENSEX).
   Same layout as the grain chain: CALLS left, STRIKE centre, PUTS right (mirrored); index-level marker row between strikes; ATM row,
   in-the-money shading, OI heat bars, call/put walls and max pain tagged on the strike.
   Data: ixchain.json (`ixchain` branch, scripts/ixchain.py every 15 min in the US session) — Yahoo Finance chains of the Cboe-listed
   contracts, delayed ~15 min: last, bid, ask, change, volume, open interest, IV. Value = bid/ask mid (last trade when there is no
   two-sided quote) — market prices, no model. OI change = against the previous session's OI kept by the job.
   India: NSE and BSE option chains are not collected (their terms prohibit automated collection without consent): labelled
   UNAVAILABLE, never filled in. */
(function (root) {
  "use strict";
  var doc = root.document, REPO = (root.LIVE_CONFIG && root.LIVE_CONFIG.liveRepo) || "anirudhpdoshi/AGRITrade";
  var API = "https://api.github.com/repos/" + REPO + "/contents/ixchain.json?ref=ixchain", RAW = "https://raw.githubusercontent.com/" + REPO + "/ixchain/ixchain.json";
  var D = null, etag = "", lastTry = 0, err = "";
  var IX = { us: [["SPX", "S&P 500", "ES"], ["NDX", "Nasdaq 100", "NQ"], ["DJX", "Dow Jones", "YM"]], india: [["NIFTY", "NIFTY 50"], ["BANKNIFTY", "BANK NIFTY"], ["SENSEX", "SENSEX"]] };
  var S = { us: { ix: "SPX", ek: "weekly", e: "", rng: "3", side: "both", oi: true, cmp: [] }, india: { ix: "NIFTY", ek: "weekly", e: "", rng: "3", side: "both", oi: true, cmp: [] } };
  try { var sv = JSON.parse(localStorage.getItem("desk.ixc") || "null"); if (sv) ["us", "india"].forEach(function (m) { if (sv[m]) for (var k in sv[m]) S[m][k] = sv[m][k]; }); } catch (e) {}
  function save() { try { localStorage.setItem("desk.ixc", JSON.stringify(S)); } catch (e) {} }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function f(v, d) { return v == null || !isFinite(v) ? "—" : (+v).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d }); }
  function sg(v, d) { return v == null || !isFinite(v) ? "—" : (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d }); }
  function k0(v) { if (v == null) return "—"; var a = Math.abs(v); return (v < 0 ? "−" : "") + (a >= 1e6 ? (a / 1e6).toFixed(2) + "M" : a >= 1e4 ? (a / 1e3).toFixed(0) + "K" : a >= 1e3 ? (a / 1e3).toFixed(1) + "K" : String(Math.round(a))); }
  function usd(v) { if (v == null || !isFinite(v)) return "—"; var a = Math.abs(v); return "$" + (a >= 1e9 ? (a / 1e9).toFixed(2) + "B" : a >= 1e6 ? (a / 1e6).toFixed(1) + "M" : a >= 1e3 ? (a / 1e3).toFixed(0) + "K" : a.toFixed(0)); }
  function repaint(m) { try { var P = root.MKTPAGE && MKTPAGE[m]; if (P && P.repaint) P.repaint(); } catch (e) {} }
  function load() {
    lastTry = Date.now();
    var h = { Accept: "application/vnd.github.raw+json" }; if (etag) h["If-None-Match"] = etag;
    fetch(API, { headers: h, cache: "no-store" }).then(function (r) { if (r.status === 304) return null; if (!r.ok) throw r.status; etag = r.headers.get("ETag") || ""; return r.json(); })
      .then(function (j) { if (j) { D = j; err = ""; repaint("us"); } })
      .catch(function () { fetch(RAW + "?t=" + Date.now(), { cache: "no-store" }).then(function (r) { if (!r.ok) throw r.status; return r.json(); })
        .then(function (j) { D = j; err = ""; repaint("us"); }).catch(function (e) { err = "options data unavailable right now (" + e + ")"; repaint("us"); }); });
  }
  function seg(attr, list, on, cls) { return '<div class="gr-slicer ixc-seg' + (cls ? " " + cls : "") + '" role="group">' + list.map(function (x) { return '<button type="button" ' + attr + '="' + x[0] + '" aria-pressed="' + (String(x[0]) === String(on)) + '"' + (x[2] ? " disabled" : "") + ">" + x[1] + "</button>"; }).join("") + "</div>"; }
  function ageMin(t) { return Math.max(0, Math.round((Date.now() - Date.parse(t)) / 6e4)); }
  function badge(kind, txt) { return '<span class="ixc-st ' + kind + '"><i></i>' + txt + "</span>"; }

  /* ---------- India: labelled unavailable ---------- */
  function india() {
    var st = S.india;
    return '<section class="dk-q dk-sec ixc"><header><h3>Options chain <small>NIFTY 50 · BANK NIFTY · SENSEX</small></h3>' + badge("na", "UNAVAILABLE") + "</header>" +
      '<div class="ixc-ctl">' + seg("data-ixc-ix", IX.india.map(function (x) { return [x[0], x[1]]; }), st.ix) + seg("data-ixc-ek", [["weekly", "Weekly"], ["monthly", "Monthly"]], st.ek) + "</div>" +
      '<div class="ixc-na"><b>No option chain is shown for ' + esc((IX.india.filter(function (x) { return x[0] === st.ix; })[0] || [])[1] || "") + " — " + (st.ek === "weekly" ? "weekly" : "monthly") + " expiry.</b>" +
      "<p>NIFTY 50 and BANK NIFTY options trade on NSE, SENSEX options on BSE. Both exchanges publish the live chain on their websites, but their terms of use prohibit systematic automated collection without written consent, and no licensed feed is connected here. Rather than show estimated or scraped numbers, the chain stays empty.</p>" +
      "<p>To switch it on: a licensed data feed (NSE / BSE data vendor or a broker API such as Zerodha Kite Connect, Upstox or Angel One SmartAPI on your own account), or your written go-ahead for a once-a-day personal-use pull of the exchanges' end-of-day files. The ladder, weekly/monthly tabs, OI build-up colours, PCR, max pain and walls are the same as the US chain once data is connected.</p></div></section>";
  }

  /* ---------- US chain ---------- */
  function model(st, DD) {
    var I = DD && DD.indices && DD.indices[st.ix]; if (!I) return null;
    var E = I.expiries || [], mo = function (x) { return x.kind === "monthly" || x.kind === "quarterly"; }, want = st.ek === "monthly" ? E.filter(mo) : E.filter(function (x) { return !mo(x); });
    if (!want.length) want = E;
    var X = want.filter(function (x) { return x.e === st.e; })[0] || want[0];
    var S0 = I.spot, mult = I.lot || I.mult || 100, sc = I.scale || 1;
    var rows = X.rows.map(function (r) { var C = r[1], P = r[2];
      var mid = function (q) { if (!q) return null; var b = q[1], a = q[2]; return b > 0 && a > 0 && a >= b ? { v: (a + b) / 2, m: 1 } : q[0] > 0 ? { v: q[0], m: 0 } : null; };
      var c = C ? { ltp: C[0], bid: C[1], ask: C[2], chg: C[3], vol: C[4] || 0, oi: C[5] || 0, iv: C[6], t: C[7], val: mid(C), doi: r[3] } : null;
      var p = P ? { ltp: P[0], bid: P[1], ask: P[2], chg: P[3], vol: P[4] || 0, oi: P[5] || 0, iv: P[6], t: P[7], val: mid(P), doi: r[4] } : null;
      [c, p].forEach(function (o) { if (o) o.prem = o.val ? o.oi * o.val.v * mult : null; });
      return { K: r[0], c: c, p: p }; });
    return { I: I, E: E, want: want, X: X, S: S0, rows: rows, mult: mult, sc: sc };
  }
  /* OI build-up from the contract's price change and its OI change (the usual F&O reading) */
  function build(o) { if (!o || o.doi == null || !o.doi || o.chg == null || !o.chg) return null;
    return o.chg > 0 ? (o.doi > 0 ? ["lb", "Long build-up"] : ["sc", "Short covering"]) : (o.doi > 0 ? ["sb", "Short build-up"] : ["lu", "Long unwinding"]); }
  function maxPain(rows) { var best = null;
    rows.forEach(function (a) { var pain = 0; rows.forEach(function (b) { if (b.c) pain += b.c.oi * Math.max(0, a.K - b.K); if (b.p) pain += b.p.oi * Math.max(0, b.K - a.K); }); if (!best || pain < best[1]) best = [a.K, pain]; });
    return best && best[0]; }
  function atmIv(M, X) { var S0 = M.S, best = null; X.rows.forEach(function (r) { if (!best || Math.abs(r[0] - S0) < Math.abs(best[0] - S0)) best = r; });
    if (!best) return null; var a = best[1] && best[1][6], b = best[2] && best[2][6]; return a && b ? (a + b) / 2 : a || b || null; }
  function ivAt(X, K, side) { var best = null; X.rows.forEach(function (r) { var q = r[side === "c" ? 1 : 2]; if (q && q[6] && (!best || Math.abs(r[0] - K) < Math.abs(best[0] - K))) best = [r[0], q[6]]; }); return best; }

  function view(m) {
    var US = m === "us", st = S[m], DD;
    if (US) { if (!D && Date.now() - lastTry > 15000) load(); DD = D; }
    else { var E = root.INDIAEOD && INDIAEOD.data(); DD = E && E.chains ? { indices: E.chains, errors: {}, updated_at: E.updated_at, day: E.day, band_pct: 10, source: E.source } : null; if (!DD && root.INDIAEOD && INDIAEOD.err()) err = INDIAEOD.err(); }
    var CUR = US ? "$" : "₹", money = function (v) { if (v == null || !isFinite(v)) return "—"; if (US) return usd(v); var a = Math.abs(v); return "₹" + (a >= 1e7 ? (a / 1e7).toFixed(a >= 1e9 ? 0 : 1) + " cr" : a >= 1e5 ? (a / 1e5).toFixed(1) + " L" : a.toFixed(0)); };
    var D0 = D; D = DD;
    try {
    var head = '<section class="dk-q dk-sec ixc"><header><h3>Options chain <small>' + (US ? "S&amp;P 500 · Nasdaq 100 · Dow Jones" : "NIFTY 50 · BANK NIFTY (NSE) · SENSEX (BSE)") + "</small></h3>";
    if (!D) return head + (err ? badge("na", "UNAVAILABLE") : badge("dl", "LOADING")) + '</header><p class="in-note" style="padding:12px 14px">' + (err ? esc(err) : "Loading the index option chains…") + "</p></section>";
    var M = model(st, D);
    var ixSeg = seg("data-ixc-ix", IX[m].map(function (x) { return [x[0], x[1], !(D.indices || {})[x[0]]]; }), st.ix);
    var age = ageMin(D.updated_at), live = age <= 30;
    head += (!US ? badge("old", "END OF DAY · " + new Date(D.day + "T12:00:00Z").toLocaleDateString("en-US", { timeZone: "UTC", weekday: "short", month: "short", day: "numeric" }) + " close") : live ? badge("dl", "DELAYED ~15 MIN · updated " + age + "m ago") : badge("old", "LAST PULL " + age + "m ago")) + "</header>";
    if (!M) return head + '<div class="ixc-ctl">' + ixSeg + '</div><p class="in-note" style="padding:12px 14px">' + esc((D.errors || {})[st.ix] || "This index chain could not be built on the last run.") + "</p></section>";
    var I = M.I, X = M.X, S0 = M.S, sc = M.sc, lim = st.rng === "all" ? Infinity : +st.rng / 100;
    var L = M.rows.filter(function (r) { return Math.abs(r.K / S0 - 1) <= lim && (!st.oi || (r.c && r.c.oi) || (r.p && r.p.oi)); });
    var all = M.rows, tot = all.reduce(function (a, r) { if (r.c) { a.co += r.c.oi; a.cv += r.c.vol; } if (r.p) { a.po += r.p.oi; a.pv += r.p.vol; } return a; }, { co: 0, po: 0, cv: 0, pv: 0 });
    var cw = null, pw = null; all.forEach(function (r) { if (r.K >= S0 && r.c && r.c.oi && (!cw || r.c.oi > cw.c.oi)) cw = r; if (r.K <= S0 && r.p && r.p.oi && (!pw || r.p.oi > pw.p.oi)) pw = r; });
    var mp = maxPain(all), atm = L.length ? L.reduce(function (a, b) { return Math.abs(b.K - S0) < Math.abs(a.K - S0) ? b : a; }).K : null;
    var aiv = atmIv(M, X), T = Math.max(X.dte, 0.5) / 365, em = aiv ? S0 * aiv / 100 * Math.sqrt(T) : null;
    var maxOI = Math.max.apply(null, L.map(function (r) { return Math.max(r.c ? r.c.oi : 0, r.p ? r.p.oi : 0); }).concat([1]));
    var vols = L.map(function (r) { return Math.max(r.c ? r.c.vol : 0, r.p ? r.p.vol : 0); }).filter(function (v) { return v > 0; }).sort(function (a, b) { return a - b; });
    var vSpike = vols.length ? Math.max(vols[Math.floor(vols.length * 0.9)] || 0, 100) : Infinity;
    var futTxt = I.fut_px ? (IX[m].filter(function (x) { return x[0] === st.ix; })[0] || [])[2] + " " + f(I.fut_px, 2) : "";
    var kpi = function (l, v, s) { return "<div><span>" + l + "</span><b>" + v + "</b>" + (s ? "<small>" + s + "</small>" : "") + "</div>"; };
    var kpis = '<div class="oc-kpis ixc-kpis">' +
      kpi(esc(I.name), f(I.level, 2), sc !== 1 ? "chain: DIA " + f(S0 / sc, 2) + " × 100 = " + f(S0, 0) : "index level") +
      (futTxt ? kpi("Futures", f(I.fut_px, 2), esc(futTxt.split(" ")[0]) + " front month · " + sg((I.fut_px / I.level - 1) * 100, 2) + "% basis") : "") +
      kpi("Expiry", esc(X.e), X.dte + "d · " + X.kind) + kpi("ATM strike", atm != null ? f(atm, 0) : "—", "IV " + (aiv ? f(aiv, 2) + "%" : "—")) +
      kpi("Expected move · 1σ", em ? "±" + f(em, 0) : "—", em ? f(S0 - em, 0) + " – " + f(S0 + em, 0) : "") +
      kpi("Call OI · Put OI", k0(tot.co) + " · " + k0(tot.po), "this expiry, ±" + (D.band_pct || 8) + "% strikes") +
      kpi("PCR", tot.co ? f(tot.po / tot.co, 2) : "—", "OI · volume " + (tot.cv ? f(tot.pv / tot.cv, 2) : "—")) +
      kpi("Max pain", mp != null ? f(mp, 0) : "—", mp != null ? sg((mp / S0 - 1) * 100, 2) + "% vs spot" : "") +
      kpi("Call wall", cw ? f(cw.K, 0) : "—", cw ? k0(cw.c.oi) + " OI · " + sg((cw.K / S0 - 1) * 100, 2) + "%" : "") +
      kpi("Put wall", pw ? f(pw.K, 0) : "—", pw ? k0(pw.p.oi) + " OI · " + sg((pw.K / S0 - 1) * 100, 2) + "%" : "") + "</div>";
    var ekSeg = seg("data-ixc-ek", [["weekly", "Weekly"], ["monthly", "Monthly"]], st.ek);
    var exSeg = seg("data-ixc-e", M.want.map(function (x) { return [x.e, new Date(x.e + "T12:00:00Z").toLocaleDateString("en-US", { timeZone: "UTC", month: "short", day: "numeric" }) + " <small>" + x.dte + "d" + (x.kind === "daily" ? " · d" : x.kind === "quarterly" ? " · Q" : "") + "</small>"]; }), X.e, "ixc-exp");
    var ctl = '<div class="ixc-ctl">' + ixSeg + "<span>Expiry</span>" + ekSeg + exSeg + "</div>" +
      '<div class="ixc-ctl"><span>Strikes</span>' + seg("data-ixc-rng", [["1", "±1%"], ["2", "±2%"], ["3", "±3%"], ["5", "±5%"], ["all", "All (±" + (D.band_pct || 8) + "%)"]], st.rng) +
      "<span>Show</span>" + seg("data-ixc-side", [["both", "CE + PE"], ["c", "CE"], ["p", "PE"]], st.side) + seg("data-ixc-oi", [["1", "With OI"], ["0", "Every strike"]], st.oi ? "1" : "0") + "</div>";
    /* ladder */
    var showC = st.side !== "p", showP = st.side !== "c";
    var cCols = US ? ["Vol", "OI Δ", "OI", "Prem $", "IV %", "Value", "Bid × Ask", "LTP"] : ["Vol", "OI Δ", "OI", "Prem ₹", "IV %", "Close"], pCols = cCols.slice().reverse();
    var cols = (showC ? cCols.length : 0) + (showP ? pCols.length : 0) + 2;
    var th = '<tr class="oc-sides"><th></th>' + (showC ? '<th colspan="' + cCols.length + '">CALLS (CE)</th>' : "") + '<th class="oc-k">STRIKE</th>' + (showP ? '<th colspan="' + pCols.length + '">PUTS (PE)</th>' : "") + "</tr>" +
      '<tr><th title="Strike vs the chain\'s underlying">M %</th>' + (showC ? cCols.map(function (c) { return "<th>" + c + "</th>"; }).join("") : "") + '<th class="oc-k">' + (sc !== 1 ? "Dow pts" : "Index pts") + "</th>" + (showP ? pCols.map(function (c) { return "<th>" + c + "</th>"; }).join("") : "") + "</tr>";
    var bar = function (v, side) { var w = Math.round(v / maxOI * 100); return ' style="background:linear-gradient(to ' + (side === "c" ? "left" : "right") + ",rgba(" + (side === "c" ? "63,185,127" : "224,101,95") + ",.2) " + w + "%,transparent " + w + '%)"'; };
    var cell = function (r, side, col) {
      var o = r[side], itm = side === "c" ? r.K < S0 : r.K > S0, a = itm ? ' data-itm="1"' : "";
      if (!o) return "<td" + a + ">—</td>";
      switch (col) {
        case "Vol": return "<td" + a + (o.vol >= vSpike ? ' class="ixc-vs" title="Volume spike: top 10% of strikes shown"' : "") + ">" + k0(o.vol) + "</td>";
        case "OI Δ": var B = build(o); return "<td" + a + ' class="' + (B ? "ixc-" + B[0] : o.doi > 0 ? "up" : o.doi < 0 ? "dn" : "") + '"' + (B ? ' title="' + B[1] + " (price " + sg(o.chg, 2) + ", OI " + sg(o.doi, 0) + ')"' : "") + ">" + (o.doi == null ? "—" : sg(o.doi, 0)) + "</td>";
        case "OI": return "<td" + a + bar(o.oi, side) + ' class="' + ((side === "c" ? cw : pw) && (side === "c" ? cw : pw).K === r.K ? "oc-hi-oi" : "") + '">' + k0(o.oi) + "</td>";
        case "Prem $": case "Prem ₹": return "<td" + a + ' title="Premium held = OI × value × ' + M.mult + (US ? "" : " (lot size)") + '">' + money(o.prem) + "</td>";
        case "IV %": return "<td" + a + ">" + (o.iv ? f(o.iv, 2) : "—") + "</td>";
        case "Value": return "<td" + a + ' class="oc-v' + (o.val && !o.val.m ? " ixc-lt" : "") + '" title="' + (o.val && o.val.m ? "Bid/ask mid" : "Last trade (no two-sided quote)") + '">' + (o.val ? f(o.val.v, 2) : "—") + "</td>";
        case "Bid × Ask": return "<td" + a + ' class="ixc-ba">' + (o.bid > 0 || o.ask > 0 ? f(o.bid, 2) + " × " + f(o.ask, 2) : "—") + "</td>";
        case "Close": case "LTP": var pc = o.ltp && o.chg != null && o.ltp - o.chg > 0 ? o.chg / (o.ltp - o.chg) * 100 : null;
          return "<td" + a + ' class="ixc-ltp ' + (pc > 0 ? "up" : pc < 0 ? "dn" : "") + (pc != null && Math.abs(pc) >= 25 ? " ixc-big" : "") + '" title="Last ' + f(o.ltp, 2) + " · change " + sg(o.chg, 2) + (pc != null ? " (" + sg(pc, 1) + "%)" : "") + (o.t ? " · traded " + new Date(o.t * 1000).toLocaleString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) + " ET" : "") + '">' + f(o.ltp, 2) + "<small>" + (pc != null ? sg(pc, 0) + "%" : "") + "</small></td>";
      }
      return "<td></td>";
    };
    var body = "", spotDone = false, cmp = st.cmp || [];
    var spotRow = function () { return '<tr class="oc-spot"><td colspan="' + cols + '"><span>▶ ' + esc(I.name) + " " + f(I.level, 2) + (sc !== 1 ? " · DIA " + f(S0 / sc, 2) + " (× 100 = " + f(S0, 0) + ")" : "") + (futTxt ? " · " + esc(futTxt) : "") + (US ? " · delayed" : " · close") + "</span></td></tr>"; };
    L.forEach(function (r) {
      if (!spotDone && r.K > S0) { spotDone = true; body += spotRow(); }
      var tags = (cw && r.K === cw.K ? '<i class="oc-w c" title="Call wall: most call OI at/above spot">CW</i>' : "") + (pw && r.K === pw.K ? '<i class="oc-w p" title="Put wall: most put OI at/below spot">PW</i>' : "") + (mp === r.K ? '<i class="oc-w mp" title="Max pain: the strike where option holders lose the most at expiry">MP</i>' : "");
      body += '<tr class="' + (r.K === atm ? "oc-atm" : "") + (cmp.indexOf(r.K) >= 0 ? " ixc-sel" : "") + '"><td class="oc-m">' + sg((r.K / S0 - 1) * 100, 1) + "</td>" +
        (showC ? cCols.map(function (c) { return cell(r, "c", c); }).join("") : "") +
        '<td class="oc-k ixc-k" role="button" tabindex="0" data-ixc-cmp="' + r.K + '" title="Add to / remove from the strike comparison">' + f(r.K, 0) + tags + "</td>" +
        (showP ? pCols.map(function (c) { return cell(r, "p", c); }).join("") : "") + "</tr>";
    });
    if (!spotDone) body += spotRow();
    /* strike comparison */
    var CR = M.rows.filter(function (r) { return cmp.indexOf(r.K) >= 0; });
    var cmpH = CR.length ? '<div class="ixc-cmp"><h4>Strike comparison <small>click a strike to add or remove · up to 4</small></h4><table class="oc-t ixc-ct no-tx"><thead><tr><th>Strike</th><th>M %</th><th>CE LTP</th><th>CE IV</th><th>CE OI</th><th>CE OI Δ</th><th>CE vol</th><th>PE LTP</th><th>PE IV</th><th>PE OI</th><th>PE OI Δ</th><th>PE vol</th><th>PE/CE OI</th></tr></thead><tbody>' +
      CR.map(function (r) { var c = r.c || {}, p = r.p || {}; return "<tr><td><b>" + f(r.K, 0) + "</b></td><td>" + sg((r.K / S0 - 1) * 100, 2) + "</td><td>" + f(c.ltp, 2) + "</td><td>" + f(c.iv, 2) + "</td><td>" + k0(c.oi) + '</td><td class="' + (c.doi > 0 ? "up" : c.doi < 0 ? "dn" : "") + '">' + sg(c.doi, 0) + "</td><td>" + k0(c.vol) + "</td><td>" + f(p.ltp, 2) + "</td><td>" + f(p.iv, 2) + "</td><td>" + k0(p.oi) + '</td><td class="' + (p.doi > 0 ? "up" : p.doi < 0 ? "dn" : "") + '">' + sg(p.doi, 0) + "</td><td>" + k0(p.vol) + "</td><td>" + (c.oi ? f(p.oi / c.oi, 2) : "—") + "</td></tr>"; }).join("") +
      '</tbody></table><button type="button" class="u-no ixc-clr" data-ixc-clr>Clear comparison</button></div>' : "";
    /* IV analysis: term structure (ATM IV by expiry) and skew for this expiry */
    var term = M.E.map(function (x) { return { e: x.e, dte: x.dte, k: x.kind, iv: atmIv(M, x) }; }).filter(function (x) { return x.iv; });
    var tmx = Math.max.apply(null, term.map(function (x) { return x.iv; }).concat([1]));
    var sk = [[-5, "p"], [-2, "p"], [0, "c"], [2, "c"], [5, "c"]].map(function (q) { var a = ivAt(X, S0 * (1 + q[0] / 100), q[1]); return a ? [q[0], a[0], a[1]] : null; }).filter(Boolean);
    var ivA = '<div class="ixc-iv"><div><h4>IV term structure <small>ATM IV by expiry</small></h4>' + term.map(function (x) { return '<div class="ixc-tr' + (x.e === X.e ? " on" : "") + '"><span>' + esc(x.e.slice(5)) + " <small>" + x.dte + "d" + (x.k === "monthly" ? " · M" : "") + '</small></span><i><b style="width:' + (x.iv / tmx * 100).toFixed(0) + '%"></b></i><em>' + f(x.iv, 1) + "%</em></div>"; }).join("") + "</div>" +
      "<div><h4>Skew <small>" + esc(X.e) + " · puts below, calls above spot</small></h4>" + sk.map(function (q) { return '<div class="ixc-tr"><span>' + (q[0] ? sg(q[0], 0) + "%" : "ATM") + " <small>" + f(q[1], 0) + '</small></span><i><b style="width:' + (q[2] / Math.max.apply(null, sk.map(function (z) { return z[2]; })) * 100).toFixed(0) + '%"></b></i><em>' + f(q[2], 1) + "%</em></div>"; }).join("") +
      (sk.length > 2 ? '<p class="note">' + (sk[0][2] > sk[sk.length - 1][2] ? "Downside puts priced richer than upside calls (normal index skew): " : "Upside priced at or above downside: ") + sg(sk[0][2] - sk[sk.length - 1][2], 1) + " IV pts between −5% puts and +5% calls.</p>" : "") + "</div></div>";
    var legend = '<div class="oc-leg ixc-leg"><span class="ixc-lb">Long build-up</span><span class="ixc-sb">Short build-up</span><span class="ixc-sc">Short covering</span><span class="ixc-lu">Long unwinding</span><span class="ixc-vs">Volume spike</span><span class="oc-hi-oi">Wall</span>' +
      "<small>OI Δ shaded by the contract's price change and OI change" + (X.oi_base ? " (OI vs " + esc(X.oi_base) + ")" : " (OI change starts from the second session collected)") + " · LTP % = change vs the contract's previous close</small></div>";
    return head + ctl + kpis + legend +
      '<div class="tbl-scroll oc-wrap ixc-wrap"><table class="oc-t ixc-t no-tx zm-yes"><thead>' + th + "</thead><tbody>" + (L.length ? body : '<tr><td colspan="' + cols + '" class="na">No strikes in this range.</td></tr>') + "</tbody></table></div>" +
      cmpH + ivA +
      '<p class="note">' + L.length + " strikes shown. Source: " + esc(D.source || "") + ". " +
      (US ? "Pulled " + new Date(D.updated_at).toLocaleString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) + " ET. Value = bid/ask mid (italic = last trade when there is no two-sided quote); Prem $ = OI × value × " + M.mult + ". Open interest is the exchange's previous-session figure. Weekly tab = weekly (Friday) and daily expiries (marked d); Monthly = third-Friday expiries and quarter-end expiries (Q)." +
        (sc !== 1 ? " Dow: DIA ETF options, strikes and spot × 100 to read in Dow points; prices are DIA option prices." : "")
      : "End-of-day exchange bhavcopy for " + esc(D.day) + ": close prices, OI and OI change in contracts (lot " + M.mult + "), volume in contracts — no bid/ask in an end-of-day file. IV is computed from each traded option's close (Black-Scholes on the index close, r 6.5%); untraded strikes show no IV. Prem ₹ = OI × close × lot. Weekly / Monthly: the last expiry of each month is the monthly. Spot = the index close the exchange reports with the options.") + "</p></section>";
    } finally { D = D0; }
  }

  function html(m) { if (m === "india") { var E = root.INDIAEOD && INDIAEOD.data(); return E && !(E.chains && Object.keys(E.chains).length) ? india() : view("india"); } return view("us"); }
  doc.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("[data-ixc-ix],[data-ixc-ek],[data-ixc-e],[data-ixc-rng],[data-ixc-side],[data-ixc-oi],[data-ixc-cmp],[data-ixc-clr]"); if (!b || b.disabled) return;
    var m = b.closest("#panel-india") ? "india" : "us", st = S[m];
    if (b.hasAttribute("data-ixc-ix")) { st.ix = b.getAttribute("data-ixc-ix"); st.e = ""; st.cmp = []; }
    else if (b.hasAttribute("data-ixc-ek")) { st.ek = b.getAttribute("data-ixc-ek"); st.e = ""; }
    else if (b.hasAttribute("data-ixc-e")) st.e = b.getAttribute("data-ixc-e");
    else if (b.hasAttribute("data-ixc-rng")) st.rng = b.getAttribute("data-ixc-rng");
    else if (b.hasAttribute("data-ixc-side")) st.side = b.getAttribute("data-ixc-side");
    else if (b.hasAttribute("data-ixc-oi")) st.oi = b.getAttribute("data-ixc-oi") === "1";
    else if (b.hasAttribute("data-ixc-clr")) st.cmp = [];
    else { var K = +b.getAttribute("data-ixc-cmp"), i = st.cmp.indexOf(K); if (i >= 0) st.cmp.splice(i, 1); else { st.cmp.push(K); if (st.cmp.length > 4) st.cmp.shift(); } }
    save(); repaint(m);
  });
  /* refresh while the chain is on screen: the file changes every 15 min; an unchanged file costs nothing (ETag) */
  setInterval(function () { var P = doc.getElementById("panel-usx"); if (P && P.classList.contains("active") && P.querySelector(".ixc") && Date.now() - lastTry > 60000) load(); }, 5000);
  root.addEventListener("load", function () {});
  /* keep the ladder where the reader left it across redraws; a new index or expiry opens centred on the ATM strike */
  var POS = {};
  setInterval(function () {
    var W = doc.querySelector(".tab-panel.active .ixc-wrap"); if (!W) return;
    var st = W.closest("#panel-india") ? S.india : S.us, key = st.ix + "|" + (st.e || "") + "|" + st.rng + "|" + st.side;
    if (W._k !== key) { W._k = key; var a = W.querySelector("tr.oc-atm"), y = POS[key];
      W.scrollTop = y != null ? y : a ? Math.max(0, a.offsetTop - W.clientHeight / 2) : 0; }
    POS[key] = W.scrollTop;
  }, 150);
  root.IXCHAIN = { html: html, load: load };
})(window);

/* india-eod-ui.js — India › FII / DII, Highs & lows, Deals (owner, Dec 2 2026; daily personal-use download approved).
   Data: india_eod.json (`indiaeod` branch, scripts/india_eod.py once a day after the close): NSE FII/DII provisional cash
   figures, NSE participant-wise OI and volume (Client, DII, FII, Pro), bulk and block deals, 52-week highs/lows from NSE's
   file and the cash-market bhavcopy. Also feeds the India options chain (ixchain-ui.js). Everything is end of day and says so. */
(function (root) {
  "use strict";
  var doc = root.document, REPO = (root.LIVE_CONFIG && root.LIVE_CONFIG.liveRepo) || "anirudhpdoshi/AGRITrade";
  var API = "https://api.github.com/repos/" + REPO + "/contents/india_eod.json?ref=indiaeod", RAW = "https://raw.githubusercontent.com/" + REPO + "/indiaeod/india_eod.json";
  var D = null, etag = "", lastTry = 0, err = "", V = { hl: "new_high", dl: "bulk", ix: "NIFTY 50", bu: "all", so: "doi" };
  try { var sv = JSON.parse(localStorage.getItem("desk.ieod") || "null"); if (sv) for (var k0 in V) if (sv[k0]) V[k0] = sv[k0]; } catch (e) {}
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function nf(v, d) { return v == null || !isFinite(v) ? "—" : (+v).toLocaleString("en-IN", { minimumFractionDigits: d, maximumFractionDigits: d }); }
  function sg(v, d) { return v == null || !isFinite(v) ? "—" : (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v).toLocaleString("en-IN", { minimumFractionDigits: d, maximumFractionDigits: d }); }
  function cls(v) { return v > 0 ? "up" : v < 0 ? "dn" : ""; }
  function fdate(d) { return d ? new Date(d + "T12:00:00Z").toLocaleDateString("en-US", { timeZone: "UTC", weekday: "short", month: "short", day: "numeric", year: "numeric" }) : "—"; }
  function repaint() { try { var P = root.MKTPAGE && MKTPAGE.india; if (P && P.repaint) P.repaint(); } catch (e) {} }
  function load() {
    lastTry = Date.now();
    var h = { Accept: "application/vnd.github.raw+json" }; if (etag) h["If-None-Match"] = etag;
    fetch(API, { headers: h, cache: "no-store" }).then(function (r) { if (r.status === 304) return null; if (!r.ok) throw r.status; etag = r.headers.get("ETag") || ""; return r.json(); })
      .then(function (j) { if (j) { D = j; err = ""; repaint(); } })
      .catch(function () { fetch(RAW + "?t=" + Date.now(), { cache: "no-store" }).then(function (r) { if (!r.ok) throw r.status; return r.json(); })
        .then(function (j) { D = j; err = ""; repaint(); }).catch(function (e) { err = "India end-of-day data unavailable right now (" + e + ")"; repaint(); }); });
  }
  function need() { if (!D && Date.now() - lastTry > 15000) load(); else if (D && Date.now() - lastTry > 10 * 6e4) load(); }
  function sec(id, title, body, note) { return '<section class="dk-q dk-sec in-sec ieod-' + id + '"><header><h3>' + title + "</h3>" + badge() + "</header>" + body + (note ? '<p class="in-note" style="padding:6px 14px 12px">' + note + "</p>" : "") + "</section>"; }
  function badge() { return D ? '<span class="ixc-st old"><i></i>END OF DAY · ' + esc(fdate(D.day)) + "</span>" : '<span class="ixc-st dl"><i></i>LOADING</span>'; }
  function wait() { return '<p class="in-note" style="padding:12px 14px">' + (err ? esc(err) : "Loading the NSE / BSE end-of-day files…") + "</p>"; }
  function seg(attr, list, on) { return '<span class="dk-tg" role="group">' + list.map(function (x) { return '<button type="button" class="u-no" data-' + attr + '="' + x[0] + '" aria-pressed="' + (x[0] === on) + '">' + x[1] + "</button>"; }).join("") + "</span>"; }

  /* ---------- FII / DII: cash (provisional) and participant-wise derivatives positions ---------- */
  function avg(a, k) { return a.map(function (_, i) { if (i < k - 1) return null; var s = 0; for (var j = i - k + 1; j <= i; j++) s += a[j]; return s / k; }); }
  /* Net buy / (sell) by segment with a labelled trend (owner, Dec 8 2026: "review our data matches and show trend with labels
     for each of the segments"). Same six lines as NSE's daily FII / DII summary: FII cash, DII cash (NSE provisional) and
     FII index futures, index options, stock futures, stock options (NSE FII derivatives statistics: buy − sell value).
     Each panel: the latest net, last 20 sessions as bars with every value labelled, 5- and n-session sums and the streak. */
  function segTrends() {
    var C = D.cash_hist || {}, F = D.fo_hist || {};
    var SEG = [["FII CM", "Cash market", function (d) { return C[d] && C[d].FII ? C[d].FII.net : null; }, C],
      ["DII CM", "Cash market", function (d) { return C[d] && C[d].DII ? C[d].DII.net : null; }, C],
      ["FII Idx Fut", "Index futures", function (d) { return F[d] && F[d].idx_fut ? F[d].idx_fut.net : null; }, F],
      ["FII Idx Opt", "Index options", function (d) { return F[d] && F[d].idx_opt ? F[d].idx_opt.net : null; }, F],
      ["FII Stk Fut", "Stock futures", function (d) { return F[d] && F[d].stk_fut ? F[d].stk_fut.net : null; }, F],
      ["FII Stk Opt", "Stock options", function (d) { return F[d] && F[d].stk_opt ? F[d].stk_opt.net : null; }, F]];
    var all = Object.keys(C).concat(Object.keys(F)).filter(function (d, i, a) { return a.indexOf(d) === i; }).sort(), last = all[all.length - 1];
    if (!last) return "";
    var k0 = function (v) { return v == null ? "—" : (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v).toLocaleString("en-IN", { maximumFractionDigits: 2, minimumFractionDigits: 2 }); };
    var kS = function (v) { var a = Math.abs(v); return (v > 0 ? "+" : v < 0 ? "−" : "") + (a >= 1000 ? (a / 1000).toFixed(a >= 10000 ? 0 : 1) + "k" : a.toFixed(0)); };
    var mx = Math.max.apply(null, SEG.map(function (g) { var v = g[2](last); return v == null ? 0 : Math.abs(v); }).concat([1]));
    var sum = '<table class="sg-sum zm-no"><tbody>' + SEG.map(function (g) { var v = g[2](last), w = v == null ? 0 : Math.max(2, Math.abs(v) / mx * 46);
      return "<tr><th>" + g[0] + '</th><td class="sg-b"><span class="sg-z"></span>' + (v == null ? "" : '<i class="' + (v >= 0 ? "p" : "n") + '" style="width:' + w.toFixed(1) + "%;" + (v >= 0 ? "left:50%" : "right:50%") + '"></i>') + '</td><td class="r ' + cls(v) + '">' + (v == null ? '<span class="sg-na">not published yet</span>' : k0(v)) + "</td></tr>"; }).join("") + "</tbody></table>";
    var panels = SEG.map(function (g) {
      var ds = Object.keys(g[3]).sort().filter(function (d) { return g[2](d) != null; }).slice(-20), v = ds.map(g[2]);
      if (!ds.length) return '<div class="sg-p"><div class="sg-h"><b>' + g[0] + "</b><small>" + g[1] + '</small></div><p class="sg-na">Builds from the next NSE file.</p></div>';
      var hiV = Math.max.apply(null, v), loV = Math.min.apply(null, v);
      var n = v.length, W = 300, H = 136, top = 18, bot = 30, m = Math.max.apply(null, v.map(Math.abs).concat([1])), z = top + (H - top - bot) / 2, sc = (H - top - bot) / 2 / m, bw = Math.min(22, (W - 8) / n * 0.68);
      var bars = v.map(function (x, i) { var cx = 4 + (W - 8) * (i + 0.5) / n, h = Math.max(1, Math.abs(x) * sc), y = x >= 0 ? z - h : z;
        var ly = x >= 0 ? y - 3 : y + h + 9, fs = n > 14 ? 8.5 : 9.5, step = n > 14 ? 3 : n > 8 ? 2 : 1;   /* labels: every bar when few, else every 2nd / 3rd plus the latest, the high and the low */
        var show = i === n - 1 || x === hiV || x === loV || (n - 1 - i) % step === 0;
        return '<rect x="' + (cx - bw / 2).toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + h.toFixed(1) + '" class="' + (x >= 0 ? "p" : "n") + '"><title>' + fdate(ds[i]) + ": ₹" + k0(x) + ' cr</title></rect><text x="' + cx.toFixed(1) + '" y="' + ly.toFixed(1) + '" class="sg-l ' + (x >= 0 ? "p" : "n") + '" font-size="' + fs + '" text-anchor="middle"' + (show ? "" : ' style="display:none"') + ">" + kS(x) + "</text>"; }).join("");
      var dl = '<text x="4" y="' + (H - 4) + '" class="sg-ax">' + fdate(ds[0]) + '</text><text x="' + (W - 4) + '" y="' + (H - 4) + '" class="sg-ax" text-anchor="end">' + fdate(ds[n - 1]) + "</text>";
      var s5 = v.slice(-5).reduce(function (a, b) { return a + b; }, 0), s20 = v.reduce(function (a, b) { return a + b; }, 0), st = 1;
      for (var i = n - 2; i >= 0 && Math.sign(v[i]) === Math.sign(v[n - 1]); i--) st++;
      var lv = v[n - 1], isLast = ds[n - 1] === last;
      return '<div class="sg-p"><div class="sg-h"><b>' + g[0] + "</b><small>" + g[1] + '</small><span class="sg-v ' + cls(lv) + '">₹' + k0(lv) + ' cr</span></div>' +
        '<svg class="sg-svg rl-off" viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="' + g[0] + ' daily net, ₹ crore"><line x1="0" x2="' + W + '" y1="' + z.toFixed(1) + '" y2="' + z.toFixed(1) + '" class="sg-0"/>' + bars + dl + "</svg>" +
        '<div class="sg-f"><span>' + (lv >= 0 ? "Buying" : "Selling") + " " + st + " session" + (st > 1 ? "s" : "") + ' in a row</span><span>5-day <b class="' + cls(s5) + '">' + kS(s5) + "</b></span><span>" + n + '-day <b class="' + cls(s20) + '">' + kS(s20) + "</b></span>" + (isLast ? "" : '<span class="sg-na">latest: ' + fdate(ds[n - 1]) + "</span>") + "</div></div>"; }).join("");
    return sec("sg", "FII / DII net buy / (sell) by segment <small>₹ crore · " + esc(fdate(last)) + "</small>", '<div class="sg-wrap">' + sum + '<div class="sg-grid">' + panels + "</div></div>",
      "Cash market: NSE provisional FII / DII figures. Derivatives: NSE FII derivatives statistics, net = buy value − sell value for the day. History builds from the NSE daily files (a one-time catch-up of up to 60 sessions runs over the next few updates). Bars show up to the last 20 sessions, each labelled in ₹ crore (k = thousand).");
  }
  function fiidii() {
    need(); if (!D) return sec("fd", "FII / DII", wait());
    var H = D.cash_hist || {}, days = Object.keys(H).sort(), L = days.length ? H[days[days.length - 1]] : null;
    var tile = function (k, lab) { var x = L && L[k]; if (!x) return ""; var d = x.net > 0 ? "t-up" : x.net < 0 ? "t-dn" : "t-fl";
      return '<div class="dk-gc ' + d + '"><div class="dk-h"><b class="dk-t">' + lab + '</b></div><b class="dk-v ' + cls(x.net) + '">₹' + sg(x.net, 0) + ' cr</b><span class="dk-d">net</span><small class="dk-ts">Buy ₹' + nf(x.buy, 0) + " cr · Sell ₹" + nf(x.sell, 0) + " cr</small></div>"; };
    var both = L && L.FII && L.DII ? '<div class="dk-gc t-fl"><div class="dk-h"><b class="dk-t">FII + DII</b></div><b class="dk-v ' + cls(L.FII.net + L.DII.net) + '">₹' + sg(L.FII.net + L.DII.net, 0) + ' cr</b><span class="dk-d">combined net</span></div>' : "";
    var cash = '<div class="in-flh"><span class="in-sub">NSE provisional cash-market figures for <b>' + esc(fdate(days[days.length - 1])) + "</b> (NSE, BSE and MSEI combined, as NSE publishes them)</span></div>" +
      '<div class="dk-tiles">' + tile("FII", "FII / FPI") + tile("DII", "DII") + both + "</div>";
    /* history bars with a 5-day average once enough days are collected */
    var hd = days.slice(-60), ch = "";
    if (hd.length >= 2 && root.IXCHART) ch = IXCHART(hd, H);
    else if (hd.length >= 2) {
      var rows = hd.slice().reverse().map(function (d) { var x = H[d]; return "<tr><td>" + fdate(d) + '</td><td class="r ' + cls(x.FII && x.FII.net) + '">' + sg(x.FII && x.FII.net, 0) + '</td><td class="r ' + cls(x.DII && x.DII.net) + '">' + sg(x.DII && x.DII.net, 0) + "</td></tr>"; }).join("");
      ch = '<table class="in-lv no-nf no-tx"><thead><tr><th>Date</th><th class="r">FII net ₹ cr</th><th class="r">DII net ₹ cr</th></tr></thead><tbody>' + rows + "</tbody></table>";
    }
    var A = segTrends() + sec("fd", "FII / DII cash flows <small>₹ crore</small>", cash + (ch || ""), "History builds one day at a time from " + fdate(days[0]) + " (NSE publishes only the latest day). FPI history from the depository (NSDL) is on the FPI flows tab.");
    /* participant-wise OI */
    var P = D.part_oi || {}, PH = D.part_hist || {}, pd = Object.keys(PH).sort(), prevD = pd.filter(function (d) { return d < D.day; }).pop(), PP = prevD ? PH[prevD] : null;
    var who = ["FII", "DII", "Pro", "Client"], g = function (o, k) { return o ? o[k] || 0 : null; };
    var cols = [["Index futures", "Future Index Long", "Future Index Short"], ["Index calls", "Option Index Call Long", "Option Index Call Short"], ["Index puts", "Option Index Put Long", "Option Index Put Short"], ["Stock futures", "Future Stock Long", "Future Stock Short"]];
    var hdr = "<tr><th>Participant</th>" + cols.map(function (c) { return '<th class="r">' + c[0] + ' long</th><th class="r">short</th><th class="r">net</th><th class="r">net Δ</th>'; }).join("") + "</tr>";
    var body = who.filter(function (w) { return P[w]; }).map(function (w) { return "<tr><td><b>" + w + "</b></td>" + cols.map(function (c) {
      var L1 = g(P[w], c[1]), S1 = g(P[w], c[2]), n = L1 - S1, p = PP && PP[w] ? g(PP[w], c[1]) - g(PP[w], c[2]) : null;
      return '<td class="r">' + nf(L1, 0) + '</td><td class="r">' + nf(S1, 0) + '</td><td class="r ' + cls(n) + '"><b>' + sg(n, 0) + '</b></td><td class="r ' + cls(p == null ? null : n - p) + '">' + (p == null ? "—" : sg(n - p, 0)) + "</td>"; }).join("") + "</tr>"; }).join("");
    var ratio = P.FII ? (function () { var l = g(P.FII, "Future Index Long"), s = g(P.FII, "Future Index Short"); return l + s ? l / (l + s) * 100 : null; })() : null;
    var B = sec("po", "Participant-wise open interest <small>NSE equity derivatives · contracts</small>",
      (ratio != null ? '<div class="in-fls"><span>FII index futures long share: <b class="' + (ratio >= 50 ? "up" : "dn") + '">' + nf(ratio, 1) + "%</b> of their index-futures positions</span>" + (prevD ? "<span>Change vs " + esc(fdate(prevD)) + "</span>" : "") + "</div>" : "") +
      '<div class="tbl-scroll"><table class="in-lv no-nf no-tx ieod-pt"><thead>' + hdr + "</thead><tbody>" + body + "</tbody></table></div>",
      "NSE participant-wise open interest for " + esc(fdate(D.day)) + ". Net = long − short; net Δ = change in net against the previous session's file. Totals are equal long and short by construction.");
    return A + B;
  }
  /* daily FII / DII net bars with a 5-day average (shared with the FPI chart style) */
  root.IXCHART = function (days, H) {
    var W = 960, Hh = 200, pl = 58, pr = 12, pt = 10, pb = 24, n = days.length, f = days.map(function (d) { return H[d].FII ? H[d].FII.net : 0; }), di = days.map(function (d) { return H[d].DII ? H[d].DII.net : 0; });
    var all = f.concat(di), mx = Math.max.apply(null, all.concat([0])), mn = Math.min.apply(null, all.concat([0])); if (mx === mn) mx = mn + 1; var pad = (mx - mn) * 0.08; mx += pad; mn -= pad;
    var bw = (W - pl - pr) / n, y = function (v) { return pt + (mx - v) / (mx - mn) * (Hh - pt - pb); }, x = function (i) { return pl + bw * (i + 0.5); };
    var bars = days.map(function (d, i) { var a = function (v, off, c) { var t = y(Math.max(v, 0)), b = y(Math.min(v, 0)); return '<rect class="' + c + '" x="' + (x(i) + off * bw * 0.36 - bw * 0.18).toFixed(1) + '" y="' + t.toFixed(1) + '" width="' + (bw * 0.34).toFixed(1) + '" height="' + Math.max(0.8, b - t).toFixed(1) + '"><title>' + d + "</title></rect>"; };
      return a(f[i], -0.5, "fii") + a(di[i], 0.5, "dii"); }).join("");
    var line = function (a, c) { var p = avg(a, Math.min(5, a.length)).map(function (v, i) { return v == null ? null : x(i).toFixed(1) + "," + y(v).toFixed(1); }).filter(Boolean); return p.length > 1 ? '<polyline class="' + c + '" points="' + p.join(" ") + '"/>' : ""; };
    return '<div class="in-fc rl-off"><div class="in-fck"><span><i class="bar" style="background:#6aa9ff"></i>FII net</span><span><i class="bar" style="background:#f2b84b"></i>DII net</span><span><i class="fl1"></i>5-day averages</span></div>' +
      '<svg viewBox="0 0 ' + W + " " + Hh + '" preserveAspectRatio="none"><line x1="' + pl + '" x2="' + (W - pr) + '" y1="' + y(0).toFixed(1) + '" y2="' + y(0).toFixed(1) + '" class="z"/>' + bars + line(f, "fl2") + line(di, "fl1") + "</svg></div>";
  };

  /* ---------- 52-week highs and lows ---------- */
  function hilo() {
    need(); if (!D) return sec("hl", "52-week highs &amp; lows", wait());
    var X = D.highs_lows; if (!X) return sec("hl", "52-week highs &amp; lows", '<p class="in-note" style="padding:12px 14px">Not in the latest file set.</p>');
    var C = X.counts || {}, T = [["new_high", "New 52W highs"], ["new_low", "New 52W lows"], ["near_high", "Within 2% of high"], ["near_low", "Within 2% of low"]];
    var sum = '<div class="dk-tiles">' + T.map(function (t) { var dn = /low/.test(t[0]); return '<div class="dk-gc in-bs ' + (V.hl === t[0] ? "on " : "") + (dn ? "t-dn" : "t-up") + '" role="button" tabindex="0" data-ieodhl="' + t[0] + '"><div class="dk-h"><b class="dk-t">' + t[1] + '</b></div><b class="dk-v">' + nf(C[t[0]] || 0, 0) + "</b><span class=\"dk-d\">stocks</span></div>"; }).join("") + "</div>";
    var L = X[V.hl] || [], gap = /near/.test(V.hl);
    var rows = L.map(function (r) { return "<tr><td><b>" + esc(r.name || r.sym) + '</b><small class="ieod-sym">' + esc(r.sym) + '</small></td><td class="r">' + nf(r.close, 2) + '</td><td class="r ' + cls(r.chg_pct) + '">' + sg(r.chg_pct, 2) + '%</td><td class="r">' + nf(r.hi, 2) + "</td><td>" + esc(r.hi_d || "") + '</td><td class="r">' + nf(r.lo, 2) + "</td><td>" + esc(r.lo_d || "") + "</td>" + (gap ? '<td class="r">' + sg(r.gap_pct, 2) + "%</td>" : "") + '<td class="r">' + nf(r.val_cr, 1) + "</td></tr>"; }).join("");
    return sec("hl", "52-week highs &amp; lows <small>NSE stocks · " + esc(fdate(D.day)) + "</small>", sum +
      '<div class="in-bctl">' + seg("ieodhl", T, V.hl) + '</div><div class="tbl-scroll"><table class="in-lv no-nf no-tx"><thead><tr><th>Company</th><th class="r">Close ₹</th><th class="r">Day</th><th class="r">52W high</th><th>on</th><th class="r">52W low</th><th>on</th>' + (gap ? '<th class="r">vs level</th>' : "") + '<th class="r">Traded ₹ cr</th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="9">None today.</td></tr>') + "</tbody></table></div>",
      "NSE's 52-week high/low file (adjusted for corporate actions) with the day's cash-market bhavcopy: a stock counts as a new high or low when the day's own high or low reached its 52-week level. EQ and BE series, at least ₹1 crore traded; sorted by value traded.");
  }

  /* ---------- bulk and block deals ---------- */
  function deals() {
    need(); if (!D) return sec("dl", "Bulk &amp; block deals", wait());
    var L = D[V.dl] || [], tot = L.reduce(function (a, r) { return a + (r.val_cr || 0); }, 0);
    var rows = L.slice().sort(function (a, b) { return (b.val_cr || 0) - (a.val_cr || 0); }).map(function (r) { return "<tr><td>" + esc(r.d || "") + "</td><td><b>" + esc(r.name || r.sym) + '</b><small class="ieod-sym">' + esc(r.sym) + "</small></td><td>" + esc(r.client) + '</td><td class="' + (r.side === "BUY" ? "up" : "dn") + '">' + esc(r.side) + '</td><td class="r">' + nf(r.qty, 0) + '</td><td class="r">' + nf(r.px, 2) + '</td><td class="r">' + nf(r.val_cr, 2) + "</td></tr>"; }).join("");
    return sec("dl", "Bulk &amp; block deals <small>NSE · latest file</small>", '<div class="in-bctl">' + seg("ieoddl", [["bulk", "Bulk deals (" + (D.bulk || []).length + ")"], ["block", "Block deals (" + (D.block || []).length + ")"]], V.dl) +
      '<span class="in-sub" style="margin-left:10px">₹' + nf(tot, 0) + " cr in total</span></div>" +
      '<div class="tbl-scroll"><table class="in-lv no-nf no-tx"><thead><tr><th>Date</th><th>Company</th><th>Client</th><th>Side</th><th class="r">Quantity</th><th class="r">Price ₹</th><th class="r">Value ₹ cr</th></tr></thead><tbody>' + (rows || '<tr><td colspan="7">No deals in the file.</td></tr>') + "</tbody></table></div>",
      "NSE bulk.csv / block.csv as published; value = quantity × price. A bulk deal is a trade of more than 0.5% of a company's shares; block deals go through the separate block window.");
  }
  /* ---------- stock OI: futures build-up and options positioning, by index membership (owner, Dec 2 2026) ---------- */
  var BU = { LB: ["Long build-up", "up", "Bullish: price up, OI up — fresh longs"], SB: ["Short build-up", "dn", "Bearish: price down, OI up — fresh shorts"],
    SC: ["Short covering", "up", "Bullish but weak: price up, OI down — shorts exiting"], LU: ["Long unwinding", "dn", "Bearish but weak: price down, OI down — longs exiting"] };
  function stockoi() {
    need(); if (!D) return sec("so", "Stock OI", wait());
    var A = D.stock_oi; if (!A || !A.length) return sec("so", "Stock OI", '<p class="in-note" style="padding:12px 14px">Stock F&amp;O open interest arrives with the next end-of-day run.</p>');
    var IXS = [["NIFTY 50", "NIFTY 50"], ["BANK NIFTY", "BANK NIFTY"], ["NIFTY Alpha 50", "NIFTY Alpha 50"], ["all", "All F&amp;O stocks"]];
    var mem = D.index_members || {}, alphaMissing = !mem["NIFTY Alpha 50"];
    var L = A.filter(function (x) { return V.ix === "all" || (x.idx || []).indexOf(V.ix) >= 0; });
    var cnt = { LB: 0, SB: 0, SC: 0, LU: 0 }; L.forEach(function (x) { if (x.build) cnt[x.build]++; });
    var R = L.filter(function (x) { return V.bu === "all" || x.build === V.bu; }).slice();
    var key = { doi: function (x) { return -Math.abs(x.doi_pct || 0); }, chg: function (x) { return -Math.abs(x.chg_pct || 0); }, oi: function (x) { return -(x.oi || 0); }, pcr: function (x) { return -(x.pcr || 0); } }[V.so] || function () { return 0; };
    R.sort(function (a, b) { return key(a) - key(b); });
    var tiles = '<div class="dk-tiles">' + ["LB", "SB", "SC", "LU"].map(function (b) { var B = BU[b]; return '<div class="dk-gc in-bs ' + (V.bu === b ? "on " : "") + (B[1] === "up" ? "t-up" : "t-dn") + '" role="button" tabindex="0" data-ieodbu="' + (V.bu === b ? "all" : b) + '" title="' + B[2] + '"><div class="dk-h"><b class="dk-t">' + B[0] + '</b></div><b class="dk-v">' + cnt[b] + '</b><span class="dk-d">stocks</span></div>'; }).join("") + "</div>";
    var ctl = '<div class="in-bctl">' + seg("ieodix", IXS.map(function (x) { return [x[0], x[1] + (x[0] !== "all" ? " (" + (mem[x[0]] != null ? A.filter(function (y) { return (y.idx || []).indexOf(x[0]) >= 0; }).length : 0) + ")" : "")]; }), V.ix) +
      " " + seg("ieodso", [["doi", "Sort: OI Δ %"], ["chg", "Price Δ %"], ["oi", "OI"], ["pcr", "PCR"]], V.so) + (V.bu !== "all" ? ' <button type="button" class="u-no ixc-clr" data-ieodbu="all">Show all build-ups</button>' : "") + "</div>";
    var rows = R.map(function (x) { var B = x.build ? BU[x.build] : null, O = x.outcome;
      return "<tr><td><b>" + esc(x.name || x.sym) + '</b><small class="ieod-sym">' + esc(x.sym) + (x.idx && x.idx.length ? " · " + esc(x.idx.join(", ")) : "") + '</small></td><td class="r">' + nf(x.close, 2) + '</td><td class="r ' + cls(x.chg_pct) + '">' + sg(x.chg_pct, 2) + '%</td><td class="r">' + nf(x.oi, 0) + '</td><td class="r ' + cls(x.doi) + '">' + sg(x.doi, 0) + '</td><td class="r ' + cls(x.doi_pct) + '">' + (x.doi_pct == null ? "—" : sg(x.doi_pct, 1) + "%") + "</td>" +
        "<td>" + (B ? '<span class="ixc-' + x.build.toLowerCase() + ' ieod-bu" title="' + esc(B[2]) + '">' + B[0] + "</span>" : "—") + '</td><td class="r">' + (x.pcr == null ? "—" : nf(x.pcr, 2)) + '</td><td class="r">' + (x.call_wall ? nf(x.call_wall, 0) : "—") + '</td><td class="r">' + (x.put_wall ? nf(x.put_wall, 0) : "—") + "</td>" +
        "<td>" + (O ? '<span class="ixc-' + O.build.toLowerCase() + ' ieod-bu">' + O.build + "</span> " + esc(fdate(O.day).replace(/, \d{4}$/, "")) + ' → <b class="' + cls(O.move_pct) + '">' + sg(O.move_pct, 2) + "%</b>" : "—") + "</td></tr>"; }).join("");
    return sec("so", "Stock OI <small>futures build-up · options positioning · " + esc(fdate(D.day)) + "</small>", tiles + ctl +
      (alphaMissing && V.ix === "NIFTY Alpha 50" ? '<p class="in-note" style="padding:8px 14px">NIFTY Alpha 50 needs its constituent list: NSE publishes no archive file for it and niftyindices.com may not be read automatically. Send the list (or the CSV from niftyindices.com) and it is added.</p>' : "") +
      '<div class="tbl-scroll"><table class="in-lv no-nf no-tx ieod-so"><thead><tr><th>Company</th><th class="r">Fut close ₹</th><th class="r">Price Δ</th><th class="r">Fut OI</th><th class="r">OI Δ</th><th class="r">OI Δ %</th><th>Build-up</th><th class="r">Opt PCR</th><th class="r">Call wall</th><th class="r">Put wall</th><th>Previous signal → outcome</th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="11">No stocks in this filter.</td></tr>') + "</tbody></table></div>",
      "NSE F&amp;O bhavcopy: stock futures OI and OI change across all expiries (contracts), price = near-month future close vs its previous close. Build-up: price ↑ & OI ↑ long build-up · price ↓ & OI ↑ short build-up · price ↑ & OI ↓ short covering · price ↓ & OI ↓ long unwinding. " +
      "Options: PCR = put OI ÷ call OI (all expiries); call wall / put wall = most call OI above / most put OI below the stock in the nearest expiry. Outcome = the previous session's signal and the future's move since (from the second day collected). Index lists: NSE archive constituent files.");
  }
  doc.addEventListener("click", function (e) {
    var c = e.target.closest && e.target.closest("[data-ieodix],[data-ieodbu],[data-ieodso]");
    if (c) { if (c.hasAttribute("data-ieodix")) V.ix = c.getAttribute("data-ieodix"); else if (c.hasAttribute("data-ieodbu")) V.bu = c.getAttribute("data-ieodbu"); else V.so = c.getAttribute("data-ieodso");
      try { localStorage.setItem("desk.ieod", JSON.stringify(V)); } catch (x) {} repaint(); return; }
    var b = e.target.closest && e.target.closest("[data-ieodhl],[data-ieoddl]"); if (!b) return;
    if (b.hasAttribute("data-ieodhl")) V.hl = b.getAttribute("data-ieodhl"); else V.dl = b.getAttribute("data-ieoddl");
    try { localStorage.setItem("desk.ieod", JSON.stringify(V)); } catch (x) {} repaint();
  });
  (function () { var c = doc.createElement("style"); c.textContent = ".sg-wrap{padding:6px 14px 4px}.sg-sum{width:100%;max-width:640px;border-collapse:collapse;font-size:13px;margin:4px 0 12px}.sg-sum th{text-align:left;font-weight:600;color:var(--ink);padding:5px 6px;white-space:nowrap;width:120px}.sg-sum td{padding:5px 6px}.sg-sum td.r{text-align:right;font-weight:700;font-variant-numeric:tabular-nums;white-space:nowrap;width:130px}" +
    ".sg-b{position:relative;height:18px}.sg-b .sg-z{position:absolute;left:50%;top:2px;bottom:2px;width:1px;background:var(--line2)}.sg-b i{position:absolute;top:4px;height:10px;border-radius:2px}.sg-b i.p{background:#2ee59d}.sg-b i.n{background:#ff4d6d}" +
    ".sg-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:12px}.sg-p{border:1px solid var(--line);border-radius:10px;padding:8px 10px}.sg-h{display:flex;align-items:baseline;gap:8px}.sg-h b{font-size:13.5px;color:var(--ink)}.sg-h small{color:var(--faint);font-size:11.5px}.sg-v{margin-left:auto;font-weight:700;font-variant-numeric:tabular-nums}" +
    ".sg-svg{width:100%;height:auto;display:block;margin:4px 0}.sg-svg rect.p{fill:rgba(46,229,157,.75)}.sg-svg rect.n{fill:rgba(255,77,109,.75)}.sg-l.p{fill:#7ff0c0}.sg-l.n{fill:#ff9aac}.sg-0{stroke:var(--line2)}.sg-ax{fill:var(--faint);font-size:9.5px}" +
    ".sg-f{display:flex;flex-wrap:wrap;gap:4px 12px;font-size:11.5px;color:var(--muted)}.sg-na{color:var(--faint);font-size:11.5px}.sg-sum .up,.sg-p .up{color:var(--green)}.sg-sum .dn,.sg-p .dn{color:var(--red)}"; doc.head.appendChild(c); })();
  root.INDIAEOD = { html: function (t) { return t === "fiidii" ? fiidii() : t === "hilo" ? hilo() : t === "stockoi" ? stockoi() : deals(); }, data: function () { need(); return D; }, err: function () { return err; } };
})(window);

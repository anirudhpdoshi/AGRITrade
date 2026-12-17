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
  /* strike tooltip on the open-interest chart */
  function oiTip(h) {
    var w = h.closest(".oi-cw"), t = w && w.querySelector(".oi-tip"); if (!t) return;
    [].forEach.call(w.querySelectorAll(".oi-h.on"), function (x) { x.classList.remove("on"); }); h.classList.add("on");
    var d = h.getAttribute("data-oi").split("|").map(function (x) { return x === "" ? null : +x; }), K = d[0], S = ((D.chains || {})[OV.ix] || {}).spot;
    var leg = function (nm, doi, oi, chg, put) { var b = bu(doi, chg, put);
      return "<tr><th>" + nm + '</th><td class="r ' + cls(doi) + '">' + sg(doi, 0) + '</td><td class="r">' + nf(oi, 0) + '</td><td class="r ' + cls(chg) + '">' + sg(chg, 2) + '</td><td class="' + b[1] + '">' + (b[0] || "—") + "</td></tr>"; };
    t.innerHTML = '<div class="oi-th"><b>' + nf(K, 0) + "</b>" + (S ? "<small>" + (K > S ? "above" : K < S ? "below" : "at") + " spot by " + nf(Math.abs(K - S), 1) + " (" + nf(Math.abs(K / S - 1) * 100, 2) + "%)</small>" : "") + "</div>" +
      '<table><thead><tr><th></th><th class="r">ΔOI</th><th class="r">OI now</th><th class="r">Premium Δ</th><th>Build-up</th></tr></thead><tbody>' + leg("Calls", d[1], d[2], d[3], false) + leg("Puts", d[4], d[5], d[6], true) + "</tbody></table>" +
      (d[2] ? '<p>Strike put / call OI <b>' + nf((d[5] || 0) / d[2], 2) + "</b></p>" : "");
    t.hidden = false;
    /* beside the strike, never over it: right of the column when there is room, else left */
    var wr = w.getBoundingClientRect(), hr = h.getBoundingClientRect(), tw = t.offsetWidth, rx = hr.right - wr.left + 10, lx = hr.left - wr.left - tw - 10;
    t.style.left = (rx + tw <= wr.width - 4 ? rx : Math.max(4, lx)) + "px"; t.style.top = Math.max(0, hr.top - wr.top + 4) + "px";
  }
  doc.addEventListener("mouseover", function (e) { var h = e.target.closest && e.target.closest(".oi-h"); if (h) oiTip(h); });
  doc.addEventListener("mouseout", function (e) { var w = e.target.closest && e.target.closest(".oi-cw"); if (w && !w.contains(e.relatedTarget)) { var t = w.querySelector(".oi-tip"); if (t) t.hidden = true; [].forEach.call(w.querySelectorAll(".oi-h.on"), function (x) { x.classList.remove("on"); }); } });
  doc.addEventListener("click", function (e) {
    var hh = e.target.closest && e.target.closest(".oi-h"); if (hh) { oiTip(hh); return; }
    var o = e.target.closest && e.target.closest("[data-ieodoix],[data-ieodoex]");
    if (o) { if (o.hasAttribute("data-ieodoix")) { OV.ix = o.getAttribute("data-ieodoix"); OV.ex = null; } else OV.ex = o.getAttribute("data-ieodoex");
      try { localStorage.setItem("desk.ieod.oi", JSON.stringify({ ix: OV.ix })); } catch (x) {} repaint(); return; }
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
    ".pt-t{width:100%;border-collapse:collapse;font-size:12.5px}.pt-t th,.pt-t td{padding:4px 8px;border-bottom:1px solid var(--line);white-space:nowrap}.pt-t thead th{color:var(--faint);font-weight:700;text-align:left}.pt-t .r{text-align:right;font-variant-numeric:tabular-nums}.pt-t tr.pt-g td,.pt-t tr.pt-g th{border-top:2px solid var(--line2)}.pt-w{font-size:14px;color:var(--ink);text-align:center;vertical-align:middle}.pt-i{font-weight:700}.pt-t .up{color:var(--green)}.pt-t .dn{color:var(--red)}" +
    ".oi-ctl{display:flex;flex-wrap:wrap;gap:8px;padding:8px 14px 0}.oi-read{padding:6px 14px;font-size:13px;color:var(--ink);line-height:1.5}.oi-k{display:flex;gap:14px;padding:0 14px;font-size:11.5px;color:var(--muted)}.oi-k i{display:inline-block;width:10px;height:10px;border-radius:2px;margin-right:4px;vertical-align:-1px}" +
    ".oi-svg{width:100%;height:auto;display:block;padding:0 8px}.oi-c,.oi-k i.oi-c{fill:#ff6b6b;background:#ff6b6b}.oi-p,.oi-k i.oi-p{fill:#2ee59d;background:#2ee59d}.oi-svg rect.cut{opacity:.38}.oi-gl{stroke:var(--line)}.oi-z{stroke:var(--line2)}.oi-ax{fill:var(--faint);font-size:10px}.oi-v{font-size:9.5px;font-weight:700}.oi-v.c{fill:#ff9a9a}.oi-v.p{fill:#7ff0c0}.oi-spot{stroke:#e9b949;stroke-dasharray:4 3}.oi-st{fill:#f6d27a;font-size:11px;font-weight:700}" + ".oi-ab{fill:rgba(255,107,107,.035)}.oi-be{fill:rgba(46,229,157,.035)}.oi-zt{fill:var(--faint);font-size:9.5px;letter-spacing:.02em}.oi-v.in{fill:#0b1017}.oi-h{fill:transparent;cursor:crosshair}.oi-h.on{fill:rgba(255,255,255,.06);stroke:rgba(255,255,255,.18)}" +
    ".oi-cw{position:relative}.oi-tip{position:absolute;z-index:5;pointer-events:none;min-width:300px;background:rgba(12,18,26,.97);border:1px solid var(--line2);border-radius:8px;padding:8px 10px;box-shadow:0 8px 24px rgba(0,0,0,.45);font-size:12px;color:var(--ink)}" +
    ".oi-th{display:flex;align-items:baseline;gap:8px;margin-bottom:4px}.oi-th b{font-size:14px}.oi-th small{color:var(--faint)}.oi-tip table{width:100%;border-collapse:collapse}.oi-tip th,.oi-tip td{padding:2px 5px;white-space:nowrap}.oi-tip thead th{color:var(--faint);font-weight:600;font-size:10.5px}.oi-tip tbody th{text-align:left}.oi-tip .r{text-align:right;font-variant-numeric:tabular-nums}.oi-tip .up{color:var(--green)}.oi-tip .dn{color:var(--red)}.oi-tip p{margin:5px 0 0;color:var(--muted)}" +
    ".oi-zn{display:flex;flex-wrap:wrap;gap:8px;padding:4px 14px 8px}.oi-zn>div{border:1px solid var(--line);border-radius:8px;padding:6px 10px;display:flex;flex-direction:column;gap:2px;min-width:150px}.oi-zn small{color:var(--faint);font-size:10.5px}.oi-zn b{font-size:13.5px;font-variant-numeric:tabular-nums}" +
    ".oi-zh{border-color:rgba(233,185,73,.45)!important;background:rgba(233,185,73,.07)}.oi-zh b{font-size:17px;color:#f6d27a}.oi-zh span{font-size:11.5px;color:var(--muted)}.oi-zc.c{border-left:3px solid #ff6b6b}.oi-zc.p{border-left:3px solid #2ee59d}.oi-k .oi-hint{margin-left:auto;color:var(--faint)}" +
    ".oi-g4{display:grid;grid-template-columns:repeat(auto-fill,minmax(400px,1fr));gap:10px 16px;padding:6px 14px}.oi-g4 h4{margin:4px 0;font-size:12.5px;color:var(--ink)}.oi-l{width:100%;border-collapse:collapse;font-size:12px}.oi-l th,.oi-l td{padding:3px 4px;border-bottom:1px solid var(--line);white-space:nowrap}.oi-l th{text-align:left;font-weight:600}.oi-l th small{color:var(--faint);font-weight:400}.oi-l .r{text-align:right;font-variant-numeric:tabular-nums}.oi-l .up{color:var(--green)}.oi-l .dn{color:var(--red)}" + ".sg-f{display:flex;flex-wrap:wrap;gap:4px 12px;font-size:11.5px;color:var(--muted)}.sg-na{color:var(--faint);font-size:11.5px}.sg-sum .up,.sg-p .up{color:var(--green)}.sg-sum .dn,.sg-p .dn{color:var(--red)}"; doc.head.appendChild(c); })();
  /* ---------- Positioning (owner, Dec 8 2026: "this type of report under the Indian market summary" + "added OI and
     decreased OI under which strike prices — what market participants are positioning for") ---------- */
  var PSEG = [["Index Futures", "Future Index Long", "Future Index Short", "f"], ["Index Calls", "Option Index Call Long", "Option Index Call Short", "c"], ["Index Puts", "Option Index Put Long", "Option Index Put Short", "p"],
    ["Stock Futures", "Future Stock Long", "Future Stock Short", "f"], ["Stock Calls", "Option Stock Call Long", "Option Stock Call Short", "c"], ["Stock Puts", "Option Stock Put Long", "Option Stock Put Short", "p"]];
  /* reading: futures and calls — more net long = bullish; puts — more net long puts = bearish (fewer = bullish) */
  function readNC(v, k) { if (!v) return ["Neutral", ""]; var up = k === "p" ? v < 0 : v > 0; return up ? ["Bullish", "up"] : ["Bearish", "dn"]; }
  function participants() {
    var PH = D.part_hist || {}, ds = Object.keys(PH).sort(), d1 = ds[ds.length - 1], d0 = ds[ds.length - 2];
    if (!d1 || !d0) return sec("pt", "FII / DII / Client / Pro positions", '<p class="in-note" style="padding:12px 14px">Needs two sessions of NSE participant-wise OI.</p>');
    var A = PH[d1], B = PH[d0], who = [["FII", "FII"], ["DII", "DII"], ["Client", "Client"], ["Pro", "Pro"]];
    var net = function (o, s) { return o && o[s[1]] != null && o[s[2]] != null ? o[s[1]] - o[s[2]] : null; };
    var body = who.map(function (w) { return PSEG.map(function (s, i) { var n1 = net(A[w[0]], s), n0 = net(B[w[0]], s), nc = n1 != null && n0 != null ? n1 - n0 : null, r1 = readNC(nc, s[3]), r2 = readNC(n1, s[3]);
      return '<tr class="' + (i === 0 ? "pt-g" : "") + '">' + (i === 0 ? '<th rowspan="6" class="pt-w">' + w[1] + "</th>" : "") + "<td>" + s[0] + '</td><td class="r ' + cls(nc) + '">' + sg(nc, 0) + '</td><td class="pt-i ' + r1[1] + '">' + r1[0] + '</td><td class="r ' + cls(n1) + '">' + sg(n1, 0) + '</td><td class="pt-i ' + r2[1] + '">' + r2[0] + '</td><td class="r">' + sg(n0, 0) + "</td></tr>"; }).join(""); }).join("");
    return sec("pt", "FII / DII / Client / Pro positions <small>NSE participant-wise OI · " + esc(fdate(d1)) + " vs " + esc(fdate(d0)) + "</small>",
      '<div class="tbl-scroll" style="padding:4px 14px"><table class="pt-t no-nf"><thead><tr><th>Participant</th><th>Segment</th><th class="r">Net change</th><th>Reading (change)</th><th class="r">Net OI</th><th>Reading (net OI)</th><th class="r">Prior net OI</th></tr></thead><tbody>' + body + "</tbody></table></div>",
      "Net OI = long − short contracts (all expiries) from NSE's participant-wise open interest file; net change = today's net − the prior session's. Reading: futures and calls — a rise or a net-long book reads bullish; puts — a rise in net long puts or a net-long-put book reads bearish, a fall reads bullish. A reading describes positioning, not a forecast.");
  }
  var OV = { ix: "NIFTY", ex: null };
  try { var ov0 = JSON.parse(localStorage.getItem("desk.ieod.oi") || "{}"); if (ov0.ix) OV.ix = ov0.ix; } catch (e) {}
  /* colour = what it means for the index: calls — long build-up / short covering bullish; puts — the reverse */
  function bu(doi, chg, put) { if (!doi || chg == null) return ["", ""]; var r = doi > 0 ? (chg >= 0 ? ["Long build-up", 1] : ["Short build-up", -1]) : (chg >= 0 ? ["Short covering", 1] : ["Long unwinding", -1]);
    return [r[0], (put ? -r[1] : r[1]) > 0 ? "up" : "dn"]; }
  function oiStrikes() {
    var CH = D.chains || {}, ks = ["NIFTY", "BANKNIFTY", "SENSEX"].filter(function (k) { return CH[k]; }); if (!ks.length) return "";
    if (!CH[OV.ix]) OV.ix = ks[0];
    var C = CH[OV.ix], E = (C.expiries || []).filter(function (e) { return e.e > D.day; }).slice(0, 4); if (!E.length) E = (C.expiries || []).slice(0, 1);
    var ex = E.filter(function (e) { return e.e === OV.ex; })[0] || E[0], S = C.spot, rows = ex.rows || [];
    var near = rows.filter(function (r) { return r[3] != null || r[4] != null; }).sort(function (a, b) { return Math.abs(a[0] - S) - Math.abs(b[0] - S); }).slice(0, 25).sort(function (a, b) { return a[0] - b[0]; });
    var top = function (col, sign) { return rows.filter(function (r) { return r[col] != null && (sign > 0 ? r[col] > 0 : r[col] < 0); }).sort(function (a, b) { return sign > 0 ? b[col] - a[col] : a[col] - b[col]; }).slice(0, 5); };
    var li = function (list, col, leg) { if (!list.length) return '<p class="sg-na">None</p>'; return '<table class="oi-l no-nf"><tbody>' + list.map(function (r) { var x = r[leg], b = bu(r[col], x ? x[3] : null, leg === 2);
      return "<tr><th>" + nf(r[0], 0) + (r[0] > S ? ' <small>above</small>' : r[0] < S ? ' <small>below</small>' : "") + '</th><td class="r ' + cls(r[col]) + '">' + sg(r[col], 0) + '</td><td class="r">' + (x ? nf(x[5], 0) : "—") + '</td><td class="' + b[1] + '">' + b[0] + "</td></tr>"; }).join("") + "</tbody></table>"; };
    var ca = top(3, 1), cc = top(3, -1), pa = top(4, 1), pc = top(4, -1);
    /* chart (owner, Dec 17 2026: "where has the OI moved? labels when I am on a place on the chart, improve the design"): call ΔOI (red)
       and put ΔOI (green) side by side per strike, round axis, the out-of-the-money side of each leg shaded, a headline of where
       the added OI sits, and every strike answers hover or tap with its numbers and build-up */
    var W = 940, H = 300, pl = 56, pr = 12, pt = 30, pb = 36, n = near.length, m = 1;
    near.forEach(function (r) { m = Math.max(m, Math.abs(r[3] || 0), Math.abs(r[4] || 0)); });
    var stp = (function (x) { var e = Math.pow(10, Math.floor(Math.log10(x))), q = x / e; return (q <= 1 ? 1 : q <= 2 ? 2 : q <= 2.5 ? 2.5 : q <= 5 ? 5 : 10) * e; })(m / 3), mx = m, nt = Math.ceil(m / stp); m = stp * nt;
    var z = pt + (H - pt - pb) / 2, sc = (H - pt - pb) / 2 / m, cw = (W - pl - pr) / Math.max(n, 1), bw = Math.max(4, cw * 0.38), g = "";
    var fk = function (v) { var a = Math.abs(v); return (v > 0 ? "+" : v < 0 ? "−" : "") + (a >= 1000 ? +(a / 1000).toFixed(a >= 10000 || stp >= 1000 ? 0 : 1) + "k" : Math.round(a)); };
    var sx = null; for (var i = 0; i < n - 1; i++) if (near[i][0] <= S && near[i + 1][0] >= S) sx = pl + cw * (i + 0.5) + cw * (S - near[i][0]) / (near[i + 1][0] - near[i][0]);
    if (sx) g += '<rect x="' + pl + '" y="' + pt + '" width="' + (sx - pl).toFixed(1) + '" height="' + (H - pt - pb) + '" class="oi-be"/><rect x="' + sx.toFixed(1) + '" y="' + pt + '" width="' + (W - pr - sx).toFixed(1) + '" height="' + (H - pt - pb) + '" class="oi-ab"/>' +
      '<text x="' + (pl + 6) + '" y="' + (pt + 13) + '" class="oi-zt">◀ below spot · puts out of the money</text><text x="' + (W - pr - 6) + '" y="' + (pt + 13) + '" class="oi-zt" text-anchor="end">above spot · calls out of the money ▶</text>';
    var fs = []; for (var f0 = 1; f0 <= nt; f0++) fs.push(f0, -f0);
    fs.forEach(function (f) { var y = z - f * stp * sc; g += '<line x1="' + pl + '" x2="' + (W - pr) + '" y1="' + y.toFixed(1) + '" y2="' + y.toFixed(1) + '" class="oi-gl"/><text x="' + (pl - 6) + '" y="' + (y + 3).toFixed(1) + '" class="oi-ax" text-anchor="end">' + fk(f * stp) + "</text>"; });
    g += '<line x1="' + pl + '" x2="' + (W - pr) + '" y1="' + z.toFixed(1) + '" y2="' + z.toFixed(1) + '" class="oi-z"/><text x="' + (pl - 6) + '" y="' + (z + 3).toFixed(1) + '" class="oi-ax" text-anchor="end">0</text>';
    var big = mx * 0.28, hov = "";
    near.forEach(function (r, i) { var x0 = pl + cw * i + cw / 2, lab = [];
      [[3, -bw - 1, "c"], [4, 1, "p"]].forEach(function (q) { var v = r[q[0]]; if (v == null) return; var h = Math.max(1, Math.abs(v) * sc), y = v >= 0 ? z - h : z;
        g += '<rect x="' + (x0 + q[1]).toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + h.toFixed(1) + '" rx="1.5" class="oi-' + q[2] + (v < 0 ? " cut" : "") + '"/>';
        if (Math.abs(v) >= big) lab.push({ x: x0 + q[1] + bw / 2, y: v >= 0 ? y - 4 : y + h + 11, v: v, k: q[2], h: h, top: y }); });
      if (lab.length === 2 && lab[0].v > 0 && lab[1].v > 0 && Math.abs(lab[0].y - lab[1].y) < 13) { var lo = lab[0].h < lab[1].h ? 0 : 1; if (lab[lo].h > 18) { lab[lo].y = lab[lo].top + 12; lab[lo].in = 1; } else lab.splice(lo, 1); }
      lab.forEach(function (L) { g += '<text x="' + L.x.toFixed(1) + '" y="' + L.y.toFixed(1) + '" class="oi-v ' + L.k + (L.in ? " in" : "") + '" text-anchor="middle">' + fk(L.v) + "</text>"; });
      if (i % 2 === 0 || n <= 14) g += '<text x="' + x0.toFixed(1) + '" y="' + (H - pb + 16) + '" class="oi-ax" text-anchor="middle">' + nf(r[0], 0) + "</text>";
      var c = r[1] || [], p = r[2] || [];
      hov += '<rect x="' + (pl + cw * i).toFixed(1) + '" y="' + pt + '" width="' + cw.toFixed(1) + '" height="' + (H - pt - pb) + '" class="oi-h" data-oi="' + [r[0], r[3], c[5], c[3], r[4], p[5], p[3]].map(function (x) { return x == null ? "" : x; }).join("|") + '"/>'; });
    if (sx) g += '<line x1="' + sx.toFixed(1) + '" x2="' + sx.toFixed(1) + '" y1="' + (pt - 4) + '" y2="' + (H - pb) + '" class="oi-spot"/><text x="' + sx.toFixed(1) + '" y="' + (pt - 8) + '" class="oi-st" text-anchor="middle">Spot ' + nf(S, 1) + "</text>";
    g += hov;
    /* headline: the narrowest run of strikes holding 60% of all OI added (calls + puts) on the chart, and the strikes behind each reading */
    var add = near.map(function (r) { return Math.max(r[3] || 0, 0) + Math.max(r[4] || 0, 0); }), tot = add.reduce(function (a, b) { return a + b; }, 0), win = null;
    if (tot > 0) for (var a0 = 0; a0 < n; a0++) { var sm = 0; for (var b0 = a0; b0 < n; b0++) { sm += add[b0]; if (sm >= tot * 0.6) { if (!win || b0 - a0 < win[1] - win[0] || (b0 - a0 === win[1] - win[0] && sm > win[2])) win = [a0, b0, sm]; break; } } }
    var grp = function (col, leg, type) { return near.filter(function (r) { return (r[col] || 0) > m * 0.08 && bu(r[col], r[leg] ? r[leg][3] : null)[0] === type; }).sort(function (a, b) { return b[col] - a[col]; }).slice(0, 3).map(function (r) { return nf(r[0], 0); }); };
    var zl = [["c", "Call writing — resistance", grp(3, 1, "Short build-up")], ["p", "Put writing — support", grp(4, 2, "Short build-up")], ["c", "Call buying — bets on a rise", grp(3, 1, "Long build-up")], ["p", "Put buying — hedges / bets on a fall", grp(4, 2, "Long build-up")]];
    var wlo = win ? near[win[0]][0] : null, whi = win ? near[win[1]][0] : null;
    var zone = '<div class="oi-zn">' + (win ? '<div class="oi-zh"><small>Where open interest moved</small><b>' + nf(wlo, 0) + (whi !== wlo ? " – " + nf(whi, 0) : "") + "</b><span>" + nf(win[2] / tot * 100, 0) + "% of all OI added on this chart · " +
      (wlo > S ? "just above spot" : whi < S ? "below spot" : "around spot") + " (spot " + nf(S, 1) + ")</span></div>" : "") +
      zl.filter(function (x) { return x[2].length; }).map(function (x) { return '<div class="oi-zc ' + x[0] + '"><small>' + x[1] + "</small><b>" + x[2].join(" · ") + "</b></div>"; }).join("") + "</div>";
    var read = [];
    var why = function (r, col, leg, call) { var b = bu(r[col], r[leg] ? r[leg][3] : null)[0];
      if (/Short build-up/.test(b)) return call ? " — call writing: sellers expect the index to stay below " + nf(r[0], 0) + ", a resistance zone" : " — put writing: sellers expect the index to hold above " + nf(r[0], 0) + ", a support zone";
      if (/Long build-up/.test(b)) return call ? " — call buying: positioning for a move up through " + nf(r[0], 0) : " — put buying: hedges or bets on a move down to " + nf(r[0], 0);
      return ""; };
    if (ca[0]) read.push("Most call OI added at <b>" + nf(ca[0][0], 0) + "</b> (" + sg(ca[0][3], 0) + ", " + bu(ca[0][3], ca[0][1] ? ca[0][1][3] : null)[0].toLowerCase() + ")" + why(ca[0], 3, 1, true));
    if (pa[0]) read.push("most put OI added at <b>" + nf(pa[0][0], 0) + "</b> (" + sg(pa[0][4], 0) + ", " + bu(pa[0][4], pa[0][2] ? pa[0][2][3] : null)[0].toLowerCase() + ")" + why(pa[0], 4, 2, false));
    if (cc[0]) read.push("biggest call OI cut at <b>" + nf(cc[0][0], 0) + "</b> (" + sg(cc[0][3], 0) + ")");
    if (pc[0]) read.push("biggest put OI cut at <b>" + nf(pc[0][0], 0) + "</b> (" + sg(pc[0][4], 0) + ")");
    var tcA = rows.reduce(function (a, r) { return a + (r[3] || 0); }, 0), tpA = rows.reduce(function (a, r) { return a + (r[4] || 0); }, 0);
    var exl = function (e) { return new Date(e.e + "T12:00:00Z").toLocaleDateString("en-US", { timeZone: "UTC", month: "short", day: "numeric" }) + " · " + e.kind; };
    var chips = '<div class="oi-ctl">' + seg("ieodoix", ks.map(function (k) { return [k, CH[k].name || k]; }), OV.ix) + seg("ieodoex", E.map(function (e) { return [e.e, exl(e)]; }), ex.e) + "</div>";
    return sec("oi", "Where open interest moved — by strike <small>" + esc(C.name || OV.ix) + " · expiry " + esc(exl(ex)) + " · " + esc(fdate(D.day)) + "</small>", chips +
      '<p class="oi-read">' + (read.length ? read.join("; ") + "." : "No OI change in the file for this expiry.") + " Net change this expiry: calls " + sg(tcA, 0) + ", puts " + sg(tpA, 0) + (tcA ? " (put / call added " + nf(tpA / tcA, 2) + ")" : "") + ".</p>" +
      zone + '<div class="oi-k"><span><i class="oi-c"></i>Call ΔOI</span><span><i class="oi-p"></i>Put ΔOI</span><span>solid = added · faded = reduced</span><span class="oi-hint">hover or tap a strike for its numbers</span></div><div class="oi-cw"><svg class="oi-svg rl-off" viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="Change in open interest by strike">' + g + '</svg><div class="oi-tip" hidden></div></div>' +
      '<div class="oi-g4"><div><h4>Call OI added <small>strike · ΔOI · OI now · build-up</small></h4>' + li(ca, 3, 1) + "</div><div><h4>Put OI added</h4>" + li(pa, 4, 2) + "</div><div><h4>Call OI reduced</h4>" + li(cc, 3, 1) + "</div><div><h4>Put OI reduced</h4>" + li(pc, 4, 2) + "</div></div>",
      "ΔOI = change in open interest (contracts) versus the previous session, from the " + esc(C.exchange || "NSE") + " end-of-day bhavcopy; columns: strike, ΔOI, OI now, and the build-up read from OI and premium together — OI up with premium up = long build-up (buyers), OI up with premium down = short build-up (writers), OI down with premium up = short covering, OI down with premium down = long unwinding.");
  }
  function positioning() { need(); if (!D) return sec("pt", "Positioning", wait()); return participants() + oiStrikes(); }
  root.INDIAEOD = { html: function (t) { return t === "positioning" ? positioning() : t === "fiidii" ? fiidii() : t === "hilo" ? hilo() : t === "stockoi" ? stockoi() : deals(); }, data: function () { need(); return D; }, err: function () { return err; } };
})(window);

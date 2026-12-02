/* india-eod-ui.js — India › FII / DII, Highs & lows, Deals (owner, Dec 2 2026; daily personal-use download approved).
   Data: india_eod.json (`indiaeod` branch, scripts/india_eod.py once a day after the close): NSE FII/DII provisional cash
   figures, NSE participant-wise OI and volume (Client, DII, FII, Pro), bulk and block deals, 52-week highs/lows from NSE's
   file and the cash-market bhavcopy. Also feeds the India options chain (ixchain-ui.js). Everything is end of day and says so. */
(function (root) {
  "use strict";
  var doc = root.document, REPO = (root.LIVE_CONFIG && root.LIVE_CONFIG.liveRepo) || "anirudhpdoshi/AGRITrade";
  var API = "https://api.github.com/repos/" + REPO + "/contents/india_eod.json?ref=indiaeod", RAW = "https://raw.githubusercontent.com/" + REPO + "/indiaeod/india_eod.json";
  var D = null, etag = "", lastTry = 0, err = "", V = { hl: "new_high", dl: "bulk" };
  try { var sv = JSON.parse(localStorage.getItem("desk.ieod") || "null"); if (sv) { V.hl = sv.hl || V.hl; V.dl = sv.dl || V.dl; } } catch (e) {}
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
    var A = sec("fd", "FII / DII cash flows <small>₹ crore</small>", cash + (ch || ""), "History builds one day at a time from " + fdate(days[0]) + " (NSE publishes only the latest day). FPI history from the depository (NSDL) is on the FPI flows tab.");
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
  doc.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("[data-ieodhl],[data-ieoddl]"); if (!b) return;
    if (b.hasAttribute("data-ieodhl")) V.hl = b.getAttribute("data-ieodhl"); else V.dl = b.getAttribute("data-ieoddl");
    try { localStorage.setItem("desk.ieod", JSON.stringify(V)); } catch (x) {} repaint();
  });
  root.INDIAEOD = { html: function (t) { return t === "fiidii" ? fiidii() : t === "hilo" ? hilo() : deals(); }, data: function () { need(); return D; }, err: function () { return err; } };
})(window);

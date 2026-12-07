/* ibkr-live.js — IBKR live prices on this computer only (owner, Dec 5 2026: "I subscribed to live prices from IBKR for
   commodities — reflect the same"; chose "Local live mode").
   CME / NYMEX / COMEX real-time data bought through IBKR is licensed for the subscriber's own screen, so it never goes into
   the site's data files. Instead this browser talks to IBKR's Client Portal Gateway running on the owner's computer
   (https://localhost:5000 by default) and shows the prices here only:
     - an "IBKR" button in the top bar opens the live board (contract, last, change, bid / ask, high / low, data type, time);
     - the price tiles for corn, soybeans, wheat, gold, silver, WTI and natural gas switch to the IBKR price when the IBKR
       contract is the same month the tile shows (a small "IBKR" mark says so), otherwise the tile is left alone.
   Off until the owner switches it on, remembered per browser. Polls every 2 s only while the page is visible and that
   market is open; nothing is requested from the gateway otherwise. Read-only: market-data endpoints only, never orders.
   Gateway endpoints (Client Portal Web API v1): iserver/auth/status, iserver/accounts (required once before market data),
   trsrv/futures (contract list), iserver/marketdata/snapshot (fields 31 last, 82 change, 83 change %, 84 bid, 86 ask,
   70 high, 71 low, 7741 prior close, 6509 data type), tickle (keeps the session alive). */
(function (root) {
  "use strict";
  var doc = root.document;
  if (!root.DESK_FEATURES || !root.DESK_FEATURES.ibkrLive || root.DESK_LOCKED) return;   /* feature flag + passcode (owner, Dec 6 2026) */
  var CFG = { on: false, url: "https://localhost:5000" };
  try { var s = JSON.parse(localStorage.getItem("desk.ibkr") || "{}"); if (s.url) CFG.url = s.url; CFG.on = !!s.on; } catch (e) {}
  function save() { try { localStorage.setItem("desk.ibkr", JSON.stringify(CFG)); } catch (e) {} }
  /* key: [IBKR symbol, name, tile key, price scale to the tile's unit, display decimals, session, delivery-month offset] */
  var INS = [
    ["ZC", "Corn", "corn", 0.01, 4, "grain", 0], ["ZS", "Soybeans", "soybeans", 0.01, 4, "grain", 0], ["ZW", "Chicago wheat", "wheat", 0.01, 4, "grain", 0],
    ["KE", "KC wheat", null, 0.01, 4, "grain", 0], ["ZM", "Soybean meal", null, 1, 1, "grain", 0], ["ZL", "Soybean oil", null, 1, 2, "grain", 0],
    ["GC", "Gold", "gold", 1, 1, "fut", 0], ["SI", "Silver", "silver", 1, 3, "fut", 0], ["PL", "Platinum", "platinum", 1, 1, "fut", 0], ["HG", "Copper", null, 1, 4, "fut", 0],
    ["CL", "WTI crude", "wti", 1, 2, "fut", 1], ["NG", "Natural gas", "natgas", 1, 3, "fut", 1], ["6C", "Canadian dollar fut.", null, 1, 5, "fut", 0],
    ["NIFTY", "GIFT Nifty (NSE IX)", null, 1, 1, "giftnifty", 0, 746362467]   /* owner, Dec 6 2026; IBKR lists it as SGX NSE IFSC Nifty 50 */
  ];
  var ST = { state: CFG.on ? "connecting" : "off", msg: "", fut: {}, futAt: 0, q: {}, acct: false, timer: 0, tickle: 0, warm: {} };
  var MO = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  function api(p, o) { return fetch(CFG.url.replace(/\/+$/, "") + "/v1/api/" + p, Object.assign({ cache: "no-store", credentials: "omit" }, o || {})).then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); }); }
  function giftOpen() {   /* NSE IX GIFT Nifty: 6:30 AM–3:40 PM and 4:35 PM–2:45 AM IST, Mon–Fri (the night session runs into Saturday 2:45 AM) */
    var p = {}; new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Kolkata", weekday: "short", hour: "numeric", minute: "numeric", hourCycle: "h23" }).formatToParts(new Date()).forEach(function (x) { p[x.type] = x.value; });
    var m = (+p.hour % 24) * 60 + (+p.minute), wd = p.weekday, wk = ["Mon", "Tue", "Wed", "Thu", "Fri"].indexOf(wd) >= 0;
    if (m < 165) return ["Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(wd) >= 0; return wk && ((m >= 390 && m < 940) || m >= 995); }
  function open(ses) { if (ses === "giftnifty") return giftOpen(); var M = root.MKT; if (!M || !M[ses]) return true; try { return M[ses](); } catch (e) { return true; } }
  function num(v) { if (v == null) return null; var x = parseFloat(String(v).replace(/^[A-Za-z]+/, "").replace(/,/g, "")); return isFinite(x) ? x : null; }
  function monthOf(exp, off) { var y = +String(exp).slice(0, 4), m = +String(exp).slice(4, 6) - 1 + off; if (m > 11) { m -= 12; y++; } return MO[m] + " '" + String(y).slice(2); }
  function todayN() { var d = new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" }); return +d.replace(/-/g, ""); }
  function tileMonth(k) { var t = doc.querySelector('.pb-t[data-pc="' + k + '"]'); if (!t) return null; var m = (t.textContent || "").match(/[A-Z][a-z]{2} '\d\d/); return m ? m[0] : null; }
  function pick(sym, tk, off) {   /* the contract the tile shows when it names a month; else the front contract with 3+ weeks to expiry */
    var spec = INS.filter(function (i) { return i[0] === sym; })[0], uc = spec && spec[7];
    var L = (ST.fut[sym] || []).filter(function (c) { return !uc || +c.underlyingConid === uc; }).slice().sort(function (a, b) { return a.expirationDate - b.expirationDate; }), want = tk && tileMonth(tk), t = todayN();
    if (want) { var m = L.filter(function (c) { return monthOf(c.expirationDate, off) === want; })[0]; if (m) return m; }
    if (spec && spec[5] === "giftnifty") return L.filter(function (c) { return c.expirationDate >= todayN(); })[0] || null;   /* trades actively to expiry */
    return L.filter(function (c) { return c.expirationDate > t + 21; })[0] || L[0] || null;
  }
  function loadFut() {
    if (Date.now() - ST.futAt < 6 * 3600e3 && Object.keys(ST.fut).length) return Promise.resolve();
    return api("trsrv/futures?symbols=" + INS.map(function (i) { return i[0]; }).join(",")).then(function (j) { ST.fut = j || {}; ST.futAt = Date.now(); });
  }
  function cycle() {
    clearTimeout(ST.timer);
    if (!CFG.on) return;
    var live = INS.filter(function (i) { return open(i[5]); });
    if (doc.hidden) { ST.timer = setTimeout(cycle, 3000); return; }
    if (!live.length && ST.state === "live") { ST.state = "paused"; ST.msg = "Markets closed — IBKR polling paused"; paint(); ST.timer = setTimeout(cycle, 60000); return; }
    var p = ST.state === "live" || ST.state === "paused" ? Promise.resolve({ authenticated: true }) : api("iserver/auth/status");
    p.then(function (a) {
      if (!a || !a.authenticated) { ST.state = "login"; ST.msg = "Gateway reached, but not logged in. Open " + CFG.url + " and log in to IBKR."; throw 0; }
      return (ST.acct ? Promise.resolve() : api("iserver/accounts").then(function () { ST.acct = true; })).then(loadFut);
    }).then(function () {
      var use = (live.length ? live : INS), con = [];
      use.forEach(function (i) { var c = pick(i[0], i[2], i[6]); if (c) { con.push(c.conid); ST.q[i[0]] = Object.assign(ST.q[i[0]] || {}, { conid: c.conid, mo: monthOf(c.expirationDate, i[6]) }); } });
      if (!con.length) { ST.state = "error"; ST.msg = "No futures contracts returned by the gateway."; throw 0; }
      return api("iserver/marketdata/snapshot?conids=" + con.join(",") + "&fields=31,82,83,84,86,70,71,7741,6509");
    }).then(function (rows) {
      var by = {}; (rows || []).forEach(function (r) { by[r.conid] = r; });
      INS.forEach(function (i) { var q = ST.q[i[0]]; if (!q || !by[q.conid]) return; var r = by[q.conid], last = num(r["31"]);
        if (last == null) return;
        q.last = last; q.chg = num(r["82"]); q.pct = num(r["83"]); q.bid = num(r["84"]); q.ask = num(r["86"]); q.hi = num(r["70"]); q.lo = num(r["71"]); q.prev = num(r["7741"]);
        q.closed = /^C/.test(String(r["31"])); q.type = String(r["6509"] || "").charAt(0); q.ts = r._updated || Date.now(); });
      ST.state = live.length ? "live" : "paused"; ST.msg = live.length ? "" : "Markets closed — last IBKR prices shown";
      paint(); if (root.SHELL && SHELL.hero) SHELL.hero();
      if (Date.now() - ST.tickle > 55000) { ST.tickle = Date.now(); fetch(CFG.url.replace(/\/+$/, "") + "/v1/api/tickle", { method: "POST", credentials: "omit" }).catch(function () {}); }
      ST.timer = setTimeout(cycle, live.length ? 2000 : 60000);
    }).catch(function (e) {
      if (e !== 0) { ST.state = "unreachable"; ST.acct = false; ST.msg = "Live prices come only from the IBKR gateway on your own computer, and it can't be reached from here (" + CFG.url + ") — the desk shows delayed rates."; }
      paint(); ST.timer = setTimeout(cycle, 15000);
    });
  }
  /* tiles: price, change and % from IBKR when the contract month matches the tile */
  function patch(k, x) {
    if (!CFG.on || (ST.state !== "live" && ST.state !== "paused")) return x;
    var i = INS.filter(function (z) { return z[2] === k; })[0]; if (!i) return x; var q = ST.q[i[0]]; if (!q || q.last == null) return x;
    if (x.mo && q.mo !== x.mo) return x;
    var v = q.last * i[3], cur = parseFloat(String(x.v).replace(/[^\d.]/g, ""));
    if (!x.mo && isFinite(cur) && cur > 0 && Math.abs(v - cur) / cur > 0.03) return x;   /* a different contract: leave the tile as it is */
    var dp = (String(x.v).split(".")[1] || "").replace(/\D/g, "").length || i[4], ch = q.chg != null ? q.chg * i[3] : null;
    var f = function (n) { return Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: dp, maximumFractionDigits: dp }); };
    return Object.assign({}, x, { v: (/^\$/.test(x.v) ? "$" : "") + f(v), ab: ch == null ? x.ab : (ch > 0 ? "+" : ch < 0 ? "−" : "") + f(ch), pc: q.pct == null ? x.pc : (q.pct > 0 ? "+" : q.pct < 0 ? "−" : "") + Math.abs(q.pct).toFixed(2) + "%",
      up: ch > 0 ? 1 : ch < 0 ? -1 : 0, tip: x.tip + " · IBKR " + (q.type === "R" ? "real-time" : q.type === "D" ? "delayed" : "") + " " + i[0] + " " + q.mo, ibkr: true });
  }
  /* top-bar button and board */
  function fmt(v, d) { return v == null ? "—" : v.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d }); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  var LAB = { off: "off", connecting: "connecting…", live: "live", paused: "market closed", login: "log in", unreachable: "delayed only", error: "error" };
  function btn() {
    var b = doc.getElementById("ibkr-btn"), rc = doc.getElementById("kev-btn") || doc.getElementById("rc-btn"); if (!rc || !rc.parentNode) return null;
    if (!b) { b = doc.createElement("button"); b.type = "button"; b.id = "ibkr-btn"; b.className = "ibkr-btn"; b.setAttribute("aria-haspopup", "dialog"); }
    if (b.nextSibling !== rc) rc.parentNode.insertBefore(b, rc);   /* follow the Events button wherever the top bar puts it */
    var h = '<i class="ib-dot s-' + ST.state + '"></i>IBKR' + (ST.state === "off" ? "" : " <small>" + LAB[ST.state] + "</small>");
    if (b._h !== h) { b.innerHTML = h; b._h = h; b.title = "IBKR live prices on this computer — " + LAB[ST.state]; }
    return b;
  }
  function board() {
    var rows = INS.map(function (i) { var q = ST.q[i[0]] || {}, d = i[4] - (i[3] === 0.01 ? 2 : 0), c = q.chg > 0 ? "up" : q.chg < 0 ? "dn" : "";
      return "<tr><th>" + esc(i[1]) + " <small>" + i[0] + (q.mo ? " " + esc(q.mo) : "") + "</small></th><td><b>" + fmt(q.last, Math.max(d, 2)) + "</b></td><td class=\"" + c + "\">" + (q.chg == null ? "—" : (q.chg > 0 ? "+" : q.chg < 0 ? "−" : "") + fmt(Math.abs(q.chg), Math.max(d, 2))) + '</td><td class="' + c + '">' + (q.pct == null ? "—" : (q.pct > 0 ? "+" : "") + q.pct.toFixed(2) + "%") + "</td><td>" + fmt(q.bid, Math.max(d, 2)) + " / " + fmt(q.ask, Math.max(d, 2)) + "</td><td>" + fmt(q.lo, Math.max(d, 2)) + " – " + fmt(q.hi, Math.max(d, 2)) + "</td><td>" + (q.type === "R" ? "Real-time" : q.type === "D" ? "Delayed" : q.type === "Z" ? "Frozen" : "—") + (q.closed ? " · close" : "") + "</td><td>" + (q.ts ? new Date(q.ts).toLocaleTimeString("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "2-digit", second: "2-digit" }) + " ET" : "—") + "</td></tr>"; }).join("");
    return '<div class="ib-hd"><b>IBKR live prices</b> <span class="ib-st s-' + ST.state + '">' + LAB[ST.state] + '</span><button type="button" class="ib-x" data-ibx aria-label="Close">×</button></div>' +
      '<p class="ib-note">Shown on this computer only, from your own IBKR market-data subscription — never saved to the site. ' + esc(ST.msg) + "</p>" +
      '<div class="ib-ctl"><label>Gateway <input data-iburl value="' + esc(CFG.url) + '" spellcheck="false"></label><button type="button" data-ibon>' + (CFG.on ? "Switch off" : "Switch on") + "</button></div>" +
      (CFG.on && ST.state !== "live" && ST.state !== "paused" ? '<ol class="ib-how"><li>Start IBKR’s Client Portal Gateway on this computer (bin/run.sh root/conf.yaml).</li><li>Open <a href="' + esc(CFG.url) + '" target="_blank" rel="noopener">' + esc(CFG.url) + "</a>, accept the browser’s certificate warning once and log in to IBKR.</li><li>Come back here; if the browser asks to let this site use devices on your local network, allow it.</li></ol>" : "") +
      '<div class="tbl-scroll"><table class="ib-t"><thead><tr><th>Contract</th><th>Last</th><th>Change</th><th>%</th><th>Bid / ask</th><th>Low – high</th><th>Data</th><th>Time</th></tr></thead><tbody>' + rows + "</tbody></table></div>" +
      '<p class="ib-note">Grain prices in cents per bushel (meal $/short ton, oil cents/lb). Tiles switch to IBKR only when the IBKR contract is the month the tile shows.</p>';
  }
  function panel() { return doc.getElementById("ibkr-panel"); }
  function paint() { btn(); var P = panel(); if (P && !P.hidden) { var h = board(); if (P._h !== h) { var a = doc.activeElement && doc.activeElement.hasAttribute && doc.activeElement.hasAttribute("data-iburl"); if (!a) { P.innerHTML = h; P._h = h; } } } }
  doc.addEventListener("click", function (e) {
    var t = e.target; if (!t.closest) return;
    if (t.closest("#ibkr-btn")) { var P = panel(); if (!P) { P = doc.createElement("div"); P.id = "ibkr-panel"; P.setAttribute("role", "dialog"); P.setAttribute("aria-label", "IBKR live prices"); doc.body.appendChild(P); P.hidden = true; }
      P.hidden = !P.hidden; P._h = ""; paint(); return; }
    if (t.closest("[data-ibx]")) { panel().hidden = true; return; }
    if (t.closest("[data-ibon]")) { var u = (panel().querySelector("[data-iburl]") || {}).value; if (u && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/?$/.test(u.trim())) CFG.url = u.trim();
      CFG.on = !CFG.on; ST.state = CFG.on ? "connecting" : "off"; ST.msg = ""; ST.acct = false; save(); panel()._h = ""; paint(); if (CFG.on) cycle(); else { clearTimeout(ST.timer); ST.q = {}; if (root.SHELL && SHELL.hero) SHELL.hero(); } }
  });
  var css = doc.createElement("style");
  css.textContent = ".ibkr-btn{display:inline-flex;align-items:center;gap:6px;border:1px solid var(--line2);border-radius:8px;background:var(--panel);color:var(--ink);padding:5px 9px;font:600 12px 'IBM Plex Sans',sans-serif;cursor:pointer;margin-right:4px;white-space:nowrap}.ibkr-btn small{color:var(--muted);font-weight:500}" +
    ".ib-dot{width:8px;height:8px;border-radius:50%;background:#8a94a6;display:inline-block}.ib-dot.s-live{background:#10b981;box-shadow:0 0 8px #10b981}.ib-dot.s-paused{background:#60a5fa}.ib-dot.s-login,.ib-dot.s-connecting{background:#f59e0b}.ib-dot.s-unreachable,.ib-dot.s-error{background:#ef4444}" +
    "#ibkr-panel{position:fixed;top:118px;right:16px;z-index:9000;width:min(860px,calc(100vw - 32px));max-height:75vh;overflow:auto;background:var(--panel);color:var(--ink);border:1px solid var(--line2);border-radius:12px;box-shadow:0 20px 50px rgba(0,0,0,.35);padding:14px 16px}" +
    ".ib-hd{display:flex;align-items:center;gap:10px}.ib-hd b{font-size:15px}.ib-st{font-size:11.5px;font-weight:700;padding:1px 8px;border-radius:999px;border:1px solid currentColor;color:var(--muted)}.ib-st.s-live{color:#10b981}.ib-st.s-unreachable,.ib-st.s-error{color:#ef4444}.ib-st.s-login{color:#f59e0b}" +
    ".ib-x{margin-left:auto;border:0;background:none;color:var(--muted);font-size:22px;cursor:pointer}.ib-note{font-size:12px;color:var(--muted);margin:6px 0}.ib-ctl{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:8px 0}.ib-ctl label{font-size:12.5px;color:var(--muted);display:flex;gap:6px;align-items:center}" +
    ".ib-ctl input{border:1px solid var(--line2);border-radius:6px;padding:5px 8px;background:var(--panel2,transparent);color:var(--ink);font:13px 'IBM Plex Mono',monospace;width:220px}.ib-ctl button{border:1px solid var(--line2);border-radius:6px;padding:5px 12px;background:none;color:var(--ink);font:600 12.5px 'IBM Plex Sans',sans-serif;cursor:pointer}" +
    ".ib-how{font-size:12.5px;color:var(--ink);margin:6px 0 8px 18px;padding:0}.ib-how li{margin:3px 0}.ib-t{width:100%;border-collapse:collapse;font-size:12.5px}.ib-t th,.ib-t td{padding:6px 8px;border-bottom:1px solid var(--line);text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}.ib-t th:first-child{text-align:left}.ib-t thead th{color:var(--faint)}.ib-t small{color:var(--faint);font-weight:500}.ib-t .up{color:var(--green)}.ib-t .dn{color:var(--red)}" +
    ".pp-ib{font:700 9.5px 'IBM Plex Sans',sans-serif;color:#10b981;border:1px solid currentColor;border-radius:4px;padding:0 4px;margin-left:4px;vertical-align:1px}";
  doc.head.appendChild(css);
  var BT = setInterval(btn, 2000); btn();
  if (CFG.on) setTimeout(cycle, 1500);
  root.addEventListener("desk:lock", function () {   /* the desk re-locked: stop, forget the prices, remove the controls */
    clearTimeout(ST.timer); CFG.on = false; ST.q = {}; ST.state = "off";
    ["ibkr-btn", "ibkr-panel"].forEach(function (id) { var e = doc.getElementById(id); if (e) e.remove(); });
    clearInterval(BT); root.IBKR_LIVE = null; if (root.SHELL && SHELL.hero) SHELL.hero();
  });
  doc.addEventListener("visibilitychange", function () { if (!doc.hidden && CFG.on) cycle(); });
  root.IBKR_LIVE = { patch: patch, state: function () { return ST.state; }, quotes: function () { return ST.q; } };
})(window);

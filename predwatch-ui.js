/* predwatch-ui.js — Macro Prediction Watch (owner, Dec 12 2026): prediction-market odds on major economic events in the
   next 14 days, on the Desk's middle column above Breakouts (it replaced the OABA card), in the Key events tile style.
   Data: the fast lane's live.json "pred" block (Polymarket + Kalshi, ~1 min, scripts/predwatch.py), matched here to the
   desk's own events calendar (EVENTS.on) for country / date ±1 day / keyword. While the Desk is open and visible the page
   also polls the public Polymarket API for the tracked events — every 15 s in a release window, 3 min in market hours,
   20 min overnight; a failed request retries after 10 s, then 60 s; a source is Stale after three failed cycles; if the
   browser is refused (CORS), the minute-by-minute server copy carries on. Odds are market-implied, not guarantees. */
(function (root) {
  "use strict";
  var doc = root.document, S = null, F = "All", OPENX = {}, LAST = {}, SEC = null, SECH = "", OBS = null;
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var CHIPS = ["All", "Rates", "Inflation", "Labour", "Growth"];
  var KW = { Rates: /\b(fed|fomc|rate|ecb|bank of|boc|boe|boj|monetary)\b/i, Inflation: /\b(cpi|inflation|pce|ppi)\b/i, Labour: /\b(payroll|nfp|jobs|unemployment|jobless|employment)\b/i, Growth: /\b(gdp|retail|ism|pmi|recession)\b/i };
  var CCF = { US: "us", CA: "ca", EU: "eu", UK: "gb", JP: "jp" };

  /* ---------- calendar matching: same country, within one day, shared keyword ---------- */
  function deskEvents() {
    var L = [], now = Date.now(); if (!root.EVENTS || !EVENTS.on) return L;
    for (var d = -1; d < 15; d++) { try { (EVENTS.on(now + d * 864e5) || []).forEach(function (e) { if (e && e.t != null && e.label) L.push(e); }); } catch (x) {} }
    return L;
  }
  function ccOf(e) { try { return root.EVENTS && EVENTS.ccOf ? String(EVENTS.ccOf(e) || "").toUpperCase() : ""; } catch (x) { return ""; } }
  function match(c, DE) {
    var rel = Date.parse(c.release || ""), kw = KW[c.category]; if (!kw || !isFinite(rel)) return null;
    var cc = c.country === "UK" ? "GB" : c.country, best = null;
    DE.forEach(function (e) {
      var lb = String(e.label).replace(/<[^>]+>/g, ""), ec = ccOf(e);
      if (Math.abs(e.t - rel) > 864e5 * 1.05 || !kw.test(lb)) return;
      if (ec && ec !== cc && !(ec === "EU" && cc === "EU")) return;
      var sh = c.event.toLowerCase().split(/\W+/).filter(function (w) { return w.length > 2 && lb.toLowerCase().indexOf(w) >= 0; }).length;
      var sc = sh * 10 - Math.abs(e.t - rel) / 36e5; if (!best || sc > best.sc) best = { e: e, sc: sc };
    });
    return best ? best.e : null;
  }

  /* ---------- render ---------- */
  function spark(pts) {
    if (!pts || pts.length < 2) return '<svg class="pw-sp" viewBox="0 0 84 24" aria-hidden="true"></svg>';
    var t0 = pts[0][0], t1 = pts[pts.length - 1][0] || t0 + 1, lo = 100, hi = 0;
    pts.forEach(function (p) { lo = Math.min(lo, p[1]); hi = Math.max(hi, p[1]); }); if (hi - lo < 4) { var m = (hi + lo) / 2; lo = m - 2; hi = m + 2; }
    var d = pts.map(function (p, i) { return (i ? "L" : "M") + ((p[0] - t0) / Math.max(1, t1 - t0) * 82 + 1).toFixed(1) + " " + (22 - (p[1] - lo) / (hi - lo) * 20).toFixed(1); }).join("");
    var up = pts[pts.length - 1][1] >= pts[0][1];
    return '<svg class="pw-sp" viewBox="0 0 84 24" aria-label="7-day odds"><path d="' + d + '" class="' + (up ? "up" : "dn") + '"/></svg>';
  }
  function dlt(x) { if (x == null || Math.abs(x) < 0.05) return '<span class="pw-d fl">±0.0</span>'; return '<span class="pw-d ' + (x > 0 ? "up" : "dn") + '">' + (x > 0 ? "▲ +" : "▼ −") + Math.abs(x).toFixed(1) + "</span>"; }
  function money(v) { v = +v || 0; return v >= 1e6 ? "$" + (v / 1e6).toFixed(1) + "M" : v >= 1e3 ? "$" + Math.round(v / 1e3) + "k" : "$" + Math.round(v); }
  function when(c) { var t = c._t || Date.parse(c.release || ""); if (!isFinite(t)) return "";
    return new Date(t).toLocaleString("en-US", { timeZone: "America/New_York", weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) + " ET"; }
  function flagOf(c) { var f = CCF[c.country]; return f && root.flag ? root.flag(f, 12) + " " : ""; }
  function card(c, feat) {
    var fl = LAST[c.id] && LAST[c.id] !== c.p.toFixed(1) ? " pw-fl" : "";
    var meta = (c.vol24 ? money(c.vol24) + " 24h" : "") + (c.vol ? " · " + money(c.vol) + " total" : "");
    return '<article class="pw-c' + (feat ? " feat" : "") + fl + '" data-pwid="' + esc(c.id) + '">' +
      '<div class="pw-h"><span class="pw-st s-' + c.status.toLowerCase() + '">' + c.status + "</span>" + '<span class="pw-src ' + (c.source === "Kalshi" ? "ks" : "pm") + '">' + c.source + "</span>" +
      '<span class="pw-cd" data-pwcd="' + (c._t || "") + '"></span></div>' +
      '<a class="pw-ev" href="' + esc(c.url) + '" target="_blank" rel="noopener">' + flagOf(c) + esc(c.event) + "</a>" +
      '<div class="pw-w">' + esc(when(c)) + (c._desk ? ' · <button type="button" class="pw-cal" data-pwdesk="' + esc(c._desk.id || "") + '">on the desk calendar</button>' : "") + "</div>" +
      '<div class="pw-m"><div class="pw-lead"><small>Leading</small><b>' + esc(c.leader) + '</b></div><div class="pw-p">' + c.p.toFixed(0) + '<i>%</i></div></div>' +
      '<div class="pw-r">' + dlt(c.d24) + '<span class="pw-dl">24h</span>' + dlt(c.d1h) + '<span class="pw-dl">1h</span>' + spark(c.spark) + "</div>" +
      '<div class="pw-f"><span>' + meta + '</span><span title="' + esc(c.res) + '">' + (c.res ? "Resolves: " + esc(c.res.replace(/^https?:\/\//, "").slice(0, 46)) : "") + "</span></div>" +
      (feat && c.analysis ? '<p class="pw-an">' + esc(c.analysis) + "</p>" : "") + "</article>";
  }
  function html() {
    if (!S || !S.cards || !S.cards.length) return "";
    var DE = deskEvents(), now = Date.now();
    var cards = S.cards.map(function (c) { var m = match(c, DE), o = Object.assign({}, c); if (m) { o._desk = m; o._t = m.t; } else o._t = Date.parse(c.release || "") || null;
      if (o._t && o.status !== "Settled" && o.status !== "Stale" && now >= o._t - 15 * 60e3 && now <= o._t + 60 * 60e3) { o.status = "Live"; o.bucket = "Live"; } return o; });
    var rk = function (c) { return c.status === "Live" ? 0 : c.status === "Stale" || c.status === "Settled" ? 2 : 1; };
    cards.sort(function (a, b) { return rk(a) - rk(b) || (b.score || 0) - (a.score || 0); });   /* featured = live now, else the top trending score */
    var vis = cards.filter(function (c) { return F === "All" || c.category === F; });
    var live = cards.filter(function (c) { return c.status === "Live"; }), title = S.title || "Macro Watch · Next 14 Days";
    if (live.length) title = "LIVE: " + live[0].event;
    var top = S.trending || [], strip = top.map(function (id) { return cards.filter(function (c) { return c.id === id; })[0]; }).filter(Boolean);
    var feat = vis[0], rest = vis.slice(1, OPENX.all ? 30 : 4);
    return '<div class="kr-hd"><b>' + esc(title) + '</b><small>prediction markets</small></div>' +
      '<div class="pw-chips" role="tablist">' + CHIPS.map(function (x) { return '<button type="button" role="tab" data-pwf="' + x + '" aria-selected="' + (x === F) + '">' + x + "</button>"; }).join("") + "</div>" +
      (strip.length ? '<div class="pw-tr">' + strip.map(function (c) { return '<button type="button" data-pwjump="' + esc(c.id) + '"><b>' + c.p.toFixed(0) + '%</b><span>' + esc(c.event.replace(/\s*[—-]\s*(November|December|January) \d{4}$/, "")) + "</span>" + dlt(c.d24) + "</button>"; }).join("") + "</div>" : "") +
      (feat ? card(feat, true) : '<p class="kr-e">No ' + esc(F.toLowerCase()) + " markets in the next 14 days.</p>") + rest.map(function (c) { return card(c, false); }).join("") +
      (vis.length > 4 ? '<button type="button" class="kr-more" data-pwall>' + (OPENX.all ? "Show fewer" : "+" + (vis.length - 4) + " more") + "</button>" : "") +
      '<p class="pw-ft">Odds are market-implied probabilities, not guarantees. Polymarket &amp; Kalshi · ' + (S.at ? "updated " + new Date(S.at).toLocaleTimeString("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "2-digit" }) + " ET" : "") + (DIRECT.ok ? " · direct" : "") + "</p>";
  }
  function fillCd() { if (!SEC) return; var now = Date.now();
    SEC.querySelectorAll("[data-pwcd]").forEach(function (el) { var t = +el.getAttribute("data-pwcd"); if (!t) { el.textContent = ""; return; } var ms = t - now, tx;
      if (ms <= 0) tx = ms > -36e5 ? "now" : "out"; else { var d = Math.floor(ms / 864e5), h = Math.floor(ms % 864e5 / 36e5), m = Math.floor(ms % 36e5 / 6e4); tx = d ? d + "d " + h + "h" : h ? h + "h " + m + "m" : m + "m"; }
      if (el.textContent !== tx) el.textContent = tx; }); }
  function onDesk() { var P = doc.getElementById("panel-desk"); return !!(P && P.classList.contains("active")); }   /* Desk only (owner) */
  function paint() {   /* Desk middle column, in the old OABA card's place, above Breakouts (owner, Dec 12 2026) */
    var P = doc.getElementById("panel-desk"), side = P && P.querySelector(".dk-side"); if (!side) return;
    if (!SEC) { SEC = doc.createElement("section"); SEC.id = "pw-rail"; SEC.className = "kev-rail pw-rail no-nf"; SEC.setAttribute("aria-label", "Macro Prediction Watch"); }
    var h = onDesk() ? html() : ""; SEC.hidden = !h;
    if (h !== SECH) { SEC.innerHTML = h; SECH = h; fillCd(); (S && S.cards || []).forEach(function (c) { LAST[c.id] = c.p.toFixed(1); });
      setTimeout(function () { SEC.querySelectorAll(".pw-fl").forEach(function (x) { x.classList.remove("pw-fl"); }); }, 1300); }   /* one flash per poll */
    if (side.firstChild !== SEC) side.insertBefore(SEC, side.firstChild);
    if (root.MutationObserver && !OBS) { OBS = new MutationObserver(function () { var sd = P.querySelector(".dk-side"); if (sd && sd.firstChild !== SEC) paint(); }); OBS.observe(P, { childList: true }); }   /* the Desk repaints its own HTML */
  }

  /* ---------- direct polling (browser → Polymarket) ---------- */
  var DIRECT = { ok: false, off: false, fails: 0, timer: 0 };
  function cadence() {
    var now = Date.now(), live = S && S.cards && S.cards.some(function (c) { var t = Date.parse(c.release || ""); return isFinite(t) && now >= t - 15 * 60e3 && now <= t + 60 * 60e3; });
    if (live) return 15e3;
    var open = root.MKT && MKT.usSess ? /regular|pre|post/.test(String(MKT.usSess(new Date()))) : true;
    return open ? 180e3 : 1200e3;
  }
  function pollPM(retry) {
    clearTimeout(DIRECT.timer);
    if (DIRECT.off || !S || doc.hidden || root.DESK_LOCKED || !onDesk()) { DIRECT.timer = setTimeout(pollPM, cadence()); return; }
    var ids = S.cards.filter(function (c) { return c.source === "Polymarket" && c.status !== "Settled"; }).slice(0, 12);
    if (!ids.length) { DIRECT.timer = setTimeout(pollPM, cadence()); return; }
    Promise.all(ids.map(function (c) { return fetch("https://gamma-api.polymarket.com/events/" + c.id.slice(3), { cache: "no-store" }).then(function (r) { if (!r.ok) throw r.status; return r.json(); }).then(function (e) { return [c, e]; }); }))
      .then(function (res) {
        DIRECT.ok = true; DIRECT.fails = 0; var moved = false;
        res.forEach(function (x) { var c = x[0], e = x[1], best = null;
          var mk = (e.markets || []).filter(function (m) { return !(m.closed && !e.closed); });   /* same reading as the server (scripts/predwatch.py) */
          mk.forEach(function (m) { var pr; try { pr = +JSON.parse(m.outcomePrices)[0] * 100; } catch (z) { return; } if (!isFinite(pr)) return;
            var lab = String(m.groupItemTitle || m.question || "Yes").slice(0, 60);
            if (mk.length === 1) { lab = pr >= 50 ? "Yes" : "No"; pr = pr >= 50 ? pr : 100 - pr; } if (!best || pr > best.p) best = { lab: lab, p: pr }; });
          if (!best || best.lab !== c.leader) return;   /* a new leader waits for the server pass, which keeps the history straight */
          var dp = best.p - c.p; if (Math.abs(dp) < 0.05) return;
          c.d24 = Math.round(((c.d24 || 0) + dp) * 10) / 10; c.d1h = Math.round(((c.d1h || 0) + dp) * 10) / 10; c.d15 = Math.round(((c.d15 || 0) + dp) * 10) / 10; c.p = best.p;
          if (c.spark && c.spark.length) c.spark = c.spark.concat([[Math.floor(Date.now() / 6e4), best.p]]); moved = true; });
        if (moved) paint();
        DIRECT.timer = setTimeout(pollPM, cadence());
      })
      .catch(function (err) {
        DIRECT.fails++;
        if (typeof err !== "number" && DIRECT.fails >= 3) { DIRECT.off = true; DIRECT.ok = false; return; }   /* refused by the browser (CORS): server copy only */
        DIRECT.timer = setTimeout(function () { pollPM((retry || 0) + 1); }, retry === 1 ? 60e3 : retry ? cadence() : 10e3);
      });
  }

  /* ---------- data in ---------- */
  function take(P) { if (!P || !P.cards) return; S = JSON.parse(JSON.stringify(P)); paint(); if (!DIRECT.timer && !DIRECT.off) DIRECT.timer = setTimeout(pollPM, 4000); }
  root.addEventListener("desk:pred", function (e) { take(e.detail); });
  if (root.DESK_PRED) setTimeout(function () { take(root.DESK_PRED); }, 0);
  doc.addEventListener("click", function (ev) {
    var t = ev.target;
    if (S && t.closest && t.closest(".tab-btn,[data-gnav],[data-nav],.sn-row,a[href^='#']")) setTimeout(paint, 120);   /* page switches show/hide the section */ if (!t.closest || !t.closest("#pw-rail")) return;
    var f = t.closest("[data-pwf]"); if (f) { F = f.getAttribute("data-pwf"); SECH = ""; paint(); return; }
    if (t.closest("[data-pwall]")) { OPENX.all = !OPENX.all; SECH = ""; paint(); return; }
    var j = t.closest("[data-pwjump]"); if (j) { var el = SEC.querySelector('[data-pwid="' + j.getAttribute("data-pwjump") + '"]'); if (el) { el.scrollIntoView({ block: "nearest", behavior: "smooth" }); el.classList.add("pw-fl"); setTimeout(function () { el.classList.remove("pw-fl"); }, 1300); } return; }
    var d = t.closest("[data-pwdesk]"); if (d && root.EVENTS && EVENTS.openAt) { EVENTS.openAt(d.getAttribute("data-pwdesk"), "d14"); }
  });
  setInterval(fillCd, 30000);
  setInterval(function () { if (S) paint(); }, 60000);   /* release windows open and close on the clock */

  var css = doc.createElement("style");
  css.textContent = "#panel-desk .dk-side .pw-rail{margin:0}.pw-rail .pw-chips{display:grid;grid-template-columns:repeat(5,1fr);gap:3px;margin-bottom:7px}.pw-rail .pw-chips button{background:rgba(22,33,50,.7);border:1px solid rgba(130,170,230,.16);color:#b9c5d6;border-radius:8px;padding:5px 2px;font:600 11px 'IBM Plex Sans',sans-serif;cursor:pointer}" +
    ".pw-rail .pw-chips button[aria-selected=true]{background:rgba(47,123,255,.18);border-color:#2f7bff;color:#fff}" +
    ".pw-rail .pw-tr{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:5px;margin-bottom:8px}.pw-rail .pw-tr button{display:flex;flex-direction:column;gap:2px;text-align:left;padding:6px 7px;border-radius:9px;border:1px solid rgba(233,185,73,.3);background:rgba(233,185,73,.06);color:inherit;cursor:pointer;min-width:0}" +
    ".pw-rail .pw-tr b{font:700 15px 'IBM Plex Sans',sans-serif;color:#f6d27a;font-variant-numeric:tabular-nums}.pw-rail .pw-tr span{font-size:10.5px;color:#c9d4e3;line-height:1.25;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}" +
    ".pw-c{border:1px solid rgba(130,170,230,.14);border-radius:10px;padding:8px 9px;margin-bottom:6px;background:rgba(14,22,36,.55);transition:box-shadow .25s}.pw-c.feat{border-color:rgba(233,185,73,.38);background:linear-gradient(120deg,rgba(233,185,73,.10),rgba(14,22,36,.6))}" +
    ".pw-c.pw-fl{box-shadow:0 0 0 1px #2f7bff,0 0 14px rgba(47,123,255,.35)}" +
    ".pw-h{display:flex;align-items:center;gap:5px;margin-bottom:4px}.pw-st{font:700 9.5px 'IBM Plex Sans',sans-serif;letter-spacing:.05em;text-transform:uppercase;padding:1px 6px;border-radius:4px;color:#fff;background:#3b4b66}" +
    ".pw-st.s-live{background:#d64545}.pw-st.s-trending{background:#c97a1c}.pw-st.s-watch{background:#2f6bd6}.pw-st.s-quiet{background:#3b4b66}.pw-st.s-stale{background:#5b5b5b}.pw-st.s-settled{background:#2d6a4f}" +
    ".pw-src{font:600 10px 'IBM Plex Sans',sans-serif;padding:1px 6px;border-radius:4px;border:1px solid rgba(160,190,230,.3);color:#cfe0ff}.pw-src.ks{border-color:rgba(46,229,157,.35);color:#9be3c3}" +
    ".pw-cd{margin-left:auto;color:#f3d27a;font:600 11.5px 'IBM Plex Sans',sans-serif;font-variant-numeric:tabular-nums}" +
    ".pw-ev{display:block;color:#e6edf6;font:600 12.5px/1.3 'IBM Plex Sans',sans-serif;text-decoration:none}.pw-ev:hover{text-decoration:underline}.pw-w{color:#8f9db3;font-size:11px;margin:2px 0 4px}" +
    ".pw-cal{background:none;border:0;padding:0;color:#9fd0ff;font:inherit;cursor:pointer}" +
    ".pw-m{display:flex;align-items:flex-end;justify-content:space-between;gap:8px}.pw-lead{min-width:0}.pw-lead small{display:block;font-size:10px;color:#8494aa;text-transform:uppercase;letter-spacing:.05em}.pw-lead b{color:#f3f7fc;font-size:13px}" +
    ".pw-p{font:700 28px/1 'IBM Plex Sans',sans-serif;color:#fff;font-variant-numeric:tabular-nums}.pw-p i{font-style:normal;font-size:15px;color:#aab8cb;margin-left:1px}.pw-c:not(.feat) .pw-p{font-size:22px}" +
    ".pw-r{display:flex;align-items:center;gap:5px;margin-top:5px}.pw-d{font:700 11.5px 'IBM Plex Sans',sans-serif;font-variant-numeric:tabular-nums}.pw-d.up{color:#2ee59d}.pw-d.dn{color:#ff6b81}.pw-d.fl{color:#8f9db3}.pw-dl{font-size:10px;color:#8494aa;margin-right:4px}" +
    ".pw-sp{margin-left:auto;width:84px;height:24px}.pw-sp path{fill:none;stroke-width:1.6}.pw-sp path.up{stroke:#2ee59d}.pw-sp path.dn{stroke:#ff6b81}" +
    ".pw-f{display:flex;justify-content:space-between;gap:8px;margin-top:4px;font-size:10.5px;color:#8494aa}.pw-f span:last-child{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:60%}" +
    ".pw-an{margin:6px 0 0;font-size:11.5px;line-height:1.4;color:#c9d4e3}.pw-ft{margin:6px 2px 0;font-size:10.5px;color:#7f8ea4}" +
    "html[data-theme=light] .pw-c{background:#f6f8fb;border-color:#d6dde8}html[data-theme=light] .pw-c.feat{background:linear-gradient(120deg,#fff6df,#f6f8fb)}html[data-theme=light] .pw-ev,html[data-theme=light] .pw-lead b,html[data-theme=light] .pw-p{color:#121a26}" +
    "html[data-theme=light] .pw-rail .pw-tr span{color:#334}html[data-theme=light] .pw-an{color:#334}html[data-theme=light] .pw-d.up{color:#0d8a4f}html[data-theme=light] .pw-d.dn{color:#c2253e}" +
    "@media (prefers-reduced-motion:reduce){.pw-c{transition:none}}";
  doc.head.appendChild(css);
  root.PREDWATCH = { take: take, paint: paint, _s: function () { return S; } };
})(window);

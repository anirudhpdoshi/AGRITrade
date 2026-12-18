/* quote-replay.js — 5-second quote cycle on every quote tile (owner, Dec 2 2026; chosen: "Both").
   LIVE (default): every 5 s the delayed quote feeds are re-checked (live.json with an ETag, so an unchanged file costs nothing;
     World Markets and the US/India market files on their own throttles). Tiles change only when a new real quote lands.
   REPLAY: steps through the REAL 5-minute bars of the last 3 hours (World Markets bars, the Desk's grain front contracts,
     US/India index bars), one bar per 5 s, looping. Every replayed tile says REPLAY and shows the bar's own time; nothing
     is simulated. Live returns the current quotes.
   Each tile: a corner badge (DELAYED • 5s / REPLAY • 5s / PAUSED) with a pulsing dot, a 500 ms green/red flash when its price
   changes, a 2 px bar along the bottom edge that fills over the 5 s cycle, and a muted footer ("Updated Xs ago" — since the
   feed behind it was last refreshed by the server — or the replayed bar's time). Play/Pause freezes the cycle; the timer is
   cleared on pause, on a hidden tab and on page unload. */
(function (root) {
  "use strict";
  var doc = root.document, KEY = "desk.qr", STEP = 5000;
  var S = { mode: "live", play: true };
  try { var sv = JSON.parse(localStorage.getItem(KEY) || "{}"); if (sv.mode === "replay" || sv.mode === "live") S.mode = sv.mode; if (sv.play === false) S.play = false; } catch (e) {}
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }
  var SEL = ".dk-gc[data-qk], .pp-c[data-ppk]";
  var timer = null, bar = null, t0 = Date.now(), cursor = null, last = {};
  var GR = { corn: 1, soybeans: 1, wheat: 1 };

  function W() { try { return root.WORLD && WORLD._data ? WORLD._data() : null; } catch (e) { return null; } }
  function inst(id) { var D = W(); if (!D || !D.instruments) return null; for (var i = 0; i < D.instruments.length; i++) if (D.instruments[i].id === id) return D.instruments[i]; return null; }
  function mkt(id) { var P = root.MKTPAGE || {}; for (var k in P) { try { var D = P[k].data(); var r = D && (D.indices || []).filter(function (x) { return x.id === id; })[0]; if (r) return { r: r, D: D }; } catch (e) {} } return null; }
  function keyOf(el) { return el.getAttribute("data-qk") || el.getAttribute("data-ppk") || ""; }
  /* where a tile's quote comes from: its real bars (for replay), its previous close and the time the server last refreshed it */
  function src(k) {
    if (!k) return null;
    var D = W();
    if (GR[k]) { var g = D && D.grain_bars && D.grain_bars[k]; return { bars: g ? g.bars : null, prev: g ? g.prev : null, upd: lastLiveAt() || (D && D.updated_at), lab: g ? g.contract : "" }; }
    if (k.indexOf("m:") === 0) { var m = mkt(k.slice(2)); return m ? { bars: m.r.bars, prev: m.r.prev_close, upd: m.D.updated_at } : null; }
    var id = k.indexOf("w:") === 0 ? k.slice(2) : k, w = inst(id);
    if (w) return { bars: w.bars, prev: w.prev_close, upd: D && D.updated_at };
    return { bars: null, prev: null, upd: lastLiveAt() };
  }
  function lastLiveAt() { try { var A = root.DATA && DATA.meta && DATA.meta.asof; return A && (A.grains_quote || A.fx_spot); } catch (e) { return null; } }
  function valEl(t) { return t.querySelector(".dk-v, .pp-v"); }
  function num(s) { var v = parseFloat(String(s).replace(/[^\d.\-−]/g, "").replace("−", "-")); return isFinite(v) ? v : NaN; }
  /* the display format of a tile's live text, so a replayed number reads the same way (decimals, prefix, suffix) */
  function fmtOf(txt) { var m = /^([^\d\-−]*)([\-−]?[\d,]*\.?(\d*))(.*)$/.exec(String(txt).trim()); return m ? { pre: m[1], dec: m[3].length, suf: m[4], comma: /,/.test(m[2]) } : { pre: "", dec: 2, suf: "", comma: true }; }
  function fmt(v, f) { var s = Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: f.dec, maximumFractionDigits: f.dec, useGrouping: f.comma }); return (v < 0 ? "−" : "") + f.pre + s + f.suf; }
  function ago(ms) { var s = Math.max(0, Math.round(ms / 1000)); return s < 60 ? s + "s ago" : s < 3600 ? Math.floor(s / 60) + "m " + ("0" + s % 60).slice(-2) + "s ago" : Math.floor(s / 3600) + "h " + ("0" + Math.floor(s % 3600 / 60)).slice(-2) + "m ago"; }
  function hm(t) { return new Date(t).toLocaleTimeString("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "2-digit" }) + " ET"; }

  /* ---------- replay clock: one shared cursor over the last 3 hours of 5-minute bars ---------- */
  function span() { var lo = Infinity, hi = -Infinity;
    [].forEach.call(doc.querySelectorAll(SEL), function (t) { var s = src(keyOf(t)); if (s && s.bars && s.bars.length) { lo = Math.min(lo, s.bars[0][0]); hi = Math.max(hi, s.bars[s.bars.length - 1][0]); } });
    return isFinite(lo) ? [Math.max(lo, hi - 3 * 3600), hi] : null; }
  function stepCursor() { var sp = span(); if (!sp) { cursor = null; return; } if (cursor == null || cursor >= sp[1] || cursor < sp[0]) cursor = sp[0]; else cursor = Math.min(sp[1], cursor + 300); }
  function barAt(bars, c) { if (!bars || !bars.length || c == null) return null; var b = null; for (var i = 0; i < bars.length && bars[i][0] <= c; i++) b = bars[i]; return b; }

  /* ---------- tile dressing ---------- */
  function dress(t) {
    if (!t.querySelector(":scope > .qr-b")) { var b = doc.createElement("span"); b.className = "qr-b"; b.innerHTML = '<i></i><span></span>'; t.appendChild(b); }
    if (!t.querySelector(":scope > .qr-p")) { var p = doc.createElement("i"); p.className = "qr-p"; t.appendChild(p); }
    if (!t.querySelector(":scope > .qr-t")) { var f = doc.createElement("small"); f.className = "qr-t"; t.appendChild(f); }
    t.classList.add("qr-on");
  }
  function badge(t, txt, cls) { var b = t.querySelector(":scope > .qr-b"); if (!b) return; var s = b.querySelector("span"); if (s.textContent !== txt) s.textContent = txt; b.className = "qr-b " + cls; }
  function foot(t, txt) { var f = t.querySelector(":scope > .qr-t"); if (f && f.textContent !== txt) f.textContent = txt; }
  function flash(t, up) { var v = valEl(t); if (!v) return; t.classList.remove("qr-fu", "qr-fd"); void t.offsetWidth; t.classList.add(up ? "qr-fu" : "qr-fd"); clearTimeout(t._qrf); t._qrf = setTimeout(function () { t.classList.remove("qr-fu", "qr-fd"); }, 500); }

  /* replay: write the replayed bar onto the tile (its live text is kept to restore and to read the display format) */
  function applyReplay(t) {
    var k = keyOf(t), s = src(k), v = valEl(t); if (!v) return false;
    var b = s && barAt(s.bars, cursor);
    if (!b) { restore(t); return false; }
    if (!t._qrLive || (v.getAttribute("data-qr") !== "1" && v.textContent !== t._qrLive.txt)) t._qrLive = { txt: v.textContent, d: (t.querySelector(".dk-d, .pp-d") || {}).innerHTML, p: (t.querySelector(".pp-p") || {}).innerHTML };
    var f = fmtOf(t._qrLive.txt), live = num(t._qrLive.txt), lastBar = s.bars[s.bars.length - 1][1];
    var sc = live > 0 && lastBar > 0 ? Math.pow(10, Math.round(Math.log10(live / lastBar))) : 1;   /* units the tile shows (¢/bu bars on a $/bu tile) */
    var val = b[1] * sc, txt = fmt(val, f);
    if (v.textContent !== txt) { v.textContent = txt; v.setAttribute("data-qr", "1"); }
    var prev = s.prev != null ? +s.prev * (GR[k] ? 1 : sc) : null;
    if (GR[k] && prev != null && live > 0 && Math.abs(prev / live - 1) > 0.5) prev *= Math.pow(10, Math.round(Math.log10(live / prev)));
    var dEl = t.querySelector(".dk-d, .pp-d"), pEl = t.querySelector(".pp-p");
    if (dEl && prev) { var pc = (val / prev - 1) * 100, h = (pc > 0 ? "▲ +" : pc < 0 ? "▼ −" : "") + Math.abs(pc).toFixed(2) + "%";
      if (dEl.textContent !== h) { dEl.textContent = h; dEl.classList.toggle("up", pc > 0); dEl.classList.toggle("dn", pc < 0); } if (pEl && pEl.textContent) pEl.textContent = ""; }
    foot(t, "Replay " + hm(b[0] * 1000) + (s.lab ? " · " + s.lab : "")); t.classList.add("qr-rp");
    if (dEl) dEl.title = "Change of the replayed bar against the previous close";
    return true;
  }
  function restore(t) { t.classList.remove("qr-rp"); var v = valEl(t); if (!v || v.getAttribute("data-qr") !== "1" || !t._qrLive) return; v.textContent = t._qrLive.txt; v.removeAttribute("data-qr");
    var dEl = t.querySelector(".dk-d, .pp-d"), pEl = t.querySelector(".pp-p"); if (dEl && t._qrLive.d != null) dEl.innerHTML = t._qrLive.d; if (pEl && t._qrLive.p != null) pEl.innerHTML = t._qrLive.p; }

  /* settled tile (owner, Dec 5): its market is closed and the closing print is in (the quote's time is at or after the close,
     or 45 min have passed for the delayed feed to catch up). A settled tile shows CLOSED and no 5 s bar; when every tile on
     screen is settled the cycle stops polling, and it starts again by itself when a market opens. */
  var LC = {};
  function lastClose(ty, now) { var c = LC[ty]; if (c && now - c.at < 60000) return c.v; var t = now - 300000, v = null;
    for (var i = 0; i < 1300; i++, t -= 300000) if (MKT[ty](t)) { v = t + 300000; break; }
    LC[ty] = { at: now, v: v }; return v; }
  function settled(t, now) {
    var e = t.querySelector("[data-dkts]"), stE = t.querySelector("[data-ppst]"), ty = e ? e.getAttribute("data-dkty") : stE ? stE.getAttribute("data-ppst") : "";
    if (e && e.getAttribute("data-dkfk") === "daily") return true;
    if (!ty || !root.MKT || !MKT[ty]) return false;
    if (MKT[ty](now)) return false;
    var lc = lastClose(ty, now); if (!lc) return true;
    var ts = e ? +e.getAttribute("data-dkts") : NaN;
    return (isFinite(ts) && ts >= lc - 20 * 60000) || now - lc > 45 * 60000;
  }
  var allSettled = false;
  /* one pass over every quote tile on screen: dress it, write replay values or live footers, flash real changes */
  function pass() {
    var all = [].filter.call(doc.querySelectorAll(SEL), function (t) { return t.offsetParent !== null; });   /* all layout reads first, then writes */
    var now = Date.now(), nOpen = 0;
    all.forEach(function (t) {
      dress(t);
      var cl = S.mode === "live" && settled(t, now); if (!cl) nOpen++;
      t.classList.toggle("qr-cl", !!cl);
      var k = keyOf(t), v = valEl(t);
      if (S.mode === "replay") { var ok = applyReplay(t); badge(t, ok ? (S.play ? "REPLAY" : "PAUSED · REPLAY") : (S.play ? dlTxt(t, now) : "PAUSED"), ok ? (S.play ? "rp" : "ps") : (S.play ? "dl" : "ps"));
        if (!ok) liveFoot(t, k); }
      else { restore(t); var fk = feedKind(t, k);
        if (fk === "daily") badge(t, "DAILY CLOSE", "cl"); else if (cl) badge(t, "CLOSED", "cl");
        else badge(t, !S.play ? "PAUSED" : fk === "live" ? "LIVE" : dlTxt(t, now), !S.play ? "ps" : fk === "live" ? "lv" : "dl"); liveFoot(t, k); }
      if (v) { var hostEl = t.parentNode && t.parentNode.closest("[id]"), id = k + "|" + (hostEl ? hostEl.id : ""), n = num(v.textContent), p = last[id];
        if (p != null && isFinite(n) && n !== p) flash(t, n > p); if (isFinite(n)) last[id] = n; }
    });
    allSettled = S.mode === "live" && all.length > 0 && nOpen === 0;
  }
  function liveFoot(t) { foot(t, ""); }
  /* the badge says how old the market data is, not how often the page refreshes (owner, Dec 17 2026 review: "DELAYED · 5s" next to
     "21m delay" was confusing) */
  function dlTxt(t, now) { var e = t.querySelector("[data-dkts]"), ts = e ? +e.getAttribute("data-dkts") : NaN, m = isFinite(ts) ? Math.round((now - ts) / 60000) : null;
    if (m != null && m >= 720) return "LAST " + new Date(ts).toLocaleDateString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric" }).toUpperCase();   /* older than 12 h: the date it is from */
    return m != null && m >= 1 ? "DELAYED " + (m >= 60 ? Math.floor(m / 60) + "h " + (m % 60) + "m" : m + "m") : "DELAYED"; }
  /* what actually feeds the tile (owner, Dec 15 2026: "every label has proper updated"): USD/CAD ticks in the browser
     (live while fresh); daily-close tiles say so; everything else is a delayed server quote */
  function feedKind(t, k) {
    var e = t.querySelector("[data-dkfk]"), fk = e ? e.getAttribute("data-dkfk") : "";
    if (fk === "daily") return "daily";
    if (fk === "tick") return "live";   /* a tile running on fresh stream ticks */
    if (k === "usdcad" || fk === "fxlive") { try { if (root.DESK_LIVE && DESK_LIVE.fxLive && DESK_LIVE.fxLive().live) return "live"; } catch (x) {} }
    return "delayed";
  }   /* owner, Dec 2: no "Updated …" line on the tiles; each tile keeps its own "h:mm ET (Xm delay)" line */

  /* ---------- the 5 s cycle ---------- */
  function tick() {
    t0 = Date.now(); progress(true);
    if (S.mode === "replay") stepCursor();
    else {   /* re-check the real feeds now; each throttles itself and only a changed file is downloaded */
      try { if (root.DESK_LIVE && DESK_LIVE.pollLive) DESK_LIVE.pollLive(); } catch (e) {}
      try { if (root.WORLD && WORLD.poll) WORLD.poll(); } catch (e) {}
    }
    pass();
    if (allSettled) stop();   /* every market on screen has closed and printed its close: nothing left to re-check */
  }
  function start() { stop(); if (!S.play || doc.hidden) return; t0 = Date.now(); timer = setInterval(tick, STEP); }
  function stop() { if (timer) { clearInterval(timer); timer = null; } }
  /* the 2 px bar: one CSS animation per 5 s cycle (Dec 11 2026 — it was a CSS variable rewritten 10× a second, restyling every
     tile on the page each time). States: running (animates 0→1 over the cycle), paused (full), idle (empty). */
  var lastPS = "";
  function progress(restart) {
    var st = S.play && timer ? "run" : S.play ? "idle" : "paused", R = doc.documentElement;
    if (st === lastPS && !restart) return; lastPS = st;
    R.classList.remove("qr-run", "qr-paused"); if (st === "run") { void R.offsetWidth; R.classList.add("qr-run"); } else if (st === "paused") R.classList.add("qr-paused");
  }

  /* ---------- controls (header) ---------- */
  function ctrl() {
    var h = doc.getElementById("qr-ctl"); if (!h) { h = doc.createElement("div"); h.id = "qr-ctl"; h.setAttribute("role", "group"); h.setAttribute("aria-label", "Quote cycle");
      var host = doc.querySelector("#app-hd .ah-tools") || doc.querySelector("#app-hd") || doc.body, clk = doc.getElementById("ah-clock"); if (clk && clk.parentNode) clk.parentNode.insertBefore(h, clk.nextSibling); else host.appendChild(h); }
    var idle = S.mode === "live" && allSettled;
    var html = '<button type="button" class="u-no qr-pp" data-qrpp aria-pressed="' + S.play + '" title="' + (idle ? "Markets on screen are closed and their closing prices are in — refresh stopped until a market opens" : S.play ? "Pause the 5-second cycle" : "Resume the 5-second cycle") + '">' + (idle ? "■" : S.play ? "❚❚" : "▶") + "</button>" +
      '<button type="button" class="u-no" data-qrm="live" aria-pressed="' + (S.mode === "live") + '" title="Current delayed quotes, re-checked every 5 seconds">Live</button>' +
      '<button type="button" class="u-no" data-qrm="replay" aria-pressed="' + (S.mode === "replay") + '" title="Step through the real 5-minute bars of the last 3 hours, one bar every 5 seconds">Replay 3h</button>';
    if (h._h !== html) { h.innerHTML = html; h._h = html; }
  }
  doc.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("[data-qrpp],[data-qrm]"); if (!b) return;
    if (b.hasAttribute("data-qrpp")) S.play = !S.play; else { S.mode = b.getAttribute("data-qrm"); cursor = null; if (S.mode === "replay") stepCursor(); }
    save(); ctrl(); start(); pass(); progress();
  });

  /* tiles are redrawn by their pages every few seconds: dress (and re-apply a replayed value) before the browser paints */
  var pend = false;
  var burst = 0;   /* passes before the next frame; a page that keeps redrawing falls back to one pass per frame */
  /* only a redrawn quote tile needs a pass — not the badge, bar and footer this module writes into the tiles itself
     (Dec 11 2026: those writes re-triggered the observer, which ran pass() again — a loop at frame rate) */
  function mine(n) { return n && n.nodeType === 1 && /(^| )qr-/.test(n.className || ""); }
  function relevant(recs) { for (var i = 0; i < recs.length; i++) { var r = recs[i], t = r.target;
      if (t.nodeType === 1 && (mine(t) || (t.closest && t.closest(".qr-b,.qr-t")))) continue;
      for (var j = 0; j < r.addedNodes.length; j++) { var a = r.addedNodes[j]; if (a.nodeType === 1 && !mine(a) && (a.matches && (a.matches(SEL) || a.querySelector(SEL) || (t.closest && t.closest(SEL))))) return true; }
      if (r.addedNodes.length && t.closest && t.closest(SEL)) return true; }
    return false; }
  var MO = root.MutationObserver ? new MutationObserver(function (recs) { if (pend || !relevant(recs)) return; pend = true;
      var run = function () { pend = false; try { pass(); } catch (e) {} if (MO) MO.takeRecords(); };
      if (++burst > 4) requestAnimationFrame(function () { burst = 0; run(); }); else Promise.resolve().then(run); }) : null;
  if (MO) MO.observe(doc.body, { childList: true, subtree: true });
  doc.addEventListener("visibilitychange", function () { if (doc.hidden) stop(); else start(); });
  root.addEventListener("pagehide", stop);
  setInterval(function () { burst = 0; progress(); }, 1000);
  setInterval(function () { if (S.mode !== "live") return; pass(); if (S.play && !timer && !doc.hidden && !allSettled) start(); ctrl(); }, 1000);   /* resumes when a market opens */   /* "Updated Xs ago" counts up between cycles */
  ctrl(); start(); setTimeout(function () { if (S.mode === "replay") stepCursor(); pass(); }, 800);
  root.QREPLAY = { state: function () { return { mode: S.mode, play: S.play, cursor: cursor, timer: !!timer }; }, start: start, stop: stop };
})(window);

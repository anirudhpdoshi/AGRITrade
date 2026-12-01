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
    breakouts: '<path d="M13 2 4 14h7l-1 8 9-12h-7l1-8z"/>', health: '<path d="M3 12h4l3-8 4 16 3-8h4"/>'
  };
  IC.intel2 = IC.intel;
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
  var GNAME = { grains: "Grains & Oilseeds", fx: "USD/CAD", usm: "US Earnings", aidebt: "AI Debt", health: "System" };

  /* ---------- header ---------- */
  var hd = doc.createElement("header"); hd.id = "app-hd"; hd.setAttribute("role", "banner");
  hd.innerHTML = '<a class="ah-brand" href="#" aria-label="AGRITrade home"><svg viewBox="0 0 40 40" width="34" height="34" aria-hidden="true"><path d="M20 36V14" stroke="#3fb97f" stroke-width="2.4" stroke-linecap="round"/>' +
    '<g fill="#3fb97f"><path d="M20 14c0-5 3-9 7-10 0 5-3 9-7 10zM20 14c0-5-3-9-7-10 0 5 3 9 7 10z"/></g><g fill="#e8b74a"><path d="M20 22c0-4 3-7 7-8 0 4-3 7-7 8zM20 22c0-4-3-7-7-8 0 4 3 7 7 8zM20 30c0-4 3-7 7-8 0 4-3 7-7 8zM20 30c0-4-3-7-7-8 0 4 3 7 7 8z"/></g></svg>' +
    '<span class="ah-n"><b>AGRI</b><i>Trade</i><small>Grain &amp; USD/CAD desk</small></span></a>' +
    '<div class="ah-ws" id="ah-ws"></div><div class="ah-r" id="ah-r"><span class="ah-clock" id="ah-clock"><u></u><span></span></span></div>';
  function clock() {
    var c = doc.getElementById("ah-clock"); if (!c) return; var n = new Date();
    c.querySelector("span").textContent = n.toLocaleTimeString("en-US", { timeZone: "America/Toronto", hour: "numeric", minute: "2-digit" }) + " ET  |  " + n.toLocaleDateString("en-US", { timeZone: "America/Toronto", month: "short", day: "numeric", year: "numeric" });
    var open = root.MKT && MKT.grain ? !!MKT.grain() : null; c.classList.toggle("off", open === false); c.title = open === false ? "CBOT grains closed — tiles show the last session" : "Eastern Time";
  }

  /* ---------- hero cards ---------- */
  var hero = doc.createElement("div"); hero.id = "pb-hero"; hero.setAttribute("aria-label", "Key markets");
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function spark(k, up) {
    var P = root.PRICE_CHART && PRICE_CHART.spark ? PRICE_CHART.spark(k, 30) : null; if (!P || P.length < 3) return "";
    var lo = Math.min.apply(null, P), hi = Math.max.apply(null, P), W = 116, H = 46, r = hi - lo || 1;
    var pts = P.map(function (v, i) { return (i / (P.length - 1) * W).toFixed(1) + "," + (4 + (hi - v) / r * (H - 8)).toFixed(1); });
    var c = up == null ? "#9aa7b4" : up ? "#34d27b" : "#ff5a5a", id = "hg" + k;
    return '<svg class="ph-sp" viewBox="0 0 ' + W + " " + H + '" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="' + id + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + c + '" stop-opacity=".35"/><stop offset="1" stop-color="' + c + '" stop-opacity="0"/></linearGradient></defs>' +
      '<polygon points="0,' + H + " " + pts.join(" ") + " " + W + "," + H + '" fill="url(#' + id + ')"/><polyline points="' + pts.join(" ") + '" fill="none" stroke="' + c + '" stroke-width="1.8" vector-effect="non-scaling-stroke" stroke-linejoin="round"/></svg>';
  }
  var lastH = "";
  function paintHero() {
    var B = doc.getElementById("pulse-bar"); if (!B) return;
    if (hero.parentNode !== B.parentNode || hero.nextSibling !== B) B.parentNode.insertBefore(hero, B);
    var h = HERO.map(function (q) {
      var t = B.querySelector('.pb-t[data-pc="' + q[0] + '"]'); if (!t) return "";
      var nm = (t.querySelector("span") || {}).textContent || q[1], mo = (nm.match(/[A-Z][a-z]{2} '\d\d/) || [""])[0];
      var v = (t.querySelector("b") || {}).textContent || "", ab = (t.querySelector("i") || {}).textContent || "", pc = (t.querySelector(".pb-pc") || {}).textContent || "";
      var up = t.classList.contains("up") ? true : t.classList.contains("dn") ? false : null, old = t.classList.contains("pb-old"), sel = t.classList.contains("sel");
      ab = ab.replace(/^[▲▼]\s*/, "").trim(); var line = ab && pc ? ab + " (" + pc + ")" : ab || pc;
      return '<button type="button" class="ph-c ' + (up == null ? "flat" : up ? "up" : "dn") + (old ? " old" : "") + (sel ? " sel" : "") + '" data-hk="' + q[0] + '" title="' + esc(t.getAttribute("title") || q[1]) + '">' +
        '<span class="ph-in"><span class="ph-i">' + (HI[q[0]] || "") + '</span><span class="ph-t"><span class="ph-n">' + esc(q[1]) + (mo ? " <small>" + esc(mo) + "</small>" : "") + (old ? ' <em class="ph-old">' + esc((t.getAttribute("data-last") || "last session").replace(/^LAST · /, "Last · ")) + "</em>" : "") + "</span>" +
        '<b class="ph-v">' + esc(v) + '</b><span class="ph-d">' + (up == null ? "" : up ? "▲ " : "▼ ") + esc(line) + "</span></span>" + spark(q[0], up) + "</span></button>";
    }).join("");
    if (h !== lastH) { hero.innerHTML = h; lastH = h; }
  }
  hero.addEventListener("click", function (e) {
    var c = e.target.closest(".ph-c"); if (!c) return;
    var t = doc.querySelector('#pulse-bar .pb-t[data-pc="' + c.getAttribute("data-hk") + '"]'); if (t) t.click();   /* same action as the band tile: select + open its chart */
  });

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
  setInterval(clock, 15000);
  var ht = 0; new MutationObserver(function () { clearTimeout(ht); ht = setTimeout(function () { placeSn(); paintHero(); }, 120); }).observe(doc.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] });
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
  setInterval(tagButtons, 1500);
  root.SHELL = { settle: settle, hero: paintHero, tag: tagButtons };
})(window);

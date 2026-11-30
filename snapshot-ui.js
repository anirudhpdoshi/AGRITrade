/* snapshot-ui.js — Intelligence › Desk snapshot (owner, Nov 30 2026): the desk writes its own market note, live.
   Like a desk's pre-open / midday / close note, built only from what the desk holds right now:
     prices   corn / soybeans / wheat front months vs the prior settlement, in cents, and whether the move is inside its
              normal one-day band (1σ of the last 30 daily settlement changes); WTI / Brent / USD/CAD from the band tiles
     why      for each grain, the best-supported driver of today's move from the cue engine (cues.json) — or none
     stories  today's headlines from the top sources, grouped by driver (China, Black Sea, tenders, energy, weather …),
              each with outlet and ET time; agency numbers (EIA, USDA) first, tagged DATA
   Wording is rule-based; nothing is summarised beyond the headline the outlet wrote, and nothing is invented. */
(function (root) {
  var doc = root.document; if (!doc) return;
  var G3 = [["corn", "Corn"], ["soybeans", "Soybeans"], ["wheat", "Wheat"]];
  var SHORT = { china: "China buying", tender: "import tenders", exports: "export sales", usda: "USDA", samerica: "South America", weather: "weather", biofuel: "biofuel policy", energy: "crude",
    dollar: "the dollar", blacksea: "Black Sea", funds: "fund flows", trade: "trade policy", crush: "crush demand", harvest: "harvest pace", logistics: "logistics", macro: "macro", metals: "metals", gas: "gas" };
  var MON = { F: "Jan", G: "Feb", H: "Mar", J: "Apr", K: "May", M: "Jun", N: "Jul", Q: "Aug", U: "Sep", V: "Oct", X: "Nov", Z: "Dec" };
  function esc(s) { return DeskCore.esc(s); }
  function et(iso, withDay) { var x = new Date(iso); return isNaN(x) ? "" : x.toLocaleString("en-US", Object.assign({ timeZone: "America/Toronto", hour: "numeric", minute: "2-digit" }, withDay ? { weekday: "short" } : {})) + " ET"; }
  function cents(v) {   /* CBOT quotes trade in quarter cents: −3, +3/4, +22-1/4 */
    var a = Math.abs(v) * 100, w = Math.floor(a + 1e-6), f = Math.round((a - w) * 4), s = v > 0 ? "+" : v < 0 ? "−" : "±";
    if (f === 4) { w++; f = 0; } var fr = ["", "1/4", "1/2", "3/4"][f];
    return s + (w ? w + (fr ? "-" + fr : "") : fr || "0") + "¢";
  }
  function px(v) { return "$" + Number(v).toFixed(4).replace(/(\.\d\d)00$/, "$1").replace(/(\.\d\d\d)0$/, "$1"); }
  function mon(c) { var m = /([FGHJKMNQUVXZ])(\d{2})$/.exec(c || ""); return m ? MON[m[1]] : ""; }
  function session() {
    var e = new Date(new Date().toLocaleString("en-US", { timeZone: "America/Toronto" })), h = e.getHours() + e.getMinutes() / 60, dw = e.getDay(), open = root.MKT && MKT.grain ? MKT.grain() : null;
    if (dw === 0 || dw === 6) return ["Weekend", "last session's settlement"];
    if (open === false && h >= 14.34) return ["Close", "the day session ended 2:20 PM ET"];
    if (h < 9.5) return ["Pre-open", "overnight trade; the day session opens 9:30 AM ET"];
    if (h < 14.34) return ["Midday", "the day session closes 2:20 PM ET"];
    return ["Close", "the day session ended 2:20 PM ET"];
  }
  function grainRow(k) {
    var g = root.DATA && DATA.grains && DATA.grains[k], f = g && g.fan; if (!f) return null;
    var last = f.intraday && isFinite(+f.intraday[0]) ? +f.intraday[0] : +f.anchor, prev = +f.anchor, ch = last - prev, sig = +f.sig, z = sig ? ch / sig : null;
    var C = root.CUES, dir = ch >= 0 ? "up" : "down", W = C && C.why && C.why[k] && C.why[k][dir] || [], h = W.length ? C.heads[W[0]] : null, dv = null;
    if (h) { var DM = {}; (C.drivers || []).forEach(function (d) { DM[d.id] = d.markets; }); dv = (h.drivers || []).filter(function (d) { return (DM[d] || []).indexOf(k) >= 0; })[0] || null; }
    return { k: k, c: f.front || (g.roll && g.roll[0] && g.roll[0].contract), last: last, prev: prev, ch: ch, sig: sig, z: z, sd: f.settle_date || (g.roll && g.roll[0] && g.roll[0].settle_date), why: h, dv: dv, at: f.intraday && f.intraday[1] };
  }
  function phrase(r, nm) {
    var big = r.z != null && Math.abs(r.z) >= 0.25;
    return nm.toLowerCase() + (big ? " " + cents(r.ch) + (r.dv && SHORT[r.dv] ? " on " + SHORT[r.dv] : "") : " holds");
  }
  function tile(id) { var t = doc.querySelector('#pulse-bar [data-pc="' + id + '"]'); if (!t) return null; var b = t.querySelector("b"), p = t.querySelector(".pb-pc"); return { v: b ? b.textContent : "", p: p ? p.textContent : "", up: t.classList.contains("up"), dn: t.classList.contains("dn") }; }
  function themes() {
    var C = root.CUES; if (!C || !C.heads) return [];
    var since = Date.parse(C.pre_since || "") || Date.now() - 30 * 3600e3, AG = { corn: 1, soybeans: 1, soymeal: 1, soyoil: 1, wheat: 1, wti: 1, brent: 1 }, L = {};
    (C.drivers || []).forEach(function (d) { L[d.id] = d.label; });
    var by = {};
    C.heads.forEach(function (h) {
      if (Date.parse(h.ts) < since) return;
      if (!(h.markets || []).some(function (m) { return AG[m]; }) && !h.data) return;
      var d = h.data ? "data" : (h.drivers || []).filter(function (x) { return x !== "funds" && x !== "macro"; })[0] || (h.drivers || [])[0] || "other";
      (by[d] = by[d] || []).push(h);
    });
    var order = ["data", "china", "tender", "blacksea", "exports", "energy", "weather", "samerica", "biofuel", "trade", "usda", "crush", "harvest", "logistics", "dollar", "funds", "macro", "gas", "other"];
    return Object.keys(by).sort(function (a, b) { return (order.indexOf(a) < 0 ? 99 : order.indexOf(a)) - (order.indexOf(b) < 0 ? 99 : order.indexOf(b)); })
      .map(function (d) { var H = by[d].sort(function (a, b) { return a.ts < b.ts ? 1 : -1; }); return { id: d, label: d === "data" ? "Agency numbers" : d === "other" ? "Other grain news" : L[d] || d, H: H }; });
  }
  function html() {
    var R = G3.map(function (g) { return grainRow(g[0]); }); if (!R[0] && !R[1] && !R[2]) return '<div class="tile wide"><div class="note">Loading the desk snapshot…</div></div>';
    var S = session(), byZ = G3.map(function (g, i) { return [g, R[i]]; }).filter(function (x) { return x[1]; }).sort(function (a, b) { return Math.abs(b[1].z || 0) - Math.abs(a[1].z || 0); });
    var head = byZ.map(function (x, i) { var p = phrase(x[1], x[0][1]); return i ? p : p.charAt(0).toUpperCase() + p.slice(1); }).join(", ");
    var C = root.CUES, upd = C && C.updated_at ? et(C.updated_at) : "";
    var cards = G3.map(function (g, i) { var r = R[i]; if (!r) return "";
      return '<div class="sn-card ' + (r.ch > 0 ? "up" : r.ch < 0 ? "dn" : "") + '"><span>' + g[1] + " " + mon(r.c) + "</span><b>" + px(r.last) + "</b><em>" + cents(r.ch) + "</em>" +
        '<small>' + (r.sig ? (Math.abs(r.z) <= 1 ? "inside" : "outside") + " its ±" + cents(r.sig).slice(1) + " one-day band" : "") + "</small></div>"; }).join("");
    var prices = G3.map(function (g, i) { var r = R[i]; if (!r) return "";
      var txt = mon(r.c) + " " + g[1].toLowerCase() + " is " + px(r.last) + ", " + (r.ch > 0 ? "up " : r.ch < 0 ? "down " : "unchanged") + (r.ch ? cents(Math.abs(r.ch)).slice(1) : "") + " from the " + px(r.prev) + " settle" +
        (r.sig ? " — " + (Math.abs(r.z) <= 1 ? "inside" : "outside") + " its normal one-day move of about " + cents(r.sig).slice(1) + (Math.abs(r.z) > 1 ? " (" + Math.abs(r.z).toFixed(1) + "σ)" : "") : "") + ".";
      if (r.why && Math.abs(r.z || 0) >= 0.25) txt += ' Best-matched cue: <a href="' + (root.safeUrl ? safeUrl(r.why.url) : "#") + '" target="_blank" rel="noopener">' + esc(r.why.title) + "</a> <span class=\"note\">" + (r.why.data ? "" : esc(r.why.outlet) + ", ") + et(r.why.ts) + "</span>";
      else if (Math.abs(r.z || 0) >= 0.25) txt += " No fundamental cause reported yet in the top sources.";
      return "<p>" + txt.charAt(0).toUpperCase() + txt.slice(1) + "</p>"; }).join("");
    var en = ["wti", "brent", "usdcad", "dxy"].map(function (id) { var t = tile(id); return t ? '<span class="' + (t.up ? "up" : t.dn ? "dn" : "") + '"><b>' + { wti: "WTI", brent: "Brent", usdcad: "USD/CAD", dxy: "DXY" }[id] + "</b> " + esc(t.v) + " " + esc(t.p) + "</span>" : ""; }).join("");
    var T = themes();
    var stories = T.map(function (t) {
      return '<div class="sn-th"><h3>' + esc(t.label) + ' <small>' + t.H.length + " item" + (t.H.length > 1 ? "s" : "") + "</small></h3><ul>" + t.H.slice(0, 5).map(function (h) {
        return '<li>' + (h.data ? '<span class="sn-dt">DATA</span> ' : "") + '<a href="' + (root.safeUrl ? safeUrl(h.url) : "#") + '" target="_blank" rel="noopener">' + esc(h.title) + '</a> <span class="note">' + (h.data ? "" : esc(h.outlet) + ", ") + et(h.ts, true) + "</span></li>"; }).join("") + "</ul></div>"; }).join("");
    return '<div class="tile wide sn"><div class="sn-hd"><div class="sn-k">' + S[0] + " snapshot · " + new Date().toLocaleDateString("en-US", { timeZone: "America/Toronto", weekday: "short", month: "short", day: "numeric" }) + " · " + S[1] + '</div><div class="sn-h" role="heading" aria-level="2">' + esc(head) + "</div></div>" +
      '<div class="sn-cards">' + cards + "</div>" + (en ? '<div class="sn-en">' + en + "</div>" : "") +
      '<div class="sn-sec"><h3>Prices</h3>' + prices + "</div>" +
      (stories ? '<div class="sn-sec"><h3>Today\'s stories by driver <small>since the ' + (C && C.pre_since ? et(C.pre_since, true) : "last") + " settlement · top sources</small></h3>" + stories + "</div>" : "") +
      '<div class="note sn-src">Built live from the desk: grain prices are the front contracts (delayed quote vs prior settlement), the band is 1σ of the last 30 daily settlement changes, stories are headlines as the outlets wrote them, grouped by keyword-tagged driver (inference). Cue engine updated ' + upd + ".</div></div>";
  }
  function paint() { var B = doc.getElementById("itBody"), P = doc.getElementById("panel-intel"); if (!B || !P || !P.classList.contains("it-on-snap")) return; var h = html(); if (B._sn !== h) { B.innerHTML = h; B._sn = h; } }
  root.addEventListener("cues:update", paint); setInterval(paint, 30000);
  var css = doc.createElement("style");
  css.textContent = ".sn-hd{margin:-2px 0 12px}.sn-k{font-size:12px;color:var(--faint)}.sn .sn-h{text-align:left!important;font:600 22px/1.25 'IBM Plex Sans',sans-serif!important;color:var(--ink)!important;letter-spacing:-.01em!important;text-transform:none!important;border:0!important;padding:0!important;margin:4px 0 0!important}" +
    ".sn-cards{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin-bottom:10px}@media(max-width:700px){.sn-cards{grid-template-columns:1fr}}.sn-card{padding:12px 14px;border-radius:11px;border:1px solid rgba(255,255,255,.07);background:rgba(255,255,255,.02);display:flex;flex-direction:column;gap:2px}" +
    ".sn-card.up{background:linear-gradient(160deg,rgba(116,201,156,.14),rgba(116,201,156,.02));border-color:rgba(116,201,156,.3)}.sn-card.dn{background:linear-gradient(160deg,rgba(236,143,136,.14),rgba(236,143,136,.02));border-color:rgba(236,143,136,.3)}" +
    ".sn-card span{font-size:12.5px;color:var(--muted)}.sn-card b{font:600 30px/1.1 'IBM Plex Mono',monospace;color:var(--ink)}.sn-card em{font:600 14px 'IBM Plex Mono',monospace;font-style:normal}.sn-card.up em{color:var(--green)}.sn-card.dn em{color:var(--red)}.sn-card small{font-size:11.5px;color:var(--faint)}" +
    ".sn-en{display:flex;flex-wrap:wrap;gap:6px 16px;font-size:12.5px;color:var(--muted);margin:0 0 6px}.sn-en span.up{color:var(--green)}.sn-en span.dn{color:var(--red)}.sn-en b{color:var(--ink)}" +
    ".sn-sec{margin-top:14px}.sn-sec>h3{font:600 12px 'IBM Plex Sans',sans-serif;color:#cdb07a;margin:0 0 6px}.sn-sec>h3 small{font-weight:400;color:var(--faint)}.sn-sec p{font-size:13.5px;line-height:1.55;margin:0 0 8px;max-width:78ch}.sn-sec p a{color:var(--ink)}" +
    ".sn-th{border-left:2px solid rgba(110,210,235,.35);padding:2px 0 2px 12px;margin:10px 0}.sn-th h3{font:600 13.5px 'IBM Plex Sans',sans-serif;margin:0 0 4px;color:var(--ink)}.sn-th h3 small{font-weight:400;color:var(--faint);font-size:11.5px}.sn-th ul{margin:0;padding-left:16px}.sn-th li{font-size:13px;line-height:1.5;margin:2px 0}.sn-th a{color:var(--ink)}" +
    ".sn-dt{font:600 9px 'IBM Plex Mono',monospace;color:#6ed2eb;border:1px solid rgba(110,210,235,.35);border-radius:3px;padding:0 3px}.sn-src{margin-top:12px;font-size:11.5px}";
  doc.head.appendChild(css);
  root.SNAPSHOT_UI = { html: html, paint: paint };
})(typeof window !== "undefined" ? window : this);

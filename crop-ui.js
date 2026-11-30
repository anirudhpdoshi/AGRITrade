/* crop-ui.js — Intelligence › Crop progress (owner, Nov 30 2026): the USDA NASS weekly Crop Progress report, tracked.
   Data: crop.json on the `crop` branch (scripts/crop.py — the report's own national rows, archived per release).
   Shows, per crop: condition (good/excellent, change on the week and on the year, poor/very poor), the planting /
   development / harvest stages against last week, last year and the 5-year average, the season's condition path vs last
   year, and a rule-based market read (labelled inference). No trade-estimate numbers: those are not public data. */
(function (root) {
  var doc = root.document; if (!doc) return;
  var REPO = (root.LIVE_CONFIG && root.LIVE_CONFIG.liveRepo) || "anirudhpdoshi/AGRITrade";
  var API = "https://api.github.com/repos/" + REPO + "/contents/crop.json?ref=crop", RAW = "https://raw.githubusercontent.com/" + REPO + "/crop/crop.json";
  var D = null, ORDER = ["corn", "soybeans", "winter_wheat", "spring_wheat"], NM = { corn: "Corn", soybeans: "Soybeans", winter_wheat: "Winter wheat", spring_wheat: "Spring wheat" };
  function esc(s) { return DeskCore.esc(s); }
  function dt(d, y) { var x = new Date(d + "T12:00:00Z"); return isNaN(x) ? d : x.toLocaleDateString("en-US", { timeZone: "UTC", month: "short", day: "numeric", year: y ? "numeric" : undefined }); }
  function sg(v) { return v == null ? "" : (v > 0 ? "+" : v < 0 ? "−" : "±") + Math.abs(v); }
  function cls(v, inv) { return v == null || v === 0 ? "" : (v > 0) !== !!inv ? "up" : "dn"; }

  function lastProg(R, c) { for (var i = R.length - 1; i >= 0; i--) if (R[i].prog[c] && Object.keys(R[i].prog[c]).length) return R[i]; return null; }
  var ST = ["planted", "emerged", "headed", "jointed", "silking", "blooming", "setting pods", "dough", "dented", "coloring", "dropping leaves", "mature", "harvested"];
  function mainStage(P) { var k = Object.keys(P || {}); if (!k.length) return null; k.sort(function (a, b) { return ST.indexOf(a) - ST.indexOf(b); }); var s = k[k.length - 1]; return [s, P[s]]; }
  function lastCond(R, c) { for (var i = R.length - 1; i >= 0; i--) if (R[i].cond[c]) return R[i]; return null; }
  function spark(R, c) {
    var yr = (R[R.length - 1] || {}).released ? R[R.length - 1].released.slice(0, 4) : "";
    var P = R.filter(function (r) { return r.cond[c] && r.released.slice(0, 4) === yr; }); if (P.length < 3) return "";
    var W = 260, H = 70, lo = 100, hi = 0;
    P.forEach(function (r) { [r.cond[c].ge, r.cond[c].ge_yr].forEach(function (v) { if (v != null) { lo = Math.min(lo, v); hi = Math.max(hi, v); } }); });
    lo = Math.floor(lo / 5) * 5 - 2; hi = Math.ceil(hi / 5) * 5 + 2;
    var x = function (i) { return 6 + i * (W - 12) / (P.length - 1); }, y = function (v) { return H - 14 - (v - lo) / (hi - lo) * (H - 22); };
    var line = function (k, col, dash) { var pts = P.map(function (r, i) { var v = r.cond[c][k]; return v == null ? null : x(i).toFixed(1) + "," + y(v).toFixed(1); }).filter(Boolean); return pts.length > 1 ? '<polyline fill="none" stroke="' + col + '" stroke-width="' + (dash ? 1.2 : 1.8) + '"' + (dash ? ' stroke-dasharray="3 3"' : "") + ' points="' + pts.join(" ") + '"/>' : ""; };
    return '<svg class="cp-sp" viewBox="0 0 ' + W + " " + H + '" preserveAspectRatio="none" role="img" aria-label="' + NM[c] + ' good/excellent by week, ' + yr + ' vs previous year">' + line("ge_yr", "rgba(214,222,235,.45)", 1) + line("ge", "#6ed2eb") +
      '<text x="6" y="' + (H - 2) + '">' + dt(P[0].week) + '</text><text x="' + (W - 6) + '" y="' + (H - 2) + '" text-anchor="end">' + dt(P[P.length - 1].week) + "</text></svg>" +
      '<div class="cp-lg"><i class="a"></i>' + yr + ' G/E <i class="b"></i>previous year</div>';
  }
  function card(R, c) {
    var L = R[R.length - 1], cr = lastCond(R, c), C = cr && cr.cond[c], pr = lastProg(R, c), P = (pr && pr.prog[c]) || {}, rd = (L.read || {})[c] || { lean: "neutral", notes: [] };
    if (!C && !Object.keys(P).length) return "";
    var pstale = pr && pr !== L;
    var stale = C && cr !== L;
    var stages = Object.keys(P).map(function (s) { var v = P[s], q = function (x) { return x == null ? '<span class="note">NA</span>' : x + "%"; }; return '<tr><td>' + esc(s.charAt(0).toUpperCase() + s.slice(1)) + "</td><td><b>" + v.tw + "%</b></td><td>" + q(v.lw) + "</td><td>" + q(v.ly) + "</td><td>" + q(v.avg) + '</td><td class="' + cls(v.avg == null ? null : v.tw - v.avg) + '">' + (v.avg == null ? "" : sg(v.tw - v.avg)) + "</td></tr>"; }).join("");
    return '<div class="cp-c"><div class="cp-h"><b>' + NM[c] + '</b><span class="cp-lean ' + (rd.lean === "supportive" ? "up" : rd.lean === "pressure" ? "dn" : "") + '">' + (rd.lean === "supportive" ? "Supportive" : rd.lean === "pressure" ? "Pressure" : "Neutral") + "</span></div>" +
      (C ? '<div class="cp-ge"><b>' + C.ge + '%</b><span>good / excellent' + (stale ? " · last rating, week ended " + dt(cr.week) : "") + '</span></div><div class="cp-ch"><span class="' + cls(C.ge_wk == null ? null : C.ge - C.ge_wk) + '">' + sg(C.ge_wk == null ? null : C.ge - C.ge_wk) + " pts w/w</span>" +
        (C.ge_yr != null ? ' <span class="' + cls(C.ge - C.ge_yr) + '">' + sg(C.ge - C.ge_yr) + " vs last year (" + C.ge_yr + "%)</span>" : "") + ' <span class="note">poor/very poor ' + C.pvp + "%</span></div>" + spark(R, c) : "") +
      (stages ? (pstale ? '<div class="cp-fin">Final stage reading of the season · week ended ' + dt(pr.week) + "</div>" : "") + '<table class="cp-t"><thead><tr><th>Stage</th><th>This wk</th><th>Last wk</th><th>Last yr</th><th>5-yr avg</th><th>vs avg</th></tr></thead><tbody>' + stages + "</tbody></table>" : "") +
      (rd.notes.length ? '<div class="cp-n">' + rd.notes.map(esc).join(" · ") + "</div>" : "") + "</div>";
  }
  function html() {
    if (!D) return '<div class="tile wide"><div class="note">Loading USDA Crop Progress…</div></div>';
    var R = D.reports || []; if (!R.length) return '<div class="tile wide"><div class="note">No Crop Progress report archived yet.</div></div>';
    var L = R[R.length - 1], cards = ORDER.map(function (c) { return card(R, c); }).join("");
    var take = ORDER.filter(function (c) { return L.read && L.read[c] && (L.cond[c] || L.prog[c]); }).map(function (c) { var r = L.read[c]; return "<li><b>" + NM[c] + ":</b> " + (r.lean === "supportive" ? "supportive" : r.lean === "pressure" ? "pressure" : "neutral") + (r.notes.length ? " — " + esc(r.notes.join("; ")) : " — no change large enough to move the read") + "</li>"; }).join("");
    var hist = R.slice(-16).reverse().map(function (r) { return "<tr><td>" + dt(r.week, true) + "</td>" + ORDER.map(function (c) {
      var C = r.cond[c], M = mainStage(r.prog[c]), a = C ? '<span class="cp-ge2">G/E ' + C.ge + '% <small class="' + cls(C.ge_wk == null ? null : C.ge - C.ge_wk) + '">' + sg(C.ge_wk == null ? null : C.ge - C.ge_wk) + "</small></span>" : "",
        b = M ? '<span class="cp-st">' + esc(M[0]) + " " + M[1].tw + "%" + (M[1].avg != null ? ' <small class="' + cls(M[1].tw - M[1].avg) + '">' + sg(M[1].tw - M[1].avg) + " vs avg</small>" : "") + "</span>" : "";
      return "<td>" + (a || b ? a + b : '<span class="note">not reported</span>') + "</td>"; }).join("") + "</tr>"; }).join("");
    return '<div class="tile wide cp"><h2>USDA Crop Progress <span class="h2note">week ended ' + dt(L.week, true) + " · released " + dt(L.released) + ", 4:00 PM ET · " + esc(D.release_rule || "") + "</span></h2>" +
      '<div class="cp-g">' + cards + "</div>" +
      (take ? '<div class="obs-box"><b>MARKET READ · rule-based, not a signal</b><ul>' + take + "</ul></div>" : "") +
      '<h3 class="cp-sub">By week · condition (G/E, change w/w) and the stage under way</h3><div class="note cp-gap">USDA rates corn and soybean condition until harvest is well along (mid-October), then reports harvest progress only; winter wheat is rated from autumn. "Not reported" means USDA did not publish that crop that week.</div><div class="tbl-scroll"><table class="cp-t cp-hist"><thead><tr><th>Week ended</th>' + ORDER.map(function (c) { return "<th>" + NM[c] + "</th>"; }).join("") + "</tr></thead><tbody>" + hist + "</tbody></table></div>" +
      '<div class="note cp-src">Source: <a href="' + (root.safeUrl ? safeUrl(L.url || "https://esmis.nal.usda.gov/publication/crop-progress") : "#") + '" target="_blank" rel="noopener">USDA NASS Crop Progress</a>, national (18-state) rows as published. ' + esc(D.method || "") + " Trade-estimate surveys are not public data and are not shown.</div></div>";
  }
  function paint() { var B = doc.getElementById("itBody"), P = doc.getElementById("panel-intel"); if (!B || !P || !P.classList.contains("it-on-crop")) return; var h = html(); if (B._cp !== h) { B.innerHTML = h; B._cp = h; } }
  function load() {
    fetch(API, { headers: { Accept: "application/vnd.github.raw" }, cache: "no-store" }).then(function (r) { if (!r.ok) throw r.status; return r.json(); })
      .catch(function () { return fetch(RAW + "?t=" + Date.now(), { cache: "no-store" }).then(function (r) { if (!r.ok) throw r.status; return r.json(); }); })
      .then(function (j) { D = j; paint(); }).catch(function () { D = D || { reports: [] }; paint(); });
  }
  var css = doc.createElement("style");
  css.textContent = ".cp-g{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:12px;margin-bottom:12px}.cp-c{border:1px solid rgba(255,255,255,.06);border-radius:10px;padding:12px 14px;background:rgba(255,255,255,.015)}" +
    ".cp-h{display:flex;justify-content:space-between;align-items:center}.cp-h b{font:600 14px 'IBM Plex Sans',sans-serif}.cp-lean{font:600 10px 'IBM Plex Mono',monospace;letter-spacing:.08em;text-transform:uppercase;padding:2px 7px;border-radius:5px;border:1px solid rgba(255,255,255,.12);color:var(--muted)}" +
    ".cp-lean.up{color:var(--green);border-color:rgba(116,201,156,.4)}.cp-lean.dn{color:var(--red);border-color:rgba(236,143,136,.4)}.cp-ge{margin-top:8px}.cp-ge b{font:600 26px 'IBM Plex Mono',monospace}.cp-ge span{margin-left:8px;font-size:12px;color:var(--faint)}" +
    ".cp-ch{font-size:12.5px;margin:2px 0 6px}.cp-ch span{margin-right:8px}.cp-sp{width:100%;height:70px;display:block;margin-top:4px}.cp-sp text{fill:var(--faint,#8592a6);font:10px 'IBM Plex Mono',monospace}" +
    ".cp-lg{font-size:10.5px;color:var(--faint);margin-bottom:6px}.cp-lg i{display:inline-block;width:12px;height:2px;vertical-align:middle;margin:0 4px 0 8px}.cp-lg i.a{background:#6ed2eb}.cp-lg i.b{background:rgba(214,222,235,.45)}" +
    ".cp-t{width:100%;border-collapse:collapse;font-size:12.5px;margin-top:6px}.cp-t th,.cp-t td{padding:4px 6px;text-align:right}.cp-t th:first-child,.cp-t td:first-child{text-align:left}.cp-n{font-size:12px;color:var(--muted);margin-top:6px}" +
    ".cp-sub{font:600 11.5px 'IBM Plex Mono',monospace;letter-spacing:.08em;text-transform:uppercase;color:#cdb07a;margin:14px 0 6px}.cp-hist td small{font-size:10.5px;margin-left:3px}.cp-hist td span{display:inline}.cp-hist td .cp-ge2,.cp-hist td .cp-st{display:block;white-space:nowrap}.cp-hist td{text-align:right;vertical-align:top}.cp-st{font-size:11.5px;color:var(--muted)}.cp-fin{font-size:11px;color:var(--faint);margin-top:8px}.cp-gap{font-size:11.5px;margin:-2px 0 6px}.cp-src{margin-top:10px;font-size:11.5px}";
  doc.head.appendChild(css);
  root.CROP_UI = { html: html, paint: paint };
  load(); setInterval(load, 15 * 60 * 1000);
})(typeof window !== "undefined" ? window : this);

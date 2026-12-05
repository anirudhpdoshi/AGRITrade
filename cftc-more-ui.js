/* cftc-more-ui.js — CFTC positioning for precious metals, WTI crude and US Treasury futures (owner, Dec 4 2026: "add CFTC
   position similar to current format across precious metals, WTI and Bonds"). Same tile as the grains / CAD CFTC cards:
   net position, long / short, week over week, % of open interest, 1Y / 3Y percentile, report date, the labelled 10-week chart
   (desk-main.js cftcSVG — bars, trend line, weekly mean futures price) and its read-out.
   Data: cftc_more.json (scripts/cftc_more.py, Fridays after the 3:30 PM ET release). Mount with CFTCX.mount(el, group)
   where group = metals | energy | rates. */
(function (root) {
  "use strict";
  var doc = root.document, D = null, LOAD = null, MOUNTS = [];
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function n0(v) { return v == null ? "—" : Math.abs(v).toLocaleString("en-US"); }
  function sg(v) { return v == null ? "—" : (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v).toLocaleString("en-US"); }
  function ord(p) { if (p == null) return "n/a"; p = Math.round(p); var s = ["th", "st", "nd", "rd"], v = p % 100; return p + (s[(v - 20) % 10] || s[v] || s[0]); }
  function load() { if (D) return Promise.resolve(D); if (LOAD) return LOAD;
    LOAD = fetch("cftc_more.json?t=" + Math.floor(Date.now() / 6e5), { cache: "no-store" }).then(function (r) { return r.json(); }).then(function (j) { D = j; return j; }).catch(function () { LOAD = null; return null; }); return LOAD; }
  var GN = { metals: "Precious & base metals", energy: "WTI crude oil", rates: "US Treasury futures" };
  function fmts(m) {
    if (m.group === "rates") return { pname: "FUTURES PRICE", pfmt: function (v) { return v.toFixed(3); }, cfmt: function (c) { return (c > 0 ? "+" : c < 0 ? "−" : "") + Math.abs(c).toFixed(3) + " pts"; } };
    var d = m.price_unit === "$/lb" ? 3 : 2;
    return { pname: "FUTURES " + m.price_unit, pfmt: function (v) { return "$" + v.toFixed(d); }, cfmt: function (c) { return (c > 0 ? "+$" : c < 0 ? "−$" : "$") + Math.abs(c).toFixed(d); } };
  }
  function tile(k, m) {
    var S = m.series || [], last = S[S.length - 1] || {}, st = m.stats || {}, o = fmts(m);
    var chart = "";
    if (S.length >= 5 && typeof root.cftcSVG === "function") {
      try { chart = root.cftcSVG(S, Object.assign({}, o, { basis: st.basis, series0: S })); if (m.trader !== "Managed money") chart = chart.replace("MANAGED MONEY", m.trader.toUpperCase()).replace(/Managed money/, m.trader); } catch (e) { chart = ""; }
      try { chart += '<p class="read">' + root.cftcRead(S, Object.assign({}, o, { basis: st.basis })) + "</p>"; } catch (e) {}
    }
    if (!chart) chart = '<p class="note">' + (S.length < 5 ? "Fewer than 5 weekly reports in the series." : "Chart unavailable.") + "</p>";
    var stat = function (l, v) { return '<div class="stat"><div class="sl">' + l + '</div><div class="sv">' + v + "</div></div>"; };
    return '<div class="tile wide cx-tile" data-cx="' + k + '"><h2>CFTC ' + esc(m.name) + " — " + esc(m.trader.toLowerCase()) + ' <span class="h2note">— weekly, ' + esc(m.report) + (m.stale ? " · last update failed, showing the previous report" : "") + "</span></h2>" +
      '<div class="big" style="color:' + (last.net >= 0 ? "var(--green)" : "var(--red)") + '">' + sg(last.net) + ' <span style="font-size:14px;color:var(--muted)">net contracts</span></div>' +
      '<div class="stat-row">' + stat("Long", n0(last.long)) + stat("Short", n0(last.short)) + stat("Week over week", '<span class="' + (st.wow > 0 ? "up" : st.wow < 0 ? "dn" : "") + '">' + sg(st.wow) + "</span>") +
      stat("% of OI", st.pct_oi == null ? "—" : st.pct_oi.toFixed(1) + "%") + stat("1Y / 3Y percentile", ord(st.p1y) + " / " + ord(st.p3y)) + stat("3Y range", sg(st.min3y) + " to " + sg(st.max3y)) + stat("Report date", esc(m.date)) + "</div>" +
      chart + '<div class="stamp">CFTC ' + esc(m.cftc_name || "") + " · code " + esc(m.code) + " · weekly mean price: Yahoo " + esc(m.price) + "</div></div>";
  }
  function html(group) {
    if (!D) return '<div class="tile wide"><h2>CFTC positioning — ' + esc(GN[group] || group) + '</h2><p class="note">Loading…</p></div>';
    if (D.pending) return '<div class="tile wide"><h2>CFTC positioning — ' + esc(GN[group] || group) + '</h2><p class="note">The first CFTC pull is running — this fills in when it lands (Fridays after the 3:30 PM ET release).</p></div>';
    var ks = Object.keys(D.markets || {}).filter(function (k) { return D.markets[k].group === group; });
    if (!ks.length) return '<div class="tile wide"><h2>CFTC positioning — ' + esc(GN[group] || group) + '</h2><p class="note">No market in this group was read' + (D.errors ? ": " + esc(Object.keys(D.errors).join(", ")) : "") + ".</p></div>";
    var sum = '<div class="tile wide cx-sum"><h2>CFTC positioning — ' + esc(GN[group]) + ' <span class="h2note">— report of ' + esc(D.markets[ks[0]].date) + "</span></h2><table class=\"cx-t\"><thead><tr><th>Market</th><th>Trader group</th><th>Net</th><th>w/w</th><th>% OI</th><th>1Y pct</th><th>3Y pct</th></tr></thead><tbody>" +
      ks.map(function (k) { var m = D.markets[k], s = m.series[m.series.length - 1], st = m.stats || {};
        return '<tr><td><a href="#" data-cxgo="' + k + '">' + esc(m.name) + "</a></td><td>" + esc(m.trader) + '</td><td class="' + (s.net >= 0 ? "up" : "dn") + '">' + sg(s.net) + '</td><td class="' + (st.wow > 0 ? "up" : st.wow < 0 ? "dn" : "") + '">' + sg(st.wow) + "</td><td>" + (st.pct_oi == null ? "—" : st.pct_oi.toFixed(1) + "%") + "</td><td>" + ord(st.p1y) + "</td><td>" + ord(st.p3y) + "</td></tr>"; }).join("") + "</tbody></table></div>";
    return sum + ks.map(function (k) { return tile(k, D.markets[k]); }).join("");
  }
  function paint() { MOUNTS = MOUNTS.filter(function (m) { return doc.body.contains(m.el); }); MOUNTS.forEach(function (m) { var h = html(m.g); if (m.el._h !== h) { m.el.innerHTML = h; m.el._h = h; } }); }
  doc.addEventListener("click", function (e) { var a = e.target.closest && e.target.closest("[data-cxgo]"); if (!a) return; e.preventDefault(); var t = doc.querySelector('[data-cx="' + a.getAttribute("data-cxgo") + '"]'); if (t) t.scrollIntoView({ behavior: "smooth", block: "start" }); });
  var css = doc.createElement("style");
  css.textContent = ".cx-t{width:100%;border-collapse:collapse;font-size:12.5px}.cx-t th,.cx-t td{padding:6px 8px;border-bottom:1px solid var(--line);text-align:right}.cx-t th:first-child,.cx-t td:first-child,.cx-t td:nth-child(2),.cx-t th:nth-child(2){text-align:left}.cx-t a{color:var(--cyan,#38b6c9);text-decoration:none}.cx-t .up{color:var(--green)}.cx-t .dn{color:var(--red)}.cx-tile .stat-row .up{color:var(--green)}.cx-tile .stat-row .dn{color:var(--red)}";
  doc.head.appendChild(css);
  root.CFTCX = { mount: function (el, g) { if (!el) return; MOUNTS.push({ el: el, g: g }); el.innerHTML = html(g); load().then(paint); }, data: function () { return D; } };
})(window);

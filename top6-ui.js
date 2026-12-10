/* top6-ui.js — TOP 6: forward guidance & management outlook for Canada's six largest banks (owner spec, Dec 2 2026).
   Data: top6.json — a curated, sourced ledger (bank documents only; every line has source, page/slide, date, statement).
   Six tabs: Management Guidance (with the six-bank heatmap) · Guidance Revision History (with the timeline) ·
   Actual vs Guidance (with the credibility scorecard) · Management Commentary · Long-Term Strategic Targets ·
   Guidance Source & Audit Trail. Rules kept: platform-derived readings are labelled and never shown as management
   guidance; no number is invented ("Not explicitly disclosed"); revisions are appended, never overwritten;
   analyst consensus is not mixed in; FY = fiscal year ending Oct 31. */
(function (root) {
  "use strict";
  var doc = root.document, P = doc.getElementById("panel-top6"); if (!P) return;
  var D = null, ERR = "", loaded = false, TAB = "guide", ON = null, Q = "";
  try { TAB = localStorage.getItem("desk.t6.tab") || "guide"; ON = JSON.parse(localStorage.getItem("desk.t6.banks") || "null"); } catch (e) {}
  var TABS = [["guide", "Management Guidance"], ["earn", "Earnings comparison"], ["rev", "Guidance Revision History"], ["avg", "Actual vs Guidance"], ["comm", "Management Commentary"], ["lt", "Long-Term Strategic Targets"], ["audit", "Guidance Source & Audit Trail"]];
  var TYPE = { formal: "Formal", qualitative: "Qualitative", strategic: "Strategic" };
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function bank(id) { return D.banks.filter(function (b) { return b.id === id; })[0] || { n: id, c: "#888" }; }
  function on(id) { return !ON || ON.indexOf(id) >= 0; }
  function src(k) { return D.sources[k] || null; }
  function kn(k) { return (D.kpis[k] || { n: k }).n; }
  function ku(k) { return (D.kpis[k] || {}).u || ""; }
  function fmtD(s) { if (!s) return "—"; var d = new Date(s + "T12:00:00Z"); return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }); }
  function todayET() { return new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" }); }
  function chip(id) { var b = bank(id); return '<span class="t6-bk" style="--bc:' + b.c + '">' + esc(b.n) + "</span>"; }
  function typeTag(t) { return '<span class="t6-ty t6-ty-' + t + '">' + (TYPE[t] || t) + "</span>"; }
  function srcLink(k, loc) { var s = src(k); if (!s) return '<span class="t6-mu">' + esc(loc || "—") + "</span>";
    return '<a class="t6-src" href="' + esc(s.u) + '" target="_blank" rel="noopener" title="' + esc(s.t + " · " + fmtD(s.d)) + '">' + esc(s.t) + "</a>" + (loc ? '<span class="t6-loc">' + esc(loc) + "</span>" : ""); }
  function num(v, k) { if (v == null) return "—"; var u = ku(k); return u === "bps" ? v.toFixed(0) + " bps" : u === "%" ? v.toFixed(1) + "%" : String(v); }

  /* latest actual for a guidance line: same bank and KPI, enterprise level, guidance basis preferred */
  function actualFor(g) {
    if (g.seg !== "Enterprise" || /CAGR/.test(g.val)) return null;   /* a multi-year CAGR is not comparable with one year's growth */
    var want = g.basis === "adjusted" ? "adjusted" : "reported", best = null;
    D.actuals.forEach(function (a) { if (a.b !== g.b || !a.v[g.kpi]) return;
      var sc = a.end + (a.basis === want ? "2" : "1") + (a.fy ? "1" : "0");
      if (!best || sc > best.sc) best = { sc: sc, a: a, v: a.v[g.kpi][0], loc: a.v[g.kpi][1] }; });
    return best;
  }
  /* platform-derived reading of an actual against a guidance band (never presented as management guidance) */
  function reading(g, v) {
    if (v == null || (g.lo == null && g.hi == null)) return null;
    var bt = (D.kpis[g.kpi] || {}).better || "up";
    if (bt === "down") { if (g.hi != null && v > g.hi) return ["b", "Worse than target"]; if (g.lo != null && v < g.lo) return ["g", "Better than target"]; return ["w", g.lo != null ? "Within range" : "Meets target"]; }
    if (bt === "band") return v < g.lo || (g.hi != null && v > g.hi) ? ["b", "Outside range"] : ["w", "Within range"];
    if (g.lo != null && v < g.lo) return ["b", "Below target"];
    if (g.hi != null && v > g.hi) return ["g", "Above range"];
    return ["w", g.hi != null ? "Within range" : "Meets target"];
  }
  function assessOf(g) { return D.assess.filter(function (x) { return x.g === g.id; }).sort(function (a, b) { return a.per < b.per ? 1 : -1; })[0] || null; }
  function G() { return D.guidance.filter(function (g) { return on(g.b); }); }

  /* ---------- views ---------- */
  function heat() {
    var cols = D.heat_kpis, rows = D.banks.filter(function (b) { return on(b.id); });
    var h = '<div class="t6-hm" style="--nc:' + cols.length + '"><div class="t6-hh"></div>' + cols.map(function (k) { return '<div class="t6-hh">' + esc(kn(k)) + "</div>"; }).join("");
    rows.forEach(function (b) {
      h += '<div class="t6-hr">' + chip(b.id) + "</div>";
      cols.forEach(function (k) {
        var g = D.guidance.filter(function (x) { return x.b === b.id && x.seg === "Enterprise" && (x.kpi === k || (k === "pcl" && x.kpi === "pcl_imp")) && ["Expired", "Superseded", "Completed"].indexOf(x.st) < 0; })[0];   /* the guidance in force */
        if (!g) { h += '<div class="t6-c t6-na" title="No guidance captured for this KPI">Not explicitly disclosed</div>'; return; }
        var A = actualFor(g), r = A ? reading(g, A.v) : null;
        h += '<div class="t6-c ' + (r ? "t6-" + r[0] : "t6-q") + '" title="' + esc(g.stmt + " — " + g.per + (A ? " · latest " + A.a.per + " " + A.a.basis + ": " + num(A.v, g.kpi) : "")) + '"><b>' + esc(g.val) + "</b><span>" + esc(g.per) + "</span>" +
          (A ? '<i>' + esc(A.a.per) + " " + num(A.v, g.kpi) + " " + A.a.basis + (r ? " · " + r[1] : "") + "</i>" : '<i class="t6-mu">No comparable actual</i>') + "</div>";
      });
    });
    return h + "</div>";
  }
  function legend() { return '<div class="t6-lg"><span class="t6-g">Better than / above target</span><span class="t6-w">Within / meets</span><span class="t6-b">Below / worse</span><span class="t6-q">Qualitative or not comparable</span><em>Colour is a platform-derived reading of the latest reported figure against the guidance; a quarter is not the target horizon.</em></div>'; }
  function vGuide() {
    var rows = G().filter(function (g) { return g.type !== "strategic"; });
    return '<section class="t6-sec"><h3>Six-bank heatmap — enterprise guidance and latest reading</h3>' + heat() + legend() + "</section>" +
      '<section class="t6-sec"><h3>Management guidance</h3><div class="t6-tw"><table class="t6-t"><thead><tr><th>Bank</th><th>Segment</th><th>KPI</th><th>Guidance</th><th>Type</th><th>Period</th><th>Status</th><th>Speaker</th><th>Source</th></tr></thead><tbody>' +
      rows.map(function (g) { return "<tr><td>" + chip(g.b) + "</td><td>" + esc(g.seg) + "</td><td>" + esc(kn(g.kpi)) + '</td><td class="t6-v">' + esc(g.val) + "</td><td>" + typeTag(g.type) + "</td><td>" + esc(g.per) + "</td><td>" + st(g) + "</td><td>" + esc(g.who || "Not explicitly disclosed") + "</td><td>" + srcLink(g.src, g.loc) + "</td></tr>"; }).join("") +
      "</tbody></table></div></section>";
  }
  function st(g) { return '<span class="t6-st t6-st-' + g.st.toLowerCase() + '"' + (g.st_note ? ' title="' + esc(g.st_note) + '"' : "") + ">" + esc(g.st) + "</span>"; }

  function timeline() {
    var ev = D.events.filter(function (e) { return on(e.b); }), bs = D.banks.filter(function (b) { return on(b.id); });
    var t0 = Date.parse("2023-10-01"), t1 = Date.parse("2027-02-01"), W = 960, L = 110, R = 16, rh = 30, H = bs.length * rh + 34;
    function X(d) { return L + (Date.parse(d) - t0) / (t1 - t0) * (W - L - R); }
    var s = '<svg class="t6-tl rl-off" viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="Guidance and results timeline">';
    ["2024-01-01", "2024-07-01", "2025-01-01", "2025-07-01", "2026-01-01", "2026-07-01", "2027-01-01"].forEach(function (d) {
      var x = X(d); s += '<line x1="' + x + '" x2="' + x + '" y1="6" y2="' + (H - 22) + '" class="t6-gl"/><text x="' + x + '" y="' + (H - 6) + '" class="t6-ax" text-anchor="middle">' + (d.slice(5, 7) === "01" ? d.slice(0, 4) : "Jul " + d.slice(2, 4)) + "</text>"; });
    var tx = X(todayET()); s += '<line x1="' + tx + '" x2="' + tx + '" y1="4" y2="' + (H - 22) + '" class="t6-now"/><text x="' + (tx - 4) + '" y="12" class="t6-ax" text-anchor="end">Today</text>';
    bs.forEach(function (b, i) { var y = 18 + i * rh;
      s += '<text x="8" y="' + (y + 4) + '" class="t6-rl">' + esc(b.n) + '</text><line x1="' + L + '" x2="' + (W - R) + '" y1="' + y + '" y2="' + y + '" class="t6-rw"/>';
      ev.filter(function (e) { return e.b === b.id; }).forEach(function (e) { var big = /Investor Day/.test(e.t);
        s += '<circle cx="' + X(e.d).toFixed(1) + '" cy="' + y + '" r="' + (big ? 7 : 4.5) + '" style="--bc:' + b.c + '" class="t6-ev' + (e.next ? " t6-nx" : "") + '"><title>' + esc(b.n + " · " + e.t + " · " + fmtD(e.d) + (e.time ? " · " + e.time : "")) + "</title></circle>"; }); });
    return s + "</svg>";
  }
  function vRev() {
    var R = D.revisions.filter(function (r) { var g = D.guidance.filter(function (x) { return x.id === r.g; })[0]; return g && on(g.b); }).slice().sort(function (a, b) { return a.d < b.d ? 1 : -1; });
    return '<section class="t6-sec"><h3>Timeline — investor days, annual reports and results</h3>' + timeline() + '<div class="t6-lg"><span class="t6-dot t6-big">Investor Day</span><span class="t6-dot">Report or results</span><span class="t6-dot t6-hol">Scheduled</span></div></section>' +
      '<section class="t6-sec"><h3>Revision log</h3><p class="t6-note">Each change is a new line; earlier values are kept. The log starts at the earliest document captured, so "First captured" does not mean the target was new on that date.</p><div class="t6-tw"><table class="t6-t"><thead><tr><th>Date</th><th>Bank</th><th>KPI</th><th>Change</th><th>Value</th><th>Source</th><th>Note</th></tr></thead><tbody>' +
      R.map(function (r) { var g = D.guidance.filter(function (x) { return x.id === r.g; })[0];
        return "<tr><td>" + fmtD(r.d) + "</td><td>" + chip(g.b) + "</td><td>" + esc(kn(g.kpi)) + (g.seg !== "Enterprise" ? '<span class="t6-mu"> · ' + esc(g.seg) + "</span>" : "") + '</td><td><span class="t6-ch t6-ch-' + r.ch.split(" ")[0].toLowerCase() + '">' + esc(r.ch) + '</span></td><td class="t6-v">' + esc(r.v) + "</td><td>" + (r.src ? srcLink(r.src, r.loc) : '<span class="t6-mu">Platform</span>') + '</td><td class="t6-mu">' + esc(r.note || "") + "</td></tr>"; }).join("") +
      "</tbody></table></div></section>";
  }

  function vAvg() {
    var rows = G().filter(function (g) { return g.seg === "Enterprise" && (g.lo != null || g.hi != null); });
    var h = '<section class="t6-sec"><h3>Actual vs guidance</h3><p class="t6-note">Latest figure the bank reported for the same KPI. "Assessment" comes from the bank where it published one; otherwise it is platform-derived and labelled.</p><div class="t6-tw"><table class="t6-t"><thead><tr><th>Bank</th><th>KPI</th><th>Guidance</th><th>Horizon</th><th>Latest reported</th><th>Reading</th><th>Assessment</th><th>Actual source</th></tr></thead><tbody>';
    rows.forEach(function (g) { var A = actualFor(g), r = A ? reading(g, A.v) : null, as = assessOf(g);
      h += "<tr><td>" + chip(g.b) + "</td><td>" + esc(kn(g.kpi)) + '</td><td class="t6-v">' + esc(g.val) + (g.interp ? '<span class="t6-mu" title="Band interpreted by the platform from the wording"> *</span>' : "") + "</td><td>" + esc(g.per) + "</td><td>" +
        (A ? '<b class="t6-n">' + num(A.v, g.kpi) + '</b> <span class="t6-mu">' + esc(A.a.per + " · " + A.a.basis) + "</span>" : /CAGR/.test(g.val) ? '<span class="t6-mu">Not comparable — multi-year CAGR</span>' : '<span class="t6-mu">Not captured from the latest release</span>') + "</td><td>" + (r ? '<span class="t6-r t6-' + r[0] + '">' + r[1] + "</span>" : "—") + "</td><td>" +
        (as ? '<span class="t6-as t6-as-' + as.res.toLowerCase() + '">' + as.res + "</span> " + esc(as.per) + ' <span class="t6-mu">(' + (as.by === "bank" ? "bank" : "platform-derived") + ")</span>" : g.st === "Expired" ? '<span class="t6-mu">Expired — outcome not captured</span>' : '<span class="t6-mu">Horizon not reached</span>') + "</td><td>" + (A ? srcLink(A.a.src, A.loc) : "—") + "</td></tr>"; });
    h += '</tbody></table></div><p class="t6-note">* Wording such as "mid-30s" or "high-single digits" is read as a band by the platform.</p></section>';
    /* credibility scorecard — completed horizons only */
    var ks = ["eps_g", "roe", "oplev", "payout", "cet1", "eff"], bs = D.banks.filter(function (b) { return on(b.id); });
    h += '<section class="t6-sec"><h3>Credibility scorecard</h3><p class="t6-note">Counts only targets whose horizon has closed and whose result is on record (Met or Missed). Platform-derived; not a rating.</p><div class="t6-tw"><table class="t6-t t6-sc"><thead><tr><th>Bank</th>' + ks.map(function (k) { return "<th>" + esc(kn(k)) + "</th>"; }).join("") + "<th>Record</th></tr></thead><tbody>";
    bs.forEach(function (b) { var m = 0, x = 0;
      h += "<tr><td>" + chip(b.id) + "</td>" + ks.map(function (k) {
        var as = D.assess.filter(function (a) { var g = D.guidance.filter(function (z) { return z.id === a.g; })[0]; return g && g.b === b.id && g.kpi === k; });
        if (!as.length) return '<td class="t6-mu">—</td>';
        return "<td>" + as.map(function (a) { a.res === "Met" ? m++ : x++; return '<span class="t6-as t6-as-' + a.res.toLowerCase() + '" title="' + esc(a.v + (a.by === "bank" ? " · bank's own assessment" : " · platform-derived")) + '">' + a.res + " " + esc(a.per) + "</span>"; }).join(" ") + "</td>";
      }).join("") + "<td>" + (m + x ? "<b>" + m + " of " + (m + x) + "</b> met" : '<span class="t6-mu">No completed horizon on record</span>') + "</td></tr>"; });
    return h + "</tbody></table></div></section>";
  }

  /* ---------- earnings comparison (owner, Dec 2): banks as columns, metrics as rows, grouped and expandable;
     Quarterly / Yearly periods; a release that hits the wire shows within minutes (top6_live.json, watcher) ---------- */
  var BKC = { ca: "#5aa9ff", us: "#a78bfa", wealth: "#3fb97f", cm: "#e8a33d", corp: "#8a97a8" };
  var EK = "Q", EP = null, EB = "rep", LIVE = null, SHUT = {};
  try { SHUT = JSON.parse(localStorage.getItem("desk.t6.shut") || '{"segr":1,"segn":1,"chart":0}'); EK = localStorage.getItem("desk.t6.ek") || "Q"; } catch (e) {}
  function M(v) { return v == null ? "—" : (v < 0 ? "−" : "") + Math.abs(v).toLocaleString("en-US"); }
  function Bn(v) { return v == null ? "—" : (v < 0 ? "−" : "") + "$" + (Math.abs(v) / 1000).toFixed(2) + "B"; }
  function g$(a) { return !a || a[0] == null || a[1] == null || a[1] <= 0 || a[0] < 0 ? null : (a[0] / a[1] - 1) * 100; }
  function yoy(a) { var g = g$(a); return g == null ? '<span class="t6-mu">—</span>' : '<span class="' + (g >= 0 ? "t6-up" : "t6-dn") + '">' + (g >= 0 ? "+" : "−") + Math.abs(g).toFixed(1) + "%</span>"; }
  function sw(attr, cur, opts) { return '<span class="t6-sw">' + opts.map(function (o) { return '<button type="button" ' + attr + '="' + o[0] + '" aria-pressed="' + (cur === o[0]) + '">' + o[1] + "</button>"; }).join("") + "</span>"; }
  function opTot(B, k) { return B.seg.filter(function (x) { return x.bk !== "corp"; }).reduce(function (t, x) { return t == null || x[k][0] == null ? null : t + x[k][0]; }, 0); }   /* null when a segment figure is not published */
  function ratio(id, per, k, basis) { var r = null; D.actuals.forEach(function (a) { if (a.b === id && a.per === per && a.basis === basis && a.v[k]) r = a.v[k]; }); return r; }
  function pending(id, P) {   /* column state for a bank with no figures for this period */
    var rel = LIVE && LIVE.released ? Object.keys(LIVE.released).map(function (k) { return LIVE.released[k]; }).filter(function (r) { return r.b === id; }).pop() : null;
    var ev = D.events.filter(function (e) { return e.b === id && e.next; })[0];
    if (rel && ev && P.end >= "2026-10-31") return '<a class="t6-rel" href="' + esc(rel.u) + '" target="_blank" rel="noopener">Released ' + new Date(rel.sec_at || rel.detected).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: "America/New_York" }) + " ET — figures being added</a>";
    if (ev && P.end >= "2026-10-31") return '<span class="t6-mu">Reports ' + fmtD(ev.d) + (ev.time ? ", " + esc(ev.time.split(" · ")[0]) : "") + "</span>";
    return '<span class="t6-mu">Not in ledger</span>';
  }
  function vEarn() {
    var E = D.earnings, PS = E.periods.filter(function (p) { return (p.kind || "Q") === EK; });
    var P0 = PS.filter(function (p) { return p.per === EP; })[0] || PS.reduce(function (m, p) { return !m || Object.keys(p.banks).length > Object.keys(m.banks).length || (Object.keys(p.banks).length === Object.keys(m.banks).length && p.end > m.end) ? p : m; }, null);
    EP = P0.per;
    var cols = D.banks.filter(function (b) { return on(b.id); }), has = cols.filter(function (b) { return P0.banks[b.id]; }).map(function (b) { return b.id; });
    var rv = function (id) { var B = P0.banks[id]; return EB === "adj" && B.rev_adj[0] != null ? B.rev_adj : B.rev; }, nv = function (id) { var B = P0.banks[id]; return EB === "adj" ? B.ni_adj : B.ni; };
    var totR = has.reduce(function (t, id) { return t + rv(id)[0]; }, 0), totN = has.reduce(function (t, id) { return t + nv(id)[0]; }, 0);
    function row(lab, f, cls, tip) { return '<tr class="' + (cls || "") + '"><th scope="row"' + (tip ? ' title="' + esc(tip) + '"' : "") + ">" + lab + "</th>" + cols.map(function (b) { return P0.banks[b.id] ? "<td>" + f(b.id, P0.banks[b.id]) + "</td>" : '<td class="t6-mu">—</td>'; }).join("") + "</tr>"; }
    function grp(key, lab, rows, note) { var shut = !!SHUT[key];
      return '<tbody class="t6-g' + (shut ? " t6-shut" : "") + '"><tr class="t6-gh"><th colspan="' + (cols.length + 1) + '"><button type="button" data-t6g="' + key + '" aria-expanded="' + !shut + '"><span class="t6-car">' + (shut ? "▸" : "▾") + "</span>" + lab + (note ? '<span class="t6-gn">' + note + "</span>" : "") + "</button></th></tr>" + rows + "</tbody>"; }
    var bk = Object.keys(E.buckets);
    function segRows(k) { return bk.map(function (q) { return row('<span class="t6-sd" style="background:' + BKC[q] + '"></span>' + esc(E.buckets[q]), function (id, B) {
      var xs = B.seg.filter(function (x) { return x.bk === q; }); if (!xs.length) return '<span class="t6-mu">No segment</span>';
      var v = xs.reduce(function (t, x) { return t == null || x[k][0] == null ? null : t + x[k][0]; }, 0); if (v == null) return '<span class="t6-mu" title="Not published by segment for this period">Not published</span>'; var pv = xs.every(function (x) { return x[k][1] != null; }) ? xs.reduce(function (t, x) { return t + x[k][1]; }, 0) : null;
      return "<b>" + M(v) + "</b> " + (q !== "corp" ? '<span class="t6-mu">' + (v / opTot(B, k) * 100).toFixed(1) + "%</span> " : "") + yoy([v, pv]); }); }).join(""); }
    function segDetail(k) { return bk.map(function (q) { return row('<span class="t6-sd" style="background:' + BKC[q] + '"></span>' + esc(E.buckets[q]), function (id, B) {
      var xs = B.seg.filter(function (x) { return x.bk === q; }); if (!xs.length) return '<span class="t6-mu">—</span>';
      return xs.map(function (x) { return '<div class="t6-ns"><span title="' + esc((x.note ? x.note + " · " : "") + ((src(x.src) || {}).t || "") + " · " + x.loc) + '">' + esc(x.n) + (x.note ? " ⓘ" : "") + "</span><b>" + M(x[k][0]) + (k === "rev" && x.rev_derived ? "*" : "") + "</b>" + yoy(x[k]) + "</div>"; }).join(""); }, "t6-det"); }).join(""); }
    var basisL = EB === "adj" ? "adjusted" : "reported";
    var head = '<thead><tr><th class="t6-mh">' + esc(P0.per) + "</th>" + cols.map(function (b) { var B = P0.banks[b.id];
      return '<th class="t6-bh" style="--bc:' + b.c + '">' + chip(b.id) + '<span class="t6-bs">' + (B ? 'Reported ' + fmtD((src(B.src) || {}).d) : pending(b.id, P0)) + "</span></th>"; }).join("") + "</tr></thead>";
    var body =
      grp("head", "Headline results", row("Revenue", function (id, B) { return "<b>" + M(B.rev[0]) + "</b>"; }) + row("Revenue growth (YoY)", function (id, B) { return yoy(B.rev); }, "t6-sub") +
        row("Adjusted revenue", function (id, B) { return M(B.rev_adj[0]); }) + row("Adjusted revenue growth", function (id, B) { return yoy(B.rev_adj); }, "t6-sub") +
        row("Net income", function (id, B) { return "<b>" + M(B.ni[0]) + "</b>"; }) + row("Net income growth (YoY)", function (id, B) { return yoy(B.ni); }, "t6-sub") +
        row("Adjusted net income", function (id, B) { return M(B.ni_adj[0]); }) + row("Adjusted net income growth", function (id, B) { return yoy(B.ni_adj); }, "t6-sub") +
        row("Diluted EPS (C$)", function (id, B) { return B.eps && B.eps[0] != null ? B.eps[0].toFixed(2) + " " + yoy(B.eps) : '<span class="t6-mu">—</span>'; }) +
        row("Adjusted diluted EPS (C$)", function (id, B) { return B.eps_adj && B.eps_adj[0] != null ? B.eps_adj[0].toFixed(2) + " " + yoy(B.eps_adj) : '<span class="t6-mu">—</span>'; }), "C$ millions · growth vs " + esc(P0.prior)) +
      grp("ratio", "Profitability, returns &amp; capital", row("Net margin *", function (id) { return (nv(id)[0] / rv(id)[0] * 100).toFixed(1) + "%"; }, "", "Net income ÷ revenue, platform-derived (" + basisL + ")") +
        ["roe|ROE (reported)|reported", "roe|ROE (adjusted)|adjusted", "eff|Efficiency ratio (reported)|reported", "eff|Efficiency ratio (adjusted)|adjusted", "pcl|PCL ratio (bps)|reported", "cet1|CET1 ratio|reported"].map(function (r) { r = r.split("|");
          return row(r[1], function (id) { var v = ratio(id, P0.per, r[0], r[2]); return v ? '<span title="' + esc(v[1]) + '">' + num(v[0], r[0]) + "</span>" : '<span class="t6-mu">Not captured</span>'; }); }).join(""), "as each bank reports them") +
      grp("share", "Share of the selected banks *", row("Share of revenue", function (id) { return (rv(id)[0] / totR * 100).toFixed(1) + "%"; }) + row("Share of net income", function (id) { return (nv(id)[0] / totN * 100).toFixed(1) + "%"; }), "platform-derived, " + basisL + ", banks with figures for " + esc(P0.per)) +
      grp("segr", "Revenue by segment", segRows("rev"), "common buckets · value, share of operating revenue, YoY") +
      grp("segrd", "Revenue by segment — as each bank reports it", segDetail("rev"), "each bank's own segment names") +
      grp("segn", "Net income by segment", segRows("ni"), "common buckets · value, share of operating profit, YoY") +
      grp("segnd", "Net income by segment — as each bank reports it", segDetail("ni"), "each bank's own segment names") +
      grp("src", "Sources", row("Results document", function (id, B) { return srcLink(B.src, B.loc); }) + row("Segment tables", function (id, B) { return srcLink(B.seg[0].src, B.seg[0].loc); }));
    var srt = has.slice().sort(function (a, b) { return rv(b)[0] - rv(a)[0]; }), mR = Math.max.apply(null, srt.map(function (id) { return rv(id)[0]; }).concat([1])), mN = Math.max.apply(null, srt.map(function (id) { return nv(id)[0]; }).concat([1]));
    function bars(f, max, ttl) { return '<div class="t6-eb"><h4>' + ttl + "</h4>" + srt.map(function (id) { var a = f(id);
      return '<div class="t6-ebr"><span class="t6-ebl">' + chip(id) + '</span><span class="t6-ebt"><i style="width:' + (Math.max(0, a[0]) / max * 100).toFixed(1) + "%;background:" + bank(id).c + '"></i></span><b>' + Bn(a[0]) + "</b>" + yoy(a) + "</div>"; }).join("") + "</div>"; }
    var chart = '<details class="t6-cd"' + (SHUT.chart ? "" : " open") + ' data-t6cd><summary>Charts — revenue, net income and segment mix</summary><div class="t6-e2">' + bars(rv, mR, "Revenue (" + basisL + ")") + bars(nv, mN, "Net income (" + basisL + ")") + "</div>" +
      '<div class="t6-mx">' + srt.map(function (id) { var B = P0.banks[id], T = opTot(B, "rev");
        if (T == null) return '<div class="t6-mxr"><span class="t6-ebl">' + chip(id) + '</span><span class="t6-mu">Segment revenue not published for this period</span></div>';
        return '<div class="t6-mxr"><span class="t6-ebl">' + chip(id) + '</span><span class="t6-mxb">' + bk.filter(function (q) { return q !== "corp"; }).map(function (q) { var v = B.seg.filter(function (x) { return x.bk === q; }).reduce(function (t, x) { return t + x.rev[0]; }, 0), sh = v / T * 100;
          return sh > 0 ? '<i style="width:' + sh.toFixed(2) + "%;background:" + BKC[q] + '" title="' + esc(E.buckets[q] + ": C$" + M(v) + "M · " + sh.toFixed(1) + "%") + '">' + (sh >= 9 ? sh.toFixed(0) + "%" : "") + "</i>" : ""; }).join("") + '</span><span class="t6-mu t6-cp">Revenue mix</span></div>'; }).join("") +
      '</div><div class="t6-lg">' + bk.filter(function (q) { return q !== "corp"; }).map(function (q) { return '<span style="--sw:' + BKC[q] + '" class="t6-lgs">' + esc(E.buckets[q]) + "</span>"; }).join("") + "</div></details>";
    var miss = cols.filter(function (b) { return !P0.banks[b.id]; }).length;
    return '<section class="t6-sec"><div class="t6-eh"><h3>Earnings comparison</h3><span class="t6-ctl">' + sw("data-t6ek", EK, [["Q", "Quarterly"], ["FY", "Yearly"]]) +
      '<span class="t6-sw">' + PS.map(function (p) { return '<button type="button" data-t6ep="' + esc(p.per) + '" aria-pressed="' + (p.per === EP) + '">' + esc(p.per) + ' <span class="t6-mu">' + Object.keys(p.banks).length + "/6</span></button>"; }).join("") + "</span>" +
      sw("data-t6eb", EB, [["rep", "Reported"], ["adj", "Adjusted"]]) + '<button type="button" class="t6-btn" data-t6ex>Expand all</button><button type="button" class="t6-btn" data-t6co>Collapse all</button></span></div>' +
      '<p class="t6-note">' + esc(P0.note) + (miss ? " " + miss + " of the selected banks have not reported this period yet; their columns fill in when they do." : "") + (LIVE ? ' <span class="t6-mu">Release check ' + new Date(LIVE.checked).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: "America/New_York" }) + " ET.</span>" : "") + "</p>" + chart +
      '<div class="t6-tw"><table class="t6-t t6-num t6-x">' + head + body + "</table></div>" +
      '<p class="t6-note">* Platform-derived. Segment definitions differ by bank; the common buckets are the platform\'s grouping, and hovering a segment shows its note and source. "Not captured" = the figure is not yet in the ledger for this period.</p></section>';
  }

  function vComm() {
    var C = D.commentary.filter(function (c) { return on(c.b); }).slice().sort(function (a, b) { return a.d < b.d ? 1 : -1; });
    return '<section class="t6-sec"><h3>Management commentary</h3><p class="t6-note">Qualitative statements. Quotes are verbatim; paraphrases are marked. None of these is numeric guidance.</p><div class="t6-cm">' +
      C.map(function (c) { return '<article class="t6-cc" style="--bc:' + bank(c.b).c + '"><header>' + chip(c.b) + "<span>" + fmtD(c.d) + '</span><span class="t6-tp">' + esc(c.topic) + "</span></header>" +
        (c.kind === "quote" ? "<blockquote>“" + esc(c.q) + "”</blockquote>" : '<p class="t6-pp"><span>Paraphrase</span>' + esc(c.q) + "</p>") +
        '<footer><b>' + esc(c.who) + "</b>" + (c.note ? '<span class="t6-mu">' + esc(c.note) + "</span>" : "") + srcLink(c.src, c.loc) + "</footer></article>"; }).join("") + "</div></section>";
  }

  function vLt() {
    var S = G().filter(function (g) { return g.type === "strategic" || g.seg !== "Enterprise"; }), by = {};
    S.forEach(function (g) { (by[g.per] = by[g.per] || []).push(g); });
    var order = Object.keys(by).sort(function (a, b) { function k(s) { var m = s.match(/20\d\d/); return m ? +m[0] : s === "Medium term" ? 2099 : 2100; } return k(a) - k(b); });
    return '<section class="t6-sec"><h3>Long-term strategic targets</h3><p class="t6-note">Multi-year and business-segment targets, grouped by horizon. Segment actuals are not compared here.</p>' +
      order.map(function (p) { return '<h4 class="t6-h4">' + esc(p) + '</h4><div class="t6-tw"><table class="t6-t"><thead><tr><th>Bank</th><th>Segment</th><th>KPI</th><th>Target</th><th>Type</th><th>Speaker</th><th>Source</th></tr></thead><tbody>' +
        by[p].map(function (g) { return "<tr><td>" + chip(g.b) + "</td><td>" + esc(g.seg) + "</td><td>" + esc(kn(g.kpi)) + '</td><td class="t6-v">' + esc(g.val) + "</td><td>" + typeTag(g.type) + "</td><td>" + esc(g.who || "Not explicitly disclosed") + "</td><td>" + srcLink(g.src, g.loc) + "</td></tr>"; }).join("") + "</tbody></table></div>"; }).join("") + "</section>";
  }

  var COLS = [["Bank", function (g) { return bank(g.b).n; }], ["Segment", "seg"], ["KPI", function (g) { return kn(g.kpi); }], ["Value", "val"], ["Type", function (g) { return TYPE[g.type]; }], ["Period", "per"],
    ["Published", function (g) { return (src(g.src) || {}).d; }], ["Source document", function (g) { return (src(g.src) || {}).t; }], ["URL", function (g) { return (src(g.src) || {}).u; }], ["Page / slide", "loc"],
    ["Speaker", function (g) { return g.who || "Not explicitly disclosed"; }], ["Original statement", "stmt"], ["Assumptions", function (g) { return g.asm || "Not explicitly disclosed"; }], ["Status", "st"], ["Last verified", function () { return D.as_of; }]];
  function cell(g, c) { return typeof c[1] === "function" ? c[1](g) : g[c[1]]; }
  function vAudit() {
    var q = Q.toLowerCase(), rows = G().filter(function (g) { return !q || COLS.some(function (c) { return String(cell(g, c) || "").toLowerCase().indexOf(q) >= 0; }); });
    return '<section class="t6-sec"><h3>Guidance source &amp; audit trail</h3><div class="t6-bar"><input type="search" class="t6-q" data-t6q placeholder="Filter the ledger — bank, KPI, speaker, statement" value="' + esc(Q) + '" aria-label="Filter the ledger"><button type="button" class="t6-btn" data-t6csv>Download CSV</button><span class="t6-mu">' + rows.length + " of " + D.guidance.length + ' lines · last verified ' + fmtD(D.as_of) + '</span></div><div class="t6-tw t6-wide"><table class="t6-t t6-au"><thead><tr><th>ID</th>' + COLS.filter(function (c) { return c[0] !== "URL"; }).map(function (c) { return "<th>" + c[0] + "</th>"; }).join("") + "</tr></thead><tbody>" +
      rows.map(function (g) { return '<tr><td class="t6-mu">' + g.id + "</td>" + COLS.filter(function (c) { return c[0] !== "URL"; }).map(function (c) {
        if (c[0] === "Source document") return "<td>" + srcLink(g.src) + "</td>";
        if (c[0] === "Status") return "<td>" + st(g) + "</td>";
        if (c[0] === "Bank") return "<td>" + chip(g.b) + "</td>";
        if (c[0] === "Published") return "<td>" + fmtD(cell(g, c)) + "</td>";
        return "<td>" + esc(cell(g, c)) + "</td>"; }).join("") + "</tr>"; }).join("") + "</tbody></table></div></section>";
  }
  function csv() {
    var L = [["ID"].concat(COLS.map(function (c) { return c[0]; }))].concat(G().map(function (g) { return [g.id].concat(COLS.map(function (c) { return cell(g, c); })); }));
    var t = L.map(function (r) { return r.map(function (v) { v = String(v == null ? "" : v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(","); }).join("\n");
    var a = doc.createElement("a"); a.href = URL.createObjectURL(new Blob([t], { type: "text/csv" })); a.download = "top6-guidance-ledger-" + D.as_of + ".csv"; doc.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }

  function upcoming() {
    var t = todayET(), nx = D.events.filter(function (e) { return e.next; });
    if (!nx.length) return "";
    return '<div class="t6-up">' + nx.map(function (e) { var past = e.d <= t;
      return '<span class="t6-u' + (past ? " t6-u-out" : "") + '">' + chip(e.b) + "<b>" + esc(e.t) + "</b>" + fmtD(e.d) + (e.time ? " · " + esc(e.time) : "") + (past ? ' <em title="Results are out or due today; this ledger is updated from the bank\'s documents after release">Ledger update pending</em>' : "") + "</span>"; }).join("") + "</div>";
  }
  /* share prices on top (owner, Dec 10 2026), as the Desk shows the grains: TSX quotes via World Markets, ~15 min delayed */
  var QT = [["ry", "RBC · RY"], ["td", "TD · TD"], ["bns", "Scotiabank · BNS"], ["bmo", "BMO · BMO"], ["cm", "CIBC · CM"], ["na", "National Bank · NA"]];
  function quotes() { var h = root.DESK_HOME && DESK_HOME.strip ? DESK_HOME.strip('Share prices <small>TSX · C$</small>', QT, "us") : ""; return h ? '<div class="t6-q">' + h + "</div>" : ""; }
  setInterval(function () { if (!P.classList.contains("active")) return; var q = P.querySelector(".t6-q"), h = quotes(); if (q && h && q.outerHTML !== h) q.outerHTML = h; else if (!q && h && D) render(); }, 20000);
  function render() {
    css();
    if (!D) { P.innerHTML = '<div class="t6"><div class="t6-sec t6-mu">' + (ERR ? "TOP 6 data did not load (" + esc(ERR) + "). Reload the page to try again." : "Loading TOP 6…") + "</div></div>"; return; }
    var y = root.scrollY;
    P.innerHTML = '<div class="t6 no-nf"><header class="t6-hd"><div><h2>TOP 6 — forward guidance &amp; management outlook</h2><p>' + esc(D.note) + '</p></div><div class="t6-as-of">Ledger as of <b>' + fmtD(D.as_of) + "</b></div></header>" + quotes() + upcoming() +
      '<div class="t6-bks" role="group" aria-label="Banks">' + D.banks.map(function (b) { return '<button type="button" class="t6-bb" data-t6b="' + b.id + '" aria-pressed="' + on(b.id) + '" style="--bc:' + b.c + '" title="' + esc(b.full) + '">' + esc(b.n) + "</button>"; }).join("") + '<button type="button" class="t6-bb t6-all" data-t6b="*">All six</button></div>' +
      '<nav class="t6-tabs" role="tablist">' + TABS.map(function (t) { return '<button type="button" role="tab" data-t6t="' + t[0] + '" aria-selected="' + (TAB === t[0]) + '">' + t[1] + "</button>"; }).join("") + "</nav>" +
      '<div class="t6-body">' + ({ guide: vGuide, earn: vEarn, rev: vRev, avg: vAvg, comm: vComm, lt: vLt, audit: vAudit }[TAB] || vGuide)() + "</div></div>";
    root.scrollTo(0, y);
  }
  function saveShut() { try { localStorage.setItem("desk.t6.shut", JSON.stringify(SHUT)); } catch (e) {} }
  P.addEventListener("toggle", function (ev) { if (ev.target.matches && ev.target.matches("[data-t6cd]")) { SHUT.chart = ev.target.open ? 0 : 1; saveShut(); } }, true);
  function save() { try { localStorage.setItem("desk.t6.tab", TAB); localStorage.setItem("desk.t6.banks", JSON.stringify(ON)); } catch (e) {} }
  P.addEventListener("click", function (ev) {
    var t = ev.target.closest("[data-t6t]"); if (t) { TAB = t.getAttribute("data-t6t"); save(); render(); return; }
    var b = ev.target.closest("[data-t6b]"); if (b) { var id = b.getAttribute("data-t6b");
      if (id === "*") ON = null; else { var cur = ON ? ON.slice() : D.banks.map(function (x) { return x.id; }), i = cur.indexOf(id);
        if (i >= 0 && cur.length > 1) cur.splice(i, 1); else if (i < 0) cur.push(id); ON = cur.length === D.banks.length ? null : cur; }
      save(); render(); return; }
    var ek = ev.target.closest("[data-t6ek]"); if (ek) { EK = ek.getAttribute("data-t6ek"); EP = null; try { localStorage.setItem("desk.t6.ek", EK); } catch (e) {} render(); return; }
    var ep = ev.target.closest("[data-t6ep]"); if (ep) { EP = ep.getAttribute("data-t6ep"); render(); return; }
    var gg = ev.target.closest("[data-t6g]"); if (gg) { var k = gg.getAttribute("data-t6g"); SHUT[k] = SHUT[k] ? 0 : 1; saveShut(); render(); return; }
    if (ev.target.closest("[data-t6ex]")) { Object.keys(SHUT).forEach(function (k) { SHUT[k] = 0; }); SHUT.segrd = SHUT.segnd = 0; saveShut(); render(); return; }
    if (ev.target.closest("[data-t6co]")) { ["head", "ratio", "share", "segr", "segrd", "segn", "segnd", "src"].forEach(function (k) { SHUT[k] = 1; }); saveShut(); render(); return; }
    var eb = ev.target.closest("[data-t6eb]"); if (eb) { EB = eb.getAttribute("data-t6eb"); render(); return; }
    if (ev.target.closest("[data-t6csv]")) csv();
  });
  var qt = 0;
  P.addEventListener("input", function (ev) { if (!ev.target.matches("[data-t6q]")) return; Q = ev.target.value; clearTimeout(qt);
    qt = setTimeout(function () { render(); var i = P.querySelector("[data-t6q]"); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }, 200); });

  function css() {
    if (doc.getElementById("t6-css")) return; var s = doc.createElement("style"); s.id = "t6-css";
    s.textContent = ".t6{display:flex;flex-direction:column;gap:14px;padding:4px 0 24px}" +
      ".t6-hd{display:flex;justify-content:space-between;gap:16px;align-items:flex-start}.t6-hd h2{margin:0 0 4px;font-size:20px;color:var(--ink)}.t6-hd p{margin:0;max-width:78ch;color:var(--muted);font-size:13px;line-height:1.5}.t6-as-of{white-space:nowrap;color:var(--muted);font-size:12px}" +
      ".t6-up{display:flex;flex-wrap:wrap;gap:8px}.t6-u{display:inline-flex;gap:8px;align-items:center;background:var(--panel2);border:1px solid var(--line);border-radius:6px;padding:6px 10px;font-size:12.5px;color:var(--muted)}.t6-u b{color:var(--ink);font-weight:600}.t6-u em{font-style:normal;color:var(--amber);font-weight:600}.t6-u-out{border-color:var(--amber)}" +
      ".t6-q{margin:4px 0 12px}.t6-q .dk-sec{margin:0}.t6-q .dk-tiles{grid-template-columns:repeat(3,minmax(0,1fr))!important;gap:10px}@media (min-width:1900px){.t6-q .dk-tiles{grid-template-columns:repeat(6,minmax(0,1fr))!important}}@media (max-width:640px){.t6-q .dk-tiles{grid-template-columns:repeat(2,minmax(0,1fr))!important}}.t6-bks{display:flex;flex-wrap:wrap;gap:6px}.t6-bb{background:transparent;border:1px solid var(--line2);border-radius:999px;color:var(--muted);padding:5px 12px;font-family:inherit;font-size:12.5px;font-weight:600;cursor:pointer}.t6-bb[aria-pressed=true]{border-color:var(--bc);color:var(--ink);box-shadow:inset 3px 0 0 var(--bc)}.t6-all{border-style:dashed}" +
      ".t6-tabs{display:flex;flex-wrap:wrap;gap:2px;border-bottom:1px solid var(--line)}.t6-tabs button{background:none;border:0;border-bottom:2px solid transparent;color:var(--muted);padding:8px 12px;font-family:inherit;font-size:13px;font-weight:600;cursor:pointer}.t6-tabs button[aria-selected=true]{color:var(--ink);border-bottom-color:var(--cyan)}" +
      ".t6-sec{background:var(--panel);border:1px solid var(--line);border-radius:8px;padding:14px 16px;margin-bottom:14px}.t6-sec h3{margin:0 0 10px;font-size:14.5px;color:var(--ink)}.t6-h4{margin:14px 0 6px;font-size:13px;color:var(--muted)}.t6-note{margin:-4px 0 10px;color:var(--muted);font-size:12.5px;max-width:90ch}" +
      ".t6-mu{color:var(--faint)}.t6-bk{display:inline-block;padding:1px 8px;border-radius:4px;font-weight:700;font-size:12px;color:var(--ink);background:color-mix(in srgb,var(--bc) 22%,transparent);border-left:3px solid var(--bc);white-space:nowrap}" +
      ".t6-tw{overflow-x:auto}.t6-t{width:100%;border-collapse:collapse;font-size:12.5px}.t6 .t6-t th{text-align:left;color:var(--faint);font-family:inherit;font-size:11.5px;font-weight:600;letter-spacing:0;text-transform:none;padding:6px 8px;border-bottom:1px solid var(--line2);white-space:nowrap}.t6 .t6-t td{font-family:inherit;text-align:left;white-space:normal;padding:7px 8px;border-bottom:1px solid var(--line);vertical-align:top;color:var(--ink)}.t6 .t6-t td .t6-bk,.t6 .t6-t td .t6-as,.t6 .t6-t td .t6-r{white-space:nowrap}.t6-v,.t6-n{font-variant-numeric:tabular-nums;font-weight:600}" +
      ".t6-au td{min-width:90px}.t6-au td:nth-child(13){min-width:240px}.t6-src{color:var(--cyan);text-decoration:none}.t6-src:hover{text-decoration:underline}.t6-loc{display:block;color:var(--faint);font-size:11.5px}" +
      ".t6-ty{font-size:11px;font-weight:700;padding:1px 6px;border-radius:3px;border:1px solid var(--line2)}.t6-ty-formal{color:var(--cyan)}.t6-ty-qualitative{color:var(--amber)}.t6-ty-strategic{color:#a78bfa}" +
      ".t6-st{font-size:11.5px;font-weight:600}.t6-st-active,.t6-st-reaffirmed,.t6-st-raised{color:var(--green)}.t6-st-completed{color:var(--cyan)}.t6-st-lowered{color:var(--red)}.t6-st-expired,.t6-st-superseded{color:var(--faint)}.t6-ch{font-size:11.5px;font-weight:700}.t6-ch-introduced{color:var(--cyan)}.t6-ch-reaffirmed{color:var(--green)}.t6-ch-expired{color:var(--faint)}.t6-ch-first{color:var(--muted)}.t6-ch-raised{color:var(--green)}.t6-ch-lowered{color:var(--red)}" +
      ".t6-hm{display:grid;grid-template-columns:110px repeat(var(--nc),minmax(118px,1fr));gap:4px;overflow-x:auto}.t6-hh{font-size:11.5px;color:var(--faint);font-weight:600;padding:2px 4px}.t6-hr{display:flex;align-items:center}" +
      ".t6-c{border-radius:6px;padding:7px 8px;display:flex;flex-direction:column;gap:2px;font-size:11.5px;border:1px solid var(--line);background:var(--panel2);min-height:62px}.t6-c b{font-size:13px;color:var(--ink)}.t6-c span{color:var(--faint)}.t6-c i{font-style:normal;color:var(--muted)}" +
      ".t6-c.t6-g{background:color-mix(in srgb,var(--green) 20%,var(--panel2));border-color:color-mix(in srgb,var(--green) 45%,transparent)}.t6-c.t6-w{background:color-mix(in srgb,var(--cyan) 14%,var(--panel2))}.t6-c.t6-b{background:color-mix(in srgb,var(--red) 20%,var(--panel2));border-color:color-mix(in srgb,var(--red) 45%,transparent)}.t6-c.t6-na{color:var(--faint);justify-content:center;font-size:11px}" +
      ".t6-lg{display:flex;flex-wrap:wrap;gap:12px;align-items:center;margin-top:10px;font-size:11.5px;color:var(--muted)}.t6-lg span::before{content:'';display:inline-block;width:10px;height:10px;border-radius:2px;margin-right:5px;vertical-align:-1px;background:var(--panel2);border:1px solid var(--line2)}" +
      ".t6-lg .t6-g::before{background:var(--green)}.t6-lg .t6-w::before{background:var(--cyan)}.t6-lg .t6-b::before{background:var(--red)}.t6-lg em{font-style:normal;color:var(--faint)}" +
      ".t6-lg .t6-dot::before{border-radius:50%;background:var(--muted)}.t6-lg .t6-big::before{width:13px;height:13px}.t6-lg .t6-hol::before{background:transparent;border:2px solid var(--muted)}" +
      ".t6-r{font-weight:600}.t6-r.t6-g{color:var(--green)}.t6-r.t6-w{color:var(--cyan)}.t6-r.t6-b{color:var(--red)}.t6-as{font-size:11.5px;font-weight:700;padding:1px 6px;border-radius:3px}.t6-as-met{color:var(--green);background:color-mix(in srgb,var(--green) 15%,transparent)}.t6-as-missed{color:var(--red);background:color-mix(in srgb,var(--red) 15%,transparent)}" +
      ".t6-tl{width:100%;height:auto;display:block}.t6-gl{stroke:var(--line)}.t6-rw{stroke:var(--line2);stroke-dasharray:2 4}.t6-now{stroke:var(--amber);stroke-dasharray:3 3}.t6-ax{fill:var(--faint);font-size:11px}.t6-rl{fill:var(--ink);font-size:12px;font-weight:600}.t6-ev{fill:var(--bc);stroke:var(--panel);stroke-width:1.5;cursor:help}.t6-ev.t6-nx{fill:var(--panel);stroke:var(--bc);stroke-width:2.5}" +
      ".t6-cm{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:10px}.t6-cc{background:var(--panel2);border:1px solid var(--line);border-left:3px solid var(--bc);border-radius:6px;padding:10px 12px;display:flex;flex-direction:column;gap:8px}" +
      ".t6-cc header{display:flex;gap:8px;align-items:center;font-size:12px;color:var(--muted)}.t6-tp{margin-left:auto;color:var(--faint)}.t6-cc blockquote{margin:0;color:var(--ink);font-size:14px;line-height:1.45}.t6-pp{margin:0;color:var(--ink);font-size:13.5px;line-height:1.45}.t6-pp span{display:inline-block;margin-right:6px;font-size:11px;font-weight:700;color:var(--amber)}" +
      ".t6-cc footer{display:flex;flex-direction:column;gap:2px;font-size:12px;color:var(--muted)}.t6-bar{display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin-bottom:10px}.t6-q{flex:1 1 280px;background:var(--panel2);border:1px solid var(--line2);border-radius:6px;color:var(--ink);padding:7px 10px;font-family:inherit;font-size:13px}" +
      ".t6-btn{background:var(--panel2);border:1px solid var(--line2);border-radius:6px;color:var(--ink);padding:7px 12px;font-family:inherit;font-size:12.5px;font-weight:600;cursor:pointer}.t6-btn:hover,.t6-bb:hover{border-color:var(--cyan)}" +
      ".t6-eh{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap}.t6-eh h3{margin:0}.t6-sw{display:inline-flex;border:1px solid var(--line2);border-radius:6px;overflow:hidden}.t6-sw button{background:none;border:0;color:var(--muted);padding:5px 12px;font-family:inherit;font-size:12px;font-weight:600;cursor:pointer}.t6-sw button[aria-pressed=true]{background:var(--panel2);color:var(--ink);box-shadow:inset 0 -2px 0 var(--cyan)}" +
      ".t6-e2{display:grid;grid-template-columns:1fr 1fr;gap:24px;margin-top:6px}.t6-eb h4{margin:0 0 8px;font-size:12.5px;color:var(--muted)}.t6-ebr{display:grid;grid-template-columns:120px 1fr 74px 62px;gap:8px;align-items:center;margin:6px 0;font-size:12.5px}.t6-ebr b{text-align:right;font-variant-numeric:tabular-nums;color:var(--ink)}.t6-ebt{height:14px;background:var(--panel2);border-radius:3px;overflow:hidden}.t6-ebt i{display:block;height:100%;border-radius:3px}" +
      ".t6-up{color:var(--green);font-weight:600}.t6-dn{color:var(--red);font-weight:600}.t6 .t6-num td{font-variant-numeric:tabular-nums}.t6 .t6-tot td{font-weight:700;border-top:1px solid var(--line2)}" +
      ".t6-mx{display:flex;flex-direction:column;gap:8px;margin-bottom:6px}.t6-mxr{display:grid;grid-template-columns:120px 1fr 150px;gap:10px;align-items:center}.t6-mxb{display:flex;height:22px;border-radius:4px;overflow:hidden;background:var(--panel2)}.t6-mxb i{display:flex;align-items:center;justify-content:center;font-family:inherit;font-size:11px;font-weight:700;font-style:normal;color:#0b1220}.t6-cp{font-size:11.5px;text-align:right}" +
      ".t6-lgs::before{background:var(--sw)!important;border:0!important}.t6-sg{display:grid;grid-template-columns:repeat(auto-fill,minmax(520px,1fr));gap:12px}.t6-sgc{background:var(--panel2);border:1px solid var(--line);border-top:3px solid var(--bc);border-radius:6px;padding:10px 12px}.t6-sgc header{display:flex;gap:8px;align-items:center;margin-bottom:6px;font-size:12px;color:var(--muted)}.t6-sgc footer{margin-top:6px;font-size:12px}.t6-sd{display:inline-block;width:8px;height:8px;border-radius:2px;margin-right:6px}" +
      ".t6-ctl{display:flex;flex-wrap:wrap;gap:8px;align-items:center}.t6 .t6-x th[scope=row]{text-align:left;font-family:inherit;font-size:12.5px;font-weight:600;color:var(--ink);white-space:nowrap;padding:6px 8px;border-bottom:1px solid var(--line);position:sticky;left:0;background:var(--panel);z-index:1}.t6 .t6-x .t6-sub th[scope=row]{font-weight:400;color:var(--muted);padding-left:20px}" +
      ".t6 .t6-x thead th{vertical-align:bottom;white-space:normal}.t6-mh{position:sticky;left:0;background:var(--panel);z-index:2;font-size:13px!important;color:var(--ink)!important}.t6-bh{min-width:150px;border-top:3px solid var(--bc)}.t6-bs{display:block;margin-top:4px;font-weight:400;font-size:11px;color:var(--faint)}.t6-rel{color:var(--amber);font-weight:700;text-decoration:none}" +
      ".t6-gh th{padding:0!important;border-bottom:1px solid var(--line2)!important;background:var(--panel2)!important}.t6-gh button{display:flex;gap:8px;align-items:baseline;width:100%;background:none;border:0;color:var(--ink);font-family:inherit;font-size:13px;font-weight:700;padding:9px 8px;cursor:pointer;text-align:left}.t6-gh button:hover{color:var(--cyan)}.t6-car{width:12px;color:var(--cyan)}.t6-gn{font-weight:400;font-size:11.5px;color:var(--faint)}" +
      ".t6-shut tr:not(.t6-gh){display:none}.t6-ns{display:grid;grid-template-columns:1fr auto auto;gap:6px;font-size:12px;margin:2px 0}.t6-ns span:first-child{color:var(--muted)}.t6-cd{margin:4px 0 12px}.t6-cd summary{cursor:pointer;font-family:inherit;font-size:13px;font-weight:600;color:var(--muted);padding:4px 0}.t6-cd[open] summary{margin-bottom:8px}" +
      "@media (max-width:900px){.t6-e2{grid-template-columns:1fr}.t6-sg{grid-template-columns:1fr}.t6-mxr{grid-template-columns:90px 1fr}.t6-cp{grid-column:2;text-align:left}.t6-ebr{grid-template-columns:90px 1fr 64px 54px}}" +
      "@media (max-width:760px){.t6-hd{flex-direction:column}.t6-tabs{overflow-x:auto;flex-wrap:nowrap}.t6-tabs button{white-space:nowrap}}";
    doc.head.appendChild(s);
  }
  var LIVEU = "https://raw.githubusercontent.com/anirudhpdoshi/AGRITrade/top6live/top6_live.json", sig = "";
  function pull() {
    return Promise.all([fetch("top6.json?t=" + Date.now(), { cache: "no-store" }).then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); }),
      fetch(LIVEU + "?t=" + Date.now(), { cache: "no-store" }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; })])
      .then(function (x) { var s2 = JSON.stringify(x); if (s2 === sig) return; sig = s2; D = x[0]; LIVE = x[1]; ERR = "";
        if (!(doc.activeElement && doc.activeElement.matches && doc.activeElement.matches("[data-t6q]"))) render(); });
  }
  function load() { if (!P.classList.contains("active")) return; if (!loaded) { loaded = true; render(); pull().catch(function (e) { ERR = String(e.message || e); loaded = false; render(); }); } }
  setInterval(function () { if (D && P.classList.contains("active") && !doc.hidden) pull().catch(function () {}); }, 120000);   /* new releases show without a reload */
  if (root.MutationObserver) new MutationObserver(load).observe(P, { attributes: true, attributeFilter: ["class"] });
  load();
  root.TOP6 = { render: render, data: function () { return D; } };
})(window);

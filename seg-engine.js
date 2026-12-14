/* seg-engine.js — business-segment figures from a 10-K / 10-Q XBRL instance (the tagged numbers inside the filing).
   Pure functions, no DOM, no network: runs in the browser (window.SEGENGINE) and in node (tests).
   Only what the company tagged against its reportable segments (us-gaap:StatementBusinessSegmentsAxis) is read —
   revenue, gross profit, segment profit, D&A, capital expenditure and assets — plus the reconciling lines the filing itself
   tags (intersegment eliminations, corporate / unallocated). Nothing is allocated or estimated here; a segment line the
   company did not tag is simply absent. Every value keeps the concept, period and filing it came from. */
(function (root) {
  "use strict";
  var SEG_AXIS = /(^|:)StatementBusinessSegmentsAxis$/, CONS_AXIS = /(^|:)ConsolidationItemsAxis$/;
  /* revenue disaggregation the filing tags on its own (not segments): by product / service line and by geography */
  var BRK_AXIS = { prod: /(^|:)ProductOrServiceAxis$/, geo: /(^|:)StatementGeographicalAxis$/ };
  var ISO = { US: "United States", CA: "Canada", MX: "Mexico", BR: "Brazil", AR: "Argentina", CL: "Chile", CO: "Colombia", PE: "Peru", GB: "United Kingdom", IE: "Ireland",
    DE: "Germany", FR: "France", NL: "Netherlands", BE: "Belgium", CH: "Switzerland", IT: "Italy", ES: "Spain", PL: "Poland", SE: "Sweden", UA: "Ukraine", RU: "Russia", TR: "Turkey",
    CN: "China", HK: "Hong Kong", TW: "Taiwan", JP: "Japan", KR: "South Korea", IN: "India", SG: "Singapore", ID: "Indonesia", MY: "Malaysia", TH: "Thailand", VN: "Vietnam", PH: "Philippines",
    AU: "Australia", NZ: "New Zealand", ZA: "South Africa", EG: "Egypt", AE: "United Arab Emirates", SA: "Saudi Arabia", KY: "Cayman Islands", LU: "Luxembourg", BM: "Bermuda" };
  /* segment names that are places: such a company manages and reports its business by region */
  var GEO_NAME = /America|Europe|EMEA|Asia|Pacific|China|Japan|Africa|Middle East|Canada|United States|\bU\.?S\.?\b|International|Domestic|Latin|North|South|East|West|Brazil|India|Mexico|Australia|Korea|Region|Rest of|Oceania|Nordic|Iberia|Germany|France|United Kingdom/i;
  var KIND = [   /* metric key, concept local-name tests in priority order (the first test that matches a period wins) */
    ["rev", [/^Revenues$/, /^RevenuesNetOfInterestExpense$/, /^RevenueFromContractWithCustomer(Excluding|Including)AssessedTax$/, /^(SalesRevenueNet|SalesRevenueGoodsNet|RevenueFromExternalCustomers?)$/]],
    ["revx", [/^(RevenueFromInternalCustomers?|IntersegmentRevenue|RevenuesIntersegment|InterSegmentRevenues?)$/i]],
    ["gp", [/^GrossProfit$/]],
    ["op", [/^OperatingIncomeLoss$/, /^Segment(Operating)?(Income|Profit)(Loss)?$/i, /(OperatingProfit|OperatingIncome|SegmentProfit|SegmentEarnings)/i]],
    ["pbt", [/^IncomeLossFromContinuingOperationsBeforeIncomeTaxes/]],
    ["ni", [/^NetIncomeLoss$/]],
    ["da", [/^DepreciationDepletionAndAmortization$/, /^DepreciationAndAmortization$/, /^DepreciationAmortizationAndAccretionNet$/, /^Depreciation$/]],
    ["capex", [/^SegmentExpenditureAdditionToLongLivedAssets$/, /^PaymentsToAcquirePropertyPlantAndEquipment$/, /^PaymentsToAcquireProductiveAssets$/, /^CapitalExpenditures?$/i]],
    ["assets", [/^Assets$/]],
    ["gw", [/^Goodwill$/]],
  ];
  function local(q) { var i = q.indexOf(":"); return i < 0 ? q : q.slice(i + 1); }
  function label(member) {   /* "adm:AgServicesAndOilseedsMember" -> "Ag Services and Oilseeds"; "country:US" -> "United States" */
    if (/^country:/.test(member)) return ISO[local(member)] || local(member);
    if (/^us-gaap:NonUsMember$/.test(member)) return "Outside the United States";
    if (/^us-gaap:ProductMember$/.test(member)) return "Products";
    if (/^us-gaap:ServiceMember$/.test(member)) return "Services";
    return local(member).replace(/Member$/, "").replace(/Segment$/, "").replace(/([a-z])(and|of|for)([A-Z])/g, "$1 $2 $3").replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2").replace(/\s+/g, " ").trim().replace(/ (And|Of|For|The|In)(?= )/g, function (m) { return m.toLowerCase(); })
      .replace(/(^| )I ([A-Z][a-z]+)/g, "$1i$2");   /* "I Phone" -> "iPhone" */
  }
  function days(a, b) { return Math.round((Date.parse(b) - Date.parse(a)) / 864e5); }

  /* instance text -> { contexts, facts } (regex, not a DOM: the files are machine-written and well formed) */
  function parse(xml) {
    var C = {}, re = /<(?:xbrli:)?context\b[^>]*\bid="([^"]+)"[^>]*>([\s\S]*?)<\/(?:xbrli:)?context>/g, m;
    while ((m = re.exec(xml))) {
      var body = m[2], st = /<(?:xbrli:)?startDate>\s*([^<\s]+)/.exec(body), en = /<(?:xbrli:)?endDate>\s*([^<\s]+)/.exec(body), ins = /<(?:xbrli:)?instant>\s*([^<\s]+)/.exec(body);
      var dims = {}, dm, dre = /<xbrldi:explicitMember\b[^>]*dimension="([^"]+)"[^>]*>\s*([^<\s]+)\s*<\/xbrldi:explicitMember>/g, nd = 0;
      while ((dm = dre.exec(body))) { dims[dm[1]] = dm[2]; nd++; }
      if (/<xbrldi:typedMember/.test(body)) nd += 99;   /* typed dimensions are never segment tables */
      C[m[1]] = { s: st ? st[1] : null, e: en ? en[1] : ins ? ins[1] : null, inst: !!ins, dims: dims, nd: nd };
    }
    var F = [], fre = /<([A-Za-z][\w.-]*:[A-Za-z][\w.-]*)\b([^>]*\bcontextRef="([^"]+)"[^>]*)>([^<]*)<\/\1>/g, f;
    while ((f = fre.exec(xml))) {
      var c = C[f[3]]; if (!c || !c.nd) continue;   /* only dimensional facts matter here */
      var v = parseFloat(f[4].replace(/,/g, "")); if (!isFinite(v)) continue;
      var sign = /\bsign="-"/.test(f[2]) ? -1 : 1, unit = (/\bunitRef="([^"]+)"/.exec(f[2]) || [])[1] || "";
      F.push({ concept: f[1], v: v * sign, ctx: c, unit: unit });
    }
    return { contexts: C, facts: F };
  }

  /* facts -> segment table rows for one filing */
  function extract(parsed, meta) {
    meta = meta || {};
    var out = [];
    parsed.facts.forEach(function (x) {
      var d = x.ctx.dims, axes = Object.keys(d), seg = null, cons = null, other = false;
      if (/usd|cad|eur|gbp|jpy/i.test(x.unit) === false && x.unit) return;   /* money only (no shares, no per-share) */
      var ln = local(x.concept), key = null, rank = 0;
      KIND.some(function (k) { return k[1].some(function (rx, i) { if (rx.test(ln)) { key = k[0]; rank = i; return true; } return false; }); });
      if (!key) return;
      var c0 = x.ctx, brk = axes.length === 1 && key === "rev" ? (BRK_AXIS.prod.test(axes[0]) ? "prod" : BRK_AXIS.geo.test(axes[0]) ? "geo" : null) : null;
      if (brk) { var mem = d[axes[0]];   /* revenue by product line or by geography — kept apart from segments */
        out.push({ role: brk, seg: null, name: label(mem), mem: mem, key: key, rank: rank, sub: local(mem), concept: x.concept, v: x.v, s: c0.s, e: c0.e, len: c0.inst ? 0 : days(c0.s, c0.e),
          form: meta.form || "", accn: meta.accn || "", file: meta.file || "", filed: meta.filed || "" });
        return; }
      axes.forEach(function (a) { if (SEG_AXIS.test(a)) seg = d[a]; else if (CONS_AXIS.test(a)) cons = local(d[a]); else other = true; });
      if (other || (!seg && !cons)) return;
      var role = "seg";
      if (cons && /Intersegment|Elimination/i.test(cons)) role = "elim";
      else if (cons && /Corporate|NonSegment|Unallocated|ReconcilingItems|Other/i.test(cons) && !seg) role = "corp";
      else if (seg && /Corporate|Unallocated|AllOther|NonSegment|Eliminations?/i.test(local(seg))) role = /Elimination/i.test(local(seg)) ? "elim" : "corp";
      else if (cons && !/OperatingSegments|Segment/i.test(cons)) return;   /* other consolidation views (e.g. reconciling detail) */
      if (role === "seg" && !seg) role = "tot";   /* total of the operating segments (ConsolidationItemsAxis only) */
      if (key === "revx" && role === "seg") role = "seg";
      var c = x.ctx, len = c.inst ? 0 : days(c.s, c.e);
      out.push({ role: role, seg: seg ? local(seg) : null, name: seg ? label(seg) + (role === "elim" ? " — intersegment" : "") : role === "elim" ? "Intersegment eliminations" : role === "tot" ? "Total of segments" : /Reconciling/i.test(cons || "") ? "Reconciling items" : /Corporate|NonSegment/i.test(cons || "") ? "Corporate / unallocated" : label(cons || "Other"), key: key, rank: rank, sub: seg ? local(seg) : cons || role,
        concept: x.concept, v: x.v, s: c.s, e: c.e, len: len, form: meta.form || "", accn: meta.accn || "", file: meta.file || "", filed: meta.filed || "" });
    });
    return out;
  }

  function per(len) { return len === 0 ? "I" : len < 120 ? "Q" : len < 200 ? "H" : len < 300 ? "9M" : len < 400 ? "FY" : null; }

  /* rows from several filings -> { names, annual: {seg: {key: {fyEnd: cell}}}, quarters: {seg: {key: {qEnd: cell}}} } — the latest filing wins */
  function merge(lists) {
    var rows = [].concat.apply([], lists).filter(function (r) { return r.e; });
    rows.sort(function (a, b) { return (a.filed || "") < (b.filed || "") ? -1 : 1; });   /* later filings overwrite (restatements, re-segmentation) */
    var A = {}, Q = {}, YTD = {}, names = {}, lastSet = null;
    rows.forEach(function (r) {
      var id = r.role === "seg" ? r.seg : r.role + ":" + r.sub, p = per(r.len); if (!p || !r.sub) return;
      names[id] = { name: r.name, role: r.role, mem: r.mem || null };
      var cell = { v: r.v, concept: r.concept, s: r.s, e: r.e, form: r.form, accn: r.accn, filed: r.filed, how: "REPORTED", rank: r.rank };
      var put = function (T) { var o = ((T[id] = T[id] || {})[r.key] = T[id][r.key] || {}), old = o[r.e];
        if (old && old.accn === r.accn && old.rank < r.rank) return;   /* same filing: the higher-priority concept stays */
        o[r.e] = cell; };
      if (p === "FY") put(A); else if (p === "Q") put(Q); else if (p === "I") { if (r.key === "assets") put(A); }
      else ((YTD[id] = YTD[id] || {})[r.key] = YTD[id][r.key] || {})[r.s + "|" + r.e] = cell;
    });
    /* Q4 (and missing quarters) = full year − nine months, both as filed for the same fiscal year start */
    Object.keys(A).forEach(function (id) { Object.keys(A[id]).forEach(function (k) {
      Object.keys(A[id][k]).forEach(function (fe) { var fy = A[id][k][fe]; if (!fy.s) return;
        var y9 = (YTD[id] && YTD[id][k]) || {}, nine = Object.keys(y9).map(function (x) { return y9[x]; }).filter(function (c) { return c.s === fy.s && per(days(c.s, c.e)) === "9M"; })[0];
        var q = (Q[id] = Q[id] || {}), qk = (q[k] = q[k] || {});
        if (nine && !qk[fe]) qk[fe] = { v: fy.v - nine.v, concept: fy.concept, s: nine.e, e: fe, form: fy.form, accn: fy.accn, filed: fy.filed, how: "CALCULATED", calc: "full year − nine months (" + nine.form + ")" };
      }); }); });
    /* the current segment set = segments in the latest filing; older names (before a re-segmentation) are kept but flagged */
    var latest = rows.length ? rows[rows.length - 1].accn : null, cur = {};
    var BR = { seg: 1, prod: 1, geo: 1 }, lastOf = {};
    rows.forEach(function (r) { if (BR[r.role]) lastOf[r.role] = r.accn; });   /* each breakdown's own latest filing (a 10-Q may omit geography) */
    rows.forEach(function (r) { if (BR[r.role] && r.accn === lastOf[r.role]) cur[r.role === "seg" ? r.seg : r.role + ":" + r.sub] = 1; });
    Object.keys(names).forEach(function (id) { names[id].current = !BR[names[id].role] || !!cur[id]; });
    /* how the segments are drawn: all current segment names are places -> the company is organised by region */
    var sn = Object.keys(names).filter(function (id) { return names[id].role === "seg" && names[id].current; }).map(function (id) { return names[id].name; });
    var basis = sn.length && sn.every(function (n) { return GEO_NAME.test(n); }) ? "geo" : "business";
    return { names: names, annual: A, quarters: Q, latest: latest, basis: basis };
  }

  /* convenience: series for one metric over the period ends present, segments in descending order of the latest value */
  function table(M, key, view, role) {
    role = role || "seg";
    var T = view === "q" ? M.quarters : M.annual, ends = {};
    Object.keys(T).forEach(function (id) { var x = T[id][key]; if (x && M.names[id] && (M.names[id].role === role || role === "seg" && M.names[id].role !== "prod" && M.names[id].role !== "geo")) Object.keys(x).forEach(function (e) { ends[e] = 1; }); });
    ends = Object.keys(ends).sort();
    var ids = Object.keys(M.names).filter(function (id) { return M.names[id].role === role && M.names[id].current && T[id] && T[id][key] && Object.keys(T[id][key]).length; });
    /* drop roll-up members when their parts are also tagged (e.g. "Products" beside iPhone / Mac / iPad; "Total international" beside its regions) */
    var roll = function (id) { var m = M.names[id].mem || ""; return /^us-gaap:ProductMember$|Total|Aggregate|AllCountries|AllRegions/i.test(m) || /^us-gaap:NonUsMember$/.test(m); };
    if (role !== "seg" && ids.filter(function (id) { return !roll(id); }).length >= 2) ids = ids.filter(function (id) { return !roll(id); });
    var last = ends[ends.length - 1];
    ids.sort(function (a, b) { var x = T[a][key][last], y = T[b][key][last]; return (y ? y.v : -1e30) - (x ? x.v : -1e30); });
    return { ends: ends, ids: ids, cell: function (id, e) { return T[id] && T[id][key] && T[id][key][e] || null; },
      recon: role !== "seg" ? [] : Object.keys(M.names).filter(function (id) { var r = M.names[id].role; return (r === "elim" || r === "corp") && M.names[id].current && T[id] && T[id][key]; }),
      total: role !== "seg" ? null : Object.keys(M.names).filter(function (id) { return M.names[id].role === "tot" && T[id] && T[id][key]; })[0] || null };
  }

  /* does this filing set carry a breakdown with at least two lines? */
  function hasBreak(M, role) { return ["a", "q"].some(function (v) { return table(M, "rev", v, role).ids.length >= 2; }); }
  var API = { parse: parse, extract: extract, merge: merge, table: table, label: label, hasBreak: hasBreak };
  root.SEGENGINE = API;
  if (typeof module !== "undefined" && module.exports) module.exports = API;
})(typeof window !== "undefined" ? window : this);

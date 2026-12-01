/* Rolling value labels for every line chart in the app.
   · At rest each line carries a tag with its latest value at the right edge (price, EMAs, any series).
   · On hover the tags roll to the values under the cursor, with a dot on each line; leaving the chart puts them back to the latest.
   · Charts that publish their own data (data-rl JSON: the grain and tile price charts) get exact values.
   · Other SVG line charts are read from their own y-axis: tick labels matched to gridlines give the scale. If the scale can't be
     read cleanly (no numeric axis, two axes, log scale) the chart gets no tags — a wrong number is worse than none.
   Re-rendered charts (zoom, range, refresh) are picked up again, so tags always follow what's on screen. */
(function (root) {
  "use strict";
  var doc = root.document, NS = "http://www.w3.org/2000/svg";
  function num(t) { t = String(t || "").trim().replace(/−/g, "-").replace(/,/g, "");
    var m = /^([$€£]?)([+-]?\d+(?:\.\d+)?)([%¢kKmMbB]?|bp)$/.exec(t); if (!m) return null;
    return { v: +m[2], d: (m[2].split(".")[1] || "").length, p: m[1], s: m[3] }; }
  function el(n, a) { var e = doc.createElementNS(NS, n); for (var k in a) e.setAttribute(k, a[k]); return e; }
  function noTf(e, svg) { for (var p = e; p && p !== svg; p = p.parentNode) if (p.getAttribute && p.getAttribute("transform")) return false; return true; }
  function pts(e) {
    var s, out = [];
    if (e.tagName === "polyline") s = e.getAttribute("points") || "";
    else { s = e.getAttribute("d") || ""; if (/[^MLml\d\s.,eE+-]/.test(s) || /[ml]/.test(s)) return null; s = s.replace(/[ML]/g, " "); }
    var n = s.trim().split(/[\s,]+/).map(Number); if (n.length < 4 || n.some(isNaN)) return null;
    for (var i = 0; i + 1 < n.length; i += 2) out.push([n[i], n[i + 1]]);
    for (i = 1; i < out.length; i++) if (out[i][0] < out[i - 1][0] - 0.01) return null;   /* time runs left to right */
    return out;
  }
  function colorOf(e) { var c = e.getAttribute("stroke") || (e.style && e.style.stroke) || ""; if (!c || /^var\(|currentColor/.test(c)) c = getComputedStyle(e).stroke; return c && c !== "none" ? c : "#9aa7b4"; }

  /* ---- read a chart: exact (data-rl) or from its own axis ---- */
  function model(svg) {
    var vb = svg.viewBox && svg.viewBox.baseVal; if (!vb || !vb.width) return null;
    var raw = svg.getAttribute("data-rl");
    if (raw) { try { var J = JSON.parse(raw); } catch (x) { return null; }
      var Y = function (v) { return J.T + (J.hi - v) / (J.hi - J.lo) * J.ph; };
      return { vb: vb, exact: 1, pct: J.pct, pl: J.pl, gx: J.gx, gw: J.gw, d: J.d, pre: J.pre || "", suf: J.suf || "",
        S: J.s.map(function (s) { return { n: s.n, c: s.c, main: s.main, P: J.x.map(function (x, i) { return s.v[i] == null ? null : [x, Y(s.v[i]), s.v[i]]; }).filter(Boolean) }; }).filter(function (s) { return s.P.length; }) }; }
    /* inferred */
    var lines = [].filter.call(svg.querySelectorAll("polyline,path"), function (e) {
      if (e.closest(".rl") || !noTf(e, svg)) return false; var f = e.getAttribute("fill"); if (e.tagName === "path" && f !== "none" && getComputedStyle(e).fill !== "none") return false;
      return true; }).map(function (e) { return { e: e, p: pts(e) }; }).filter(function (o) { return o.p && o.p.length >= 4 && o.p[o.p.length - 1][0] - o.p[0][0] > vb.width * 0.3; });
    if (!lines.length) return null;
    var grid = [].filter.call(svg.querySelectorAll("line"), function (l) { return noTf(l, svg) && Math.abs(+l.getAttribute("y1") - +l.getAttribute("y2")) < 0.01 && Math.abs(+l.getAttribute("x2") - +l.getAttribute("x1")) > vb.width * 0.4; })
      .map(function (l) { return +l.getAttribute("y1"); });
    var groups = {};
    [].forEach.call(svg.querySelectorAll("text"), function (t) {
      if (!noTf(t, svg) || t.closest(".rl")) return; var q = num(t.textContent); if (!q) return;
      var bb; try { bb = t.getBBox(); } catch (x) { return; } if (!bb.height) return;
      var cy = bb.y + bb.height / 2, gy = null, best = 9;
      grid.forEach(function (y) { var dd = Math.abs(y - cy); if (dd < best) { best = dd; gy = y; } });
      var ax = t.getAttribute("x"), key = ax != null && !/\s/.test(ax.trim()) ? Math.round(+ax / 6) : Math.round((getComputedStyle(t).textAnchor === "end" ? bb.x + bb.width : bb.x) / 6);
      (groups[key] = groups[key] || []).push({ y: gy != null ? gy : cy, ex: gy != null, q: q });
    });
    var fits = Object.keys(groups).map(function (k) { var G = groups[k]; if (G.length < 3) return null;
      var ys = {}; G = G.filter(function (g) { if (ys[g.y]) return false; ys[g.y] = 1; return true; }); if (G.length < 3) return null;
      /* an axis: same units throughout, evenly stepped values (allowing for the labels' rounding) */
      if (G.some(function (g) { return g.q.p !== G[0].q.p || g.q.s !== G[0].q.s; })) return null;
      G.sort(function (x, y) { return x.y - y.y; }); var dm = Math.max.apply(null, G.map(function (g) { return g.q.d; })), tol = Math.pow(10, -dm) * 1.01 + 1e-9;
      var st = (G[G.length - 1].q.v - G[0].q.v) / (G.length - 1); if (G.some(function (g, j) { return j && Math.abs(g.q.v - G[j - 1].q.v - st) > tol; })) return null;
      var n = G.length, sx = 0, sy = 0, sxx = 0, sxy = 0; G.forEach(function (g) { sx += g.y; sy += g.q.v; sxx += g.y * g.y; sxy += g.y * g.q.v; });
      var b = (n * sxy - sx * sy) / (n * sxx - sx * sx), a = (sy - b * sx) / n; if (!isFinite(b) || b >= 0) return null;   /* values rise upward */
      var vals = G.map(function (g) { return g.q.v; }), rng = Math.max.apply(null, vals) - Math.min.apply(null, vals);
      if (!rng || G.some(function (g) { return Math.abs(a + b * g.y - g.q.v) > rng * 0.004; })) return null;   /* linear, and the ticks agree */
      var ex = G.every(function (g) { return g.ex; }), dmax = Math.max.apply(null, G.map(function (g) { return g.q.d; }));
      return { a: a, b: b, d: Math.min(4, dmax + (ex ? 1 : 0)), pre: G[0].q.p, suf: G[0].q.s, sig: vals.sort().join() }; }).filter(Boolean);
    var uniq = {}; fits.forEach(function (f) { uniq[f.sig] = f; }); var keys = Object.keys(uniq);
    if (keys.length !== 1) return null;   /* none, or two different axes: can't tell which line belongs to which */
    var F = uniq[keys[0]];
    return { vb: vb, d: F.d, pre: F.pre, suf: F.suf, gx: null, pct: /%|bp/.test(F.suf) ? 0 : 1,
      S: lines.map(function (o, j) { return { n: "", c: colorOf(o.e), main: j === lines.length - 1, P: o.p.map(function (p) { return [p[0], p[1], F.a + F.b * p[1]]; }) }; }) };
  }

  function fmt(M, v) { var s = Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: M.d, maximumFractionDigits: M.d }); return (v < 0 ? "−" : "") + M.pre + s + M.suf; }
  function at(P, x) {   /* the point nearest x (binary search on a sorted run) */
    if (!P.length) return null; var lo = 0, hi = P.length - 1; while (hi - lo > 1) { var m = (lo + hi) >> 1; if (P[m][0] < x) lo = m; else hi = m; }
    return Math.abs(P[lo][0] - x) <= Math.abs(P[hi][0] - x) ? lo : hi; }

  function draw(svg, x) {
    var M = svg._rlm; if (!M) return; var g = svg.querySelector(":scope > g.rl"); if (g) g.remove();
    var vb = M.vb, br = svg.getBoundingClientRect(), sc = vb.width / Math.max(1, br.width), sy = svg.getAttribute("preserveAspectRatio") === "none" ? vb.height / Math.max(1, br.height) : sc;
    var fs = 10.5 * sc, h = 15 * sy, fy = 10.5 * sy;
    g = el("g", { "class": "rl", "pointer-events": "none" });
    var tags = M.S.map(function (s) { var j = x == null ? s.P.length - 1 : at(s.P, x), p = j == null || j < 0 ? null : s.P[j]; return p && { s: s, p: p, y: p[1], q: j > 0 ? s.P[j - 1][2] : null }; }).filter(Boolean);
    if (!tags.length) return;
    /* stack tags so they never overlap; the main series keeps its exact spot when it can */
    tags.sort(function (a, b) { return a.y - b.y; });
    for (var i = 1; i < tags.length; i++) if (tags[i].y - tags[i - 1].y < h + sy) tags[i].y = tags[i - 1].y + h + sy;
    var over = tags[tags.length - 1].y + h / 2 - (vb.y + vb.height); if (over > 0) tags.forEach(function (t) { t.y -= over; });
    tags.forEach(function (t) {
      var txt = fmt(M, t.p[2]), w = (txt.length * 6.4 + 10) * sc;
      var ww = M.gw != null ? Math.max(M.gw, w) : w, gx = M.gx != null ? Math.min(M.gx, vb.x + vb.width - ww) : vb.x + vb.width - w - sc;
      if (x != null) g.appendChild(el("circle", { cx: t.p[0], cy: t.p[1], r: 3.2 * sc, fill: t.s.c, stroke: "var(--panel,#fff)", "stroke-width": 1.2 * sc }));
      g.appendChild(el("rect", { x: gx, y: t.y - h / 2, width: ww, height: h, rx: 3 * sc, fill: t.s.c, opacity: t.s.main ? 1 : 0.92 }));
      var tx = el("text", { x: gx + ww / 2, y: t.y + fy * 0.36, "text-anchor": "middle", "font-size": fs, "font-family": "IBM Plex Mono,monospace", "font-weight": t.s.main ? 700 : 600, fill: "#0d1117" });
      if (Math.abs(sy - sc) > 1e-6) tx.setAttribute("transform", "translate(" + (gx + ww / 2) + " " + (t.y + fy * 0.36) + ") scale(" + (1) + " " + (sy / sc) + ") translate(" + -(gx + ww / 2) + " " + -(t.y + fy * 0.36) + ")");
      tx.textContent = txt; g.appendChild(tx);
      /* % change on the day, beside the main line's tag (rolls with the hover) */
      if (t.s.main && t.q > 0 && t.p[2] > 0 && M.pct !== 0) { var pc = M.pl != null && t.p === t.s.P[t.s.P.length - 1] ? M.pl : (t.p[2] - t.q) / Math.abs(t.q) * 100, pt = (pc > 0 ? "+" : pc < 0 ? "−" : "") + Math.abs(pc).toFixed(2) + "%", cw = (pt.length * 6.4 + 10) * sc, cx = gx - cw - 2 * sc;
        g.appendChild(el("rect", { x: cx, y: t.y - h / 2, width: cw, height: h, rx: 3 * sc, fill: pc > 0 ? "#3fb97f" : pc < 0 ? "#ff6b62" : "#9aa7b4" }));
        var tp = el("text", { x: cx + cw / 2, y: t.y + fy * 0.36, "text-anchor": "middle", "font-size": fs, "font-family": "IBM Plex Mono,monospace", "font-weight": 700, fill: "#0d1117" });
        if (Math.abs(sy - sc) > 1e-6) tp.setAttribute("transform", "translate(" + (cx + cw / 2) + " " + (t.y + fy * 0.36) + ") scale(1 " + (sy / sc) + ") translate(" + -(cx + cw / 2) + " " + -(t.y + fy * 0.36) + ")");
        tp.textContent = pt; g.appendChild(tp); }
    });
    svg.appendChild(g);
  }

  function setup(svg) {
    if (svg._rl === svg.getAttribute("data-rl") + "|" + svg.childElementCount) return;
    var r = svg.getBoundingClientRect(); if (r.width < 260 || r.height < 90) return;
    var g = svg.querySelector(":scope > g.rl"); if (g) g.remove();
    svg._rlm = model(svg); svg._rl = svg.getAttribute("data-rl") + "|" + svg.childElementCount;
    if (svg._rlm) { draw(svg, null); svg._rl = svg.getAttribute("data-rl") + "|" + svg.childElementCount; }
  }
  function scan() { [].forEach.call(doc.querySelectorAll("svg[viewBox]"), function (s) { if (s.closest(".rl-off")) return; try { setup(s); } catch (x) {} }); }
  var t0 = 0; function soon() { clearTimeout(t0); t0 = setTimeout(scan, 250); }
  new MutationObserver(function (ms) { for (var i = 0; i < ms.length; i++) { var n = ms[i].target; if (!(n.closest && n.closest("g.rl"))) { soon(); return; } } })
    .observe(doc.documentElement, { childList: true, subtree: true });
  setInterval(scan, 5000); root.addEventListener("resize", function () { [].forEach.call(doc.querySelectorAll("svg[viewBox]"), function (s) { s._rl = null; }); soon(); });

  var cur = null;
  doc.addEventListener("pointermove", function (e) {
    var svg = e.target.closest && e.target.closest("svg[viewBox]");
    if (cur && cur !== svg) { draw(cur, null); cur = null; }
    if (!svg || svg.closest(".rl-off")) return; if (!svg._rl) try { setup(svg); } catch (x) {}
    if (!svg._rlm) return; var m = svg.getScreenCTM(); if (!m) return;
    var p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY; p = p.matrixTransform(m.inverse());
    var S = svg._rlm.S, x0 = Infinity, x1 = -Infinity; S.forEach(function (s) { if (s.P.length) { x0 = Math.min(x0, s.P[0][0]); x1 = Math.max(x1, s.P[s.P.length - 1][0]); } });
    if (p.x < x0 - 4 || p.x > x1 + 4) { if (cur) { draw(cur, null); cur = null; } return; }
    cur = svg; draw(svg, p.x);
  }, { passive: true });
  doc.addEventListener("pointerleave", function () { if (cur) { draw(cur, null); cur = null; } });
  root.RLAB = { scan: scan, model: model };
})(window);

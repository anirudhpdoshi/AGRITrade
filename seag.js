/* seag.js — one seasonality grid for the whole app, in the Bloomberg SEAG layout (owner, Dec 13 2026: "our seasonality
   must be in this format"): months down the side, one column per year, an Avg column, a Yearly row; each cell a solid
   green / red / grey block (grey when the move is within ±0.5%). Used by US Indices, the grain overviews and US earnings.
   SEAG.html(o):
     o.name, o.sub        title bar (index or contract name; measure · period)
     o.years              ["2022", …] column order
     o.cell(y, m)         → { v, c, t, p, a } or null   (v shown, c drives the colour, t = tooltip, p = to-date, a = extra attributes)
     o.avg(m)             → { v, c, t, a } or null
     o.yearly(y)          → { v, c, p } or null; omit o.yearly for no Yearly row
     o.fmt(v)             number → text (default 2 decimals, minus sign, no plus)
     o.color              false → neutral cells (for σ, range, VIX)
     o.avgLabel           header of the Avg column (default "Avg") */
(function (root) {
  "use strict";
  var doc = root.document, MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); };
  function cls(c) { return c == null || !isFinite(c) ? "sg-fl" : c >= 0.5 ? "sg-up" : c <= -0.5 ? "sg-dn" : "sg-fl"; }
  function fmt2(v) { return (v < 0 && Math.abs(v) >= 0.005 ? "−" : "") + Math.abs(v).toFixed(2); }
  function td(x, o, extra) {
    if (!x || x.v == null) return '<td class="na' + (extra ? " " + extra : "") + '"></td>';
    return '<td class="' + (o.color === false ? "sg-nt" : cls(x.c != null ? x.c : x.v)) + (extra ? " " + extra : "") + '"' + (x.t ? ' title="' + esc(x.t) + '"' : "") + (x.a ? " " + x.a : "") + ">" + (o.fmt || fmt2)(x.v) + (x.p ? "*" : "") + "</td>";
  }
  function html(o) {
    var ys = o.years || [], now = new Date(), cm = now.getMonth(), cy = String(now.getFullYear());
    var head = '<tr><th class="m"></th>' + ys.map(function (y) { return "<th>’" + String(y).slice(2) + "</th>"; }).join("") + (o.avg ? '<th class="av">' + esc(o.avgLabel || "Avg") + "</th>" : "") + "</tr>";
    var body = MON.map(function (mn, m) {
      return "<tr" + (m === cm ? ' class="now"' : "") + '><th class="m">' + mn + "</th>" + ys.map(function (y) { return td(o.cell(y, m), o, String(y) === cy && m === cm ? "cur" : ""); }).join("") +
        (o.avg ? td(o.avg(m), o, "av") : "") + "</tr>";
    }).join("");
    var foot = o.yearly ? '<tr class="yrow"><th class="m">Yearly</th>' + ys.map(function (y) { return td(o.yearly(y), { fmt: o.fmt }, ""); }).join("") + (o.avg ? '<td class="av na"></td>' : "") + "</tr>" : "";
    return '<div class="seag-wrap">' + (o.name ? '<div class="seag-hd"><b>' + esc(o.name) + "</b>" + (o.sub ? "<span>" + esc(o.sub) + "</span>" : "") + "</div>" : "") +
      '<div class="tbl-scroll"><table class="ix-seag no-tx no-nf"><thead>' + head + "</thead><tbody>" + body + foot + "</tbody></table></div></div>";
  }
  if (!doc.getElementById("seag-css")) {
    var css = doc.createElement("style"); css.id = "seag-css";
    css.textContent = ".seag-wrap{display:inline-block;max-width:100%;border:2px solid #e8a33d;border-radius:6px;background:#0b1626;padding:0 0 6px;vertical-align:top}" +
      ".seag-hd{display:flex;align-items:baseline;flex-wrap:wrap;gap:4px 10px;padding:7px 10px 6px;background:linear-gradient(180deg,#1d4f8f,#163d70);border-radius:4px 4px 0 0}.seag-hd b{font:700 15px 'IBM Plex Sans',sans-serif;color:#fff}.seag-hd span{font-size:12px;color:#cfe0ff}" +
      "table.ix-seag{border-collapse:separate;border-spacing:3px;margin:2px 4px;font:700 13.5px 'IBM Plex Sans',sans-serif;font-variant-numeric:tabular-nums}" +
      "table.ix-seag th{text-transform:none;letter-spacing:0;color:#e9eef6;font-weight:700;font-size:13px;padding:3px 6px;text-align:center;background:none;border:0}table.ix-seag th.m{text-align:left;padding-right:10px}" +
      "table.ix-seag td{min-width:52px;padding:5px 7px;text-align:center;color:#fff;border-radius:2px;border:0;cursor:default}table.ix-seag td[data-utcell]{cursor:pointer}" +
      "table.ix-seag td.sg-up{background:#1f9e3a}table.ix-seag td.sg-dn{background:#d42d2d}table.ix-seag td.sg-fl{background:#4b5563}table.ix-seag td.sg-nt{background:#1c2a3e;color:#dbe6f3}table.ix-seag td.na{background:transparent}" +
      "table.ix-seag td.av,table.ix-seag th.av{border-left:3px solid #0b1626}table.ix-seag th.av{background:#1c2a3e;border-radius:2px}" +
      "table.ix-seag tr.now th.m{color:#f6c445}table.ix-seag td.cur:not(.na),table.ix-seag td.sel{outline:2px solid #f6c445;outline-offset:-2px}table.ix-seag tr.yrow td,table.ix-seag tr.yrow th{border-top:6px solid #0b1626}" +
      "html[data-theme=light] .seag-wrap{background:#f4f6fa}html[data-theme=light] table.ix-seag th{color:#1b2533}html[data-theme=light] table.ix-seag td.sg-nt,html[data-theme=light] table.ix-seag th.av{background:#e3e8f0;color:#1b2533}" +
      "html[data-theme=light] table.ix-seag td.av,html[data-theme=light] table.ix-seag th.av,html[data-theme=light] table.ix-seag tr.yrow td,html[data-theme=light] table.ix-seag tr.yrow th{border-color:#f4f6fa}";
    doc.head.appendChild(css);
  }
  root.SEAG = { html: html, cls: cls, fmt: fmt2, MON: MON };
})(window);

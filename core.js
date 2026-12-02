/* core.js — helpers shared by every desk script. Loaded first (synchronously, in <head>).
   esc(): the single HTML-escape used for everything written into the page. It escapes & < > " and turns
   null / undefined into "" — safe for both element text and double-quoted attribute values. */
var DeskCore = (function () {
  var MAP = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return MAP[c]; }); }
  /* key grain reports (owner, Dec 1 2026): USDA, CFTC and Statistics Canada releases that move grains are marked important everywhere */
  var KR = /\bUSDA\b|WASDE|Crop Progress|Export (Sales|Inspections)|Grain Stocks|Acreage|Prospective Plantings|Cattle on Feed|Commitments of Traders|\bCFTC\b|\bCOT\b|StatCan|Statistics Canada|field crop|stocks of principal|Crop Production|Small Grains|first notice|option expir/i;
  function keyReport(e) { if (!e) return false; if (e.kind === "desk" || e.kind === "market" || /\brefresh\b|session opens|session closes/i.test(String(e.label || e.lb || ""))) return false; if (/^(wasde|usda|cftc|ca|contract|oaba)$/.test(e.kind || "")) return true; return KR.test(String(e.label || e.lb || e.txt || e)); }
  return { esc: esc, keyReport: keyReport };
})();
if (typeof module !== "undefined" && module.exports) module.exports = DeskCore;

/* seg-engine: segment rows from a small XBRL instance, Q4 derived as full year − nine months, reconciling lines kept apart */
const S = require("../seg-engine.js"), assert = require("assert");
const ctx = (id, s, e, seg, cons) => `<xbrli:context id="${id}"><xbrli:entity><xbrli:segment>${seg ? `<xbrldi:explicitMember dimension="us-gaap:StatementBusinessSegmentsAxis">${seg}</xbrldi:explicitMember>` : ""}${cons ? `<xbrldi:explicitMember dimension="srt:ConsolidationItemsAxis">${cons}</xbrldi:explicitMember>` : ""}</xbrli:segment></xbrli:entity><xbrli:period><xbrli:startDate>${s}</xbrli:startDate><xbrli:endDate>${e}</xbrli:endDate></xbrli:period></xbrli:context>`;
const fact = (c, ctxId, v) => `<${c} contextRef="${ctxId}" unitRef="usd" decimals="-6">${v}</${c}>`;
const xml = "<xbrl>" + [ctx("fy", "2025-01-01", "2025-12-31", "FoodAndFeedMember", "srt:OperatingSegmentsMember"), ctx("n9", "2025-01-01", "2025-09-30", "FoodAndFeedMember", "srt:OperatingSegmentsMember"),
  ctx("fyb", "2025-01-01", "2025-12-31", "x:BioMember"), ctx("el", "2025-01-01", "2025-12-31", null, "srt:IntersegmentEliminationMember"), ctx("co", "2025-01-01", "2025-12-31", null, "us-gaap:CorporateNonSegmentMember")].join("") +
  fact("us-gaap:Revenues", "fy", "1000") + fact("us-gaap:Revenues", "n9", "700") + fact("us-gaap:RevenueFromContractWithCustomerExcludingAssessedTax", "fy", "990") + fact("x:SegmentOperatingProfit", "fy", "120") +
  fact("us-gaap:Revenues", "fyb", "400") + fact("us-gaap:Revenues", "el", "-50") + fact("us-gaap:OperatingIncomeLoss", "co", "-30") + "</xbrl>";
const rows = S.extract(S.parse(xml), { form: "10-K", accn: "0000000001-26-000001", filed: "2026-02-01" }), M = S.merge([rows]);
const T = S.table(M, "rev", "a");
assert.deepStrictEqual(T.ids, ["FoodAndFeedMember", "BioMember"]);
assert.strictEqual(T.cell("FoodAndFeedMember", "2025-12-31").v, 1000, "Revenues outranks the contract-revenue concept");
assert.strictEqual(M.names["FoodAndFeedMember"].name, "Food and Feed");
assert.strictEqual(M.quarters["FoodAndFeedMember"].rev["2025-12-31"].v, 300, "Q4 = full year − nine months");
assert.strictEqual(M.quarters["FoodAndFeedMember"].rev["2025-12-31"].how, "CALCULATED");
assert.strictEqual(S.table(M, "op", "a").cell("FoodAndFeedMember", "2025-12-31").v, 120, "custom segment-profit concept is read");
assert.ok(T.recon.some((id) => M.names[id].role === "elim"), "intersegment eliminations kept as a reconciling line");
assert.ok(S.table(M, "op", "a").recon.some((id) => M.names[id].name === "Corporate / unallocated"));
console.log("seg-engine ok");

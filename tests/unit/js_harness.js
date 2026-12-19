/* QA harness: loads the desk's browser modules in a sandboxed VM (stubbed DOM, no network) and prints the results of
   one calculation as JSON, so the Python tests can compare them with independent reference implementations.
   Usage: node tests/unit/js_harness.js <command> <json-args>
     sdr-stats   {"pts": [[date, close], ...]}                 -> SDR.stats (σ of the last 20 returns)
     sdr-tdays   {"from": "...", "to": "...", "cal": "grain"}   -> SDR.tdays
     sdr-expiry  {"rule": "us3f", "base": "...", "cal": "us"}   -> SDR.defExpiry
     fwd-price   {"spot": 1.44, "us": {...}, "ca": {...}, "trade": "YYYY-MM-DD"}  -> FWD.price legs
     fwd-desk    {... same as fwd-price, "inv": false, "h1": {...}}            -> FWDDESK.model rows
     ma-series   {"c": [...], "n": 20, "type": "ema"}           -> MACORE.series
     mkt         {"t": epochMs}                                 -> MKT.us / usSess / fut / et
*/
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm");
const ROOT = path.resolve(__dirname, "..", "..");

function sandbox() {
  const el = () => ({ style: {}, setAttribute() {}, appendChild() {}, addEventListener() {}, classList: { add() {}, remove() {}, toggle() {} }, querySelectorAll: () => [], querySelector: () => null });
  const doc = { createElement: el, head: el(), body: el(), documentElement: el(), addEventListener() {}, querySelectorAll: () => [], querySelector: () => null, getElementById: () => null, hidden: false };
  const store = {};
  const w = {
    document: doc, console, Intl, Math, Date, JSON, Object, Array, Number, String, isFinite, parseFloat, parseInt, Promise,
    localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } },
    setInterval: () => 0, setTimeout: () => 0, clearTimeout() {}, clearInterval() {}, addEventListener() {}, dispatchEvent() {},
    fetch: () => Promise.reject(new Error("network disabled in QA harness")),
    MutationObserver: function () { this.observe = () => {}; this.disconnect = () => {}; },
    CustomEvent: function () {}, getComputedStyle: () => ({}), requestAnimationFrame: () => 0,
  };
  w.window = w; w.self = w; w.globalThis = w;
  return vm.createContext(w);
}
function load(ctx, file) { vm.runInContext(fs.readFileSync(path.join(ROOT, file), "utf8"), ctx, { filename: file }); }

const cmd = process.argv[2], args = JSON.parse(process.argv[3] || "{}");
const ctx = sandbox();
let out;
if (cmd.indexOf("sdr") === 0) {
  load(ctx, "market-hours.js"); load(ctx, "sdrange.js");
  const S = ctx.SDR;
  if (cmd === "sdr-stats") { const r = S.stats(args.pts); out = r && { sd: r.sd, base: r.base, from: r.from, px: r.px, n: r.r.length, returns: r.r.map(x => x.v) }; }
  else if (cmd === "sdr-tdays") out = S.tdays(args.from, args.to, args.cal);
  else if (cmd === "sdr-expiry") out = S.defExpiry(args.rule, args.base, args.cal);
} else if (cmd === "fwd-price" || cmd === "fwd-desk") {
  const F = require(path.join(ROOT, "fwd.js"));
  const [y, m, d] = args.trade.split("-").map(Number);
  const res = F.price({ spot: args.spot, us: args.us, ca: args.ca, trade: F.utc(y, m, d) });
  if (cmd === "fwd-price") out = { spotDate: res.spotDate && res.spotDate.toISOString().slice(0, 10), legs: res.legs.map(l => ({ t: l.t, vd: l.vd.toISOString().slice(0, 10), days: l.days, F: l.F, pts: l.pts, rUSD: l.rUSD, rCAD: l.rCAD })) };
  else {
    ctx.FWD = F; load(ctx, "fwddesk.js");
    const D = ctx.FWDDESK; D.state.inv = !!args.inv;
    let h1 = null;
    if (args.h1) { const hr = F.price({ spot: args.h1.spot, us: args.h1.us, ca: args.h1.ca, trade: F.utc(...args.h1.trade.split("-").map(Number)) }); h1 = { spot: args.h1.spot, date: args.h1.trade, by: {} }; hr.legs.forEach(l => { h1.by[l.t] = l; }); }
    const M = D.model(res, h1);
    out = { S: M.S, spotDod: M.spotDod, rows: M.rows.map(r => ({ t: r.t, raw: r.raw, days: r.days, F: r.F, pts: r.pts, dod: r.dod, carry: r.carry, roll: r.roll == null ? null : r.roll, next: r.next || null, depth: r.depth })) };
  }
} else if (cmd === "ma-series") {
  load(ctx, "ma-core.js"); out = ctx.MACORE.series(args.c, args.n, args.type);
} else if (cmd === "mkt") {
  load(ctx, "market-hours.js"); const M = ctx.MKT, t = new Date(args.t);
  out = { us: !!M.us(t), sess: M.usSess ? M.usSess(t) : null, fut: !!M.fut(t), tsx: !!M.tsx(t), grain: !!M.grain(t), fx: !!M.fx(t), nse: !!M.nse(t), et: M.et(t) };
} else { console.error("unknown command " + cmd); process.exit(2); }
process.stdout.write(JSON.stringify(out));

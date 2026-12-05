/* net-gov.js — network governor (owner, Dec 5 2026: "refresh only during market opening hours and when a request is made;
   don't pull data or load the app unless a tab is opened or clicked").
   Wraps window.fetch for GET requests. The first read of each data file in a visit always goes to the network. A repeat
   read (a module's timer) goes to the network only when all of these hold:
     - the page is visible (not a background browser tab or a minimised window);
     - the market that file belongs to is open, or closed less than 45 minutes ago (so the closing print still lands);
     - the tab that shows it is open, for files only one tab uses.
   Otherwise the module gets the copy it already has, and nothing leaves the browser. A click or key press on the page
   counts as a request: for the next 4 seconds every read goes to the network, so opening a tab or pressing a refresh
   control always shows the latest file. NET_GOV.stats() reports what was sent and what was served from memory. */
(function (root) {
  "use strict";
  var F = root.fetch; if (!F) return;
  var C = {}, ACT = 0, S = { net: 0, held: 0, by: {} }, GRACE = 45 * 60000;
  function key(u) { return u.replace(/([?&])(t|_|cb|ts|nocache)=[^&#]*/g, "$1").replace(/[?&]+$/, "").replace(/\?&/, "?"); }
  function open(fn) { var M = root.MKT; if (!M) return true; var n = Date.now();
    return fn.some(function (k) { try { return M[k] && (M[k](n) || M[k](n - GRACE)); } catch (e) { return true; } }); }
  var ANY = ["fx", "fut", "grain", "us", "bond", "nse"];
  var RULES = [
    [/india|nse|bse|nifty/i, ["nse"]],
    [/\/live\.json|live\/live|grain|cues|spread|crop|wasde/i, ["grain", "fut", "fx"]],
    [/usx|svol|gex|mcap|indices|optflow|chain|earnings|breakouts|ranges|us_market|history/i, ["us", "grain"]],
    [/treasury|yield|debt/i, ["bond", "us"]]
  ];
  var PANELS = [[/earnings\/(earnings|market)\.json/, ["earnings", "usmkt"]], [/health\/health\.json/, ["health"]], [/policy(intel)?\/policy\.json|contents\/policy\.json/, ["policy"]]];
  function sessions(u) { for (var i = 0; i < RULES.length; i++) if (RULES[i][0].test(u)) return RULES[i][1]; return ANY; }
  function panelOpen(u) { for (var i = 0; i < PANELS.length; i++) if (PANELS[i][0].test(u)) return PANELS[i][1].some(function (p) { var e = root.document.getElementById("panel-" + p); return e && e.classList.contains("active"); }); return true; }
  function asked() { return Date.now() - ACT < 4000; }
  ["click", "keydown", "touchend", "pointerup"].forEach(function (ev) { root.addEventListener(ev, function (e) { if (e.isTrusted !== false) ACT = Date.now(); }, true); });
  function allowed(k) {
    if (!C[k] || asked()) return true;
    if (root.document.hidden) return false;
    return open(sessions(k)) && panelOpen(k);
  }
  function served(k) { var c = C[k]; S.held++; S.by[k] = (S.by[k] || 0) + 1;
    return Promise.resolve(new Response(c.body, { status: 200, statusText: "OK", headers: c.h })); }
  root.fetch = function (u, o) {
    var s = typeof u === "string" ? u : (u && u.url) || "";
    if (!s || (o && o.method && o.method !== "GET") || /^(data|blob):/.test(s)) return F.apply(this, arguments);
    var k = key(s);
    if (!allowed(k)) return served(k);
    S.net++;
    return F.apply(this, arguments).then(function (r) {
      if (r && r.status === 200 && !r.headers.get("x-gov")) {
        var h = {}; ["content-type", "etag", "last-modified"].forEach(function (n) { var v = r.headers.get(n); if (v) h[n] = v; }); h["x-gov"] = "memory";
        r.clone().text().then(function (b) { C[k] = { body: b, h: h, t: Date.now() }; }).catch(function () {});
      } else if (r && r.status === 304 && C[k]) { C[k].t = Date.now(); }
      return r;
    });
  };
  root.NET_GOV = { stats: function () { return { network: S.net, served_from_memory: S.held, by: S.by }; }, allowed: allowed, open: function () { return open(ANY); } };
})(window);

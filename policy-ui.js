/* Policy tab — Central Bank Policy Intelligence (Fed, ECB, BoE, BoC, BoJ).
   Reads policy.json from the `policyintel` branch (built by scripts/policy_intel.py from the banks' own sites).
   Four views: calendar · stance monitor · transcript intelligence · policy & markets.
   Rhetoric scores are inferences from the text; market pricing is observed data — the two are always shown apart. */
(function () {
  "use strict";
  var P = document.getElementById("panel-policy"); if (!P) return;
  var REPO = "anirudhpdoshi/AGRITrade", API = "https://api.github.com/repos/" + REPO + "/contents/policy.json?ref=policyintel",
      RAW = "https://raw.githubusercontent.com/" + REPO + "/policyintel/policy.json", TZ = "America/Toronto";
  var J = null, err = null, etag = "", lastTry = 0;
  var V = (function () { try { return JSON.parse(localStorage.getItem("desk.policyView") || "{}"); } catch (e) { return {}; } })();
  V.sub = V.sub || "monitor"; V.bank = V.bank || "all"; V.sort = V.sort || "date";
  function save() { try { localStorage.setItem("desk.policyView", JSON.stringify(V)); } catch (e) {} }
  function esc(s) { return DeskCore.esc(s); }
  function fl(cc) { try { return window.WORLD && WORLD.flag ? WORLD.flag(cc) : ""; } catch (e) { return ""; } }
  function bname(b) { return (J && J.banks[b] && J.banks[b].name) || b.toUpperCase(); }
  function day(iso) { return iso ? new Date(iso).toLocaleDateString("en-US", { timeZone: TZ, month: "short", day: "numeric" }) : "—"; }
  function sgn(v) { return v == null ? "—" : (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v).toFixed(1); }
  function lcls(l) { return /HAWK/.test(l || "") ? "hawk" : /DOV/.test(l || "") ? "dove" : "neu"; }
  function chg(v) { return v == null ? '<span class="neu">—</span>' : '<span class="' + (v >= 1 ? "hawk" : v <= -1 ? "dove" : "neu") + '">' + sgn(v) + (v >= 1 ? " more hawkish" : v <= -1 ? " more dovish" : " little change") + "</span>"; }
  var TYPE = { statement: "Policy statement", minutes: "Minutes / accounts", press_conference: "Press conference", speech: "Speech", testimony: "Testimony", interview: "Interview" };

  function poll(force) {
    if (window.DESK_LOCKED) return; if (!force && Date.now() - lastTry < 60000) return; lastTry = Date.now();
    var h = { Accept: "application/vnd.github.raw+json" }; if (etag) h["If-None-Match"] = etag;
    fetch(API, { headers: h, cache: "no-store" }).then(function (r) { if (r.status === 304) return null; if (!r.ok) throw r.status; etag = r.headers.get("ETag") || ""; return r.json(); })
      .then(function (j) { if (j) { J = j; err = null; render(); } })
      .catch(function () { fetch(RAW + "?t=" + Date.now(), { cache: "no-store" }).then(function (r) { if (!r.ok) throw r.status; return r.json(); })
        .then(function (j) { J = j; err = null; render(); }).catch(function () { err = 1; if (!J) render(); }); });
  }
  function docs() { return ((J && J.docs) || []).filter(function (d) { return V.bank === "all" || d.bank === V.bank; }); }
  function calTime(c) { if (!c.time || !window.zonedMs) return null; var p = c.date.split("-"), h = c.time.split(":"), tz = c.tz === "Europe/Frankfurt" ? "Europe/Berlin" : c.tz;
    try { return zonedMs(+p[0], +p[1], +p[2], +h[0], +h[1], tz); } catch (e) { return null; } }

  /* ---------- top strip: one card per bank ---------- */
  /* NEW markers (owner, Nov 18 2026): anything published in the last 24 h that you have not opened yet */
  var SEEN = {}; try { SEEN = JSON.parse(localStorage.getItem("desk.pi.seen") || "{}"); } catch (e) {}
  function isNew(d) { return !!(d && d.published_at && Date.now() - Date.parse(d.published_at) < 864e5 && !SEEN[d.id]); }
  function seen(id) { SEEN[id] = Date.now(); try { localStorage.setItem("desk.pi.seen", JSON.stringify(SEEN)); } catch (e) {} }
  function newOf(b) { return docs().filter(function (d) { return (!b || d.bank === b) && isNew(d); }); }
  var DOT = '<i class="pi-dot" aria-label="new"></i>';
  function who(d) { if (d.speaker && !/^unattributed$/i.test(d.speaker)) return d.speaker; var m = /^([A-Z][A-Za-z'’-]+),\s/.exec(d.title || ""); return m ? m[1] : d.speaker || ""; }
  function freshHTML() {   /* the latest committee documents, up top, in a few lines */
    var F = docs().filter(function (d) { return Date.now() - Date.parse(d.published_at || 0) < 864e5 && (d.type === "minutes" || d.type === "statement") && (V.bank === "all" || d.bank === V.bank); })
      .sort(function (a, b) { return (b.published_at || "") < (a.published_at || "") ? -1 : 1; }).slice(0, 2);
    if (!F.length) return "";
    return F.map(function (d) {
      var pick = (d.summary || []).filter(function (x) { return /Decision|Outlook|Differing|Inflation/.test(x.topic); }).slice(0, 3);
      var g = d.guidance || {};
      return '<div class="tile wide pi-fresh' + (isNew(d) ? " is-new" : "") + '"><div class="pf-top">' + (isNew(d) ? DOT + '<span class="pf-new">NEW</span>' : '<span class="pf-new seen">LAST 24H</span>') +
        '<span class="pf-k">' + fl(J.banks[d.bank].cc) + " " + esc(bname(d.bank)) + " · " + esc(TYPE[d.type] || d.type) + '</span><span class="pf-t">' + esc(new Date(d.published_at).toLocaleString("en-US", { timeZone: TZ, month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })) + " ET</span>" +
        '<span class="pi-badge ' + lcls(d.label) + '">' + sgn(d.score) + "</span></div>" +
        '<div class="pf-h">' + esc(d.title) + "</div>" +
        (g.next_action ? '<div class="pf-g ' + (g.direction === "tighten" ? "hawk" : g.direction === "ease" ? "dove" : "neu") + '"><b>Guidance:</b> ' + esc(g.next_action) + "</div>" : "") +
        (pick.length ? '<ul class="pf-l">' + pick.map(function (x) { return "<li><b>" + esc(x.topic) + ".</b> " + esc(String(x.text).slice(0, 220)) + (String(x.text).length > 220 ? "…" : "") + "</li>"; }).join("") + "</ul>" : "") +
        '<div class="pf-a"><button data-pidoc="' + d.id + '">Read the full summary ›</button><a href="' + esc(d.url) + '" target="_blank" rel="noopener noreferrer">Official document ↗</a></div></div>';
    }).join("");
  }
  function strip() {
    var now = Date.now();
    return '<div class="pi-strip">' + Object.keys(J.banks).map(function (b) {
      var s = J.stance[b] || {}, st = s.statement, nx = (J.calendar || []).filter(function (c) { return c.bank === b && c.kind === "decision" && (calTime(c) || Date.parse(c.date + "T23:59:00Z")) > now; })[0];
      var chgS = st && s.speeches_mean != null ? s.speeches_mean - st.score : null;
      var nn = newOf(b).length;
      return '<button class="pi-card ' + (V.bank === b ? "on" : "") + (nn ? " has-new" : "") + '" data-pib="' + b + '"><div class="pi-ch">' + fl(J.banks[b].cc) + " " + esc(bname(b)) + (nn ? ' <span class="pi-nb">' + DOT + nn + " new</span>" : "") + "</div>" +
        (st ? '<div class="pi-sc ' + lcls(st.label) + '">' + sgn(st.score) + ' <small>' + esc(st.label.toLowerCase()) + "</small></div><div class=\"pi-sub\">last statement " + day(st.published_at) + "</div>" : '<div class="pi-sc neu">—</div><div class="pi-sub">no statement read yet</div>') +
        '<div class="pi-sub">' + (s.speeches_since ? s.speeches_since + " remark" + (s.speeches_since > 1 ? "s" : "") + " since: " + chg(chgS) : "no remarks since") + "</div>" +
        '<div class="pi-sub">next decision <b>' + (nx ? esc(day(nx.date + "T12:00:00Z")) : '<span title="The stored calendar has no later decision for this bank yet">not yet scheduled in the desk calendar</span>') + "</b></div></button>"; }).join("") + "</div>";
  }

  /* ---------- 1. calendar ---------- */
  function calendarHTML() {
    var now = Date.now(), rows = (J.calendar || []).filter(function (c) { return V.bank === "all" || c.bank === V.bank; });
    return '<div class="tile wide"><h2>Policy calendar <span class="h2note">— decisions, minutes and reports · official schedules as of ' + esc(J.calendar_asof) + ' (schedules can change; the source page is rechecked on each build)</span></h2>' +
      '<div class="tbl-scroll"><table class="oi-mtab pi-tab"><thead><tr><th>Bank</th><th>Date (ET)</th><th>Bank local time</th><th>Time (ET)</th><th>Event</th><th>Countdown</th></tr></thead><tbody>' +
      rows.map(function (c) { var t = calTime(c), past = t ? t < now : Date.parse(c.date + "T23:59:00Z") < now;
        return '<tr class="' + (past ? "pi-past" : "") + '"><td>' + fl(J.banks[c.bank].cc) + " " + esc(bname(c.bank)) + "</td><td>" + esc(t ? new Date(t).toLocaleDateString("en-US", { timeZone: TZ, weekday: "short", month: "short", day: "numeric" }) : new Date(c.date + "T12:00:00Z").toLocaleDateString("en-US", { timeZone: "UTC", weekday: "short", month: "short", day: "numeric" })) + "</td><td>" +
          (c.time ? esc(c.time) + " <small>" + esc(({ "Europe/Berlin": "Frankfurt", "Europe/Frankfurt": "Frankfurt" })[c.tz] || c.tz.split("/")[1].replace("_", " ")) + "</small>" : "time TBA") + "</td><td>" + (t ? new Date(t).toLocaleTimeString("en-US", { timeZone: TZ, hour: "numeric", minute: "2-digit" }) : "—") + "</td><td>" + esc(c.what) +
          (c.kind === "decision" ? ' <span class="evc" style="--ec:#e8b93d">DECISION</span>' : "") + "</td><td>" + (t && !past ? '<span class="countdown" data-t="' + t + '">' + (window.cdText ? cdText(t - now) : "") + "</span>" : past ? "done" : "") + "</td></tr>"; }).join("") +
      "</tbody></table></div></div>";
  }

  /* ---------- 2. stance monitor: one panel per bank — the committee's latest statement, then every document since, newest first ---------- */
  function monitorHTML() {
    var L = docs(), banks = Object.keys(J.banks).filter(function (b) { return V.bank === "all" || V.bank === b; });
    var panels = banks.map(function (b) {
      var D = L.filter(function (d) { return d.bank === b; }).sort(function (x, y) { return (y.published_at || "") < (x.published_at || "") ? -1 : 1; });
      var st = D.filter(function (d) { return d.type === "statement" && d.speaker === "Committee"; })[0];
      var head = '<div class="pm-h"><div class="pm-b">' + fl(J.banks[b].cc) + " <b>" + esc(bname(b)) + "</b></div>" +
        (st ? '<div class="pm-s"><span class="pi-badge ' + lcls(st.label) + '">' + sgn(st.score) + '</span> <span class="pm-l ' + lcls(st.label) + '">' + esc((st.label || "").toLowerCase()) + "</span>" +
          '<span class="pm-g">' + esc(st.guidance.next_action) + "</span><span class=\"pm-d\">statement " + esc(day(st.published_at)) + "</span></div>" : '<div class="pm-s"><span class="neu">no committee statement read yet</span></div>') + "</div>";
      var rows = D.slice(0, 5).map(function (d) {
        var sb = d.baseline.speaker || (d.type !== "statement" ? d.baseline.institution : null);
        return '<li class="pm-r' + (isNew(d) ? " is-new" : "") + '" data-pidoc="' + d.id + '" title="Open the evidence"><span class="pm-dt">' + (isNew(d) ? DOT : "") + esc(day(d.published_at)) + '</span><span class="pm-ty">' + esc(TYPE[d.type] || d.type) + "</span>" +
          '<span class="pm-ti"><span class="pm-tt"><b>' + esc(who(d)) + "</b> — " + esc(d.title) + "</span>" + (d.dissent && d.dissent.length ? '<span class="evc" style="--ec:#e8b93d">DISSENT</span>' : "") + "</span>" +
          '<span class="pm-sc"><span class="pi-badge ' + lcls(d.label) + '">' + sgn(d.score) + "</span></span>" +
          '<span class="pm-vs">' + (sb && sb.change != null ? '<span class="' + (sb.change >= 1 ? "hawk" : sb.change <= -1 ? "dove" : "neu") + '" title="' + (sb.change >= 1 ? "more hawkish" : sb.change <= -1 ? "more dovish" : "little change") + ' than ' + (d.baseline.speaker ? "this speaker\u2019s own baseline" : "the bank\u2019s statement") + '">' + sgn(sb.change) + "</span>" + ' <small>vs ' + (d.baseline.speaker ? "own" : "bank") + "</small>" : '<small class="neu">first read</small>') + "</span></li>"; }).join("");
      return '<div class="pm-card">' + head + guidanceHTML(b, D, st) + (rows ? '<ul class="pm-list">' + rows + "</ul>" : '<p class="note">No documents yet.</p>') + (D.length > 5 ? '<div class="pm-more">+' + (D.length - 5) + " older — open Transcript intelligence</div>" : "") + "</div>";
    }).join("");
    return '<div class="tile wide"><h2>Stance monitor <span class="h2note">— per bank: the committee\u2019s latest statement, then every statement, minute and speech since · score −10 dovish … +10 hawkish · click a line for the evidence</span></h2>' +
      '<div class="pm-grid">' + panels + "</div></div>";
  }

  /* Toward the next decision: every remark since the meeting statement (speech, testimony, presser), time-stamped, with its tone,
     its explicit guidance sentence and direction; then what that adds up to for the next meeting, beside market pricing. */
  function guidanceHTML(b, D, st) {
    var since = st ? D.filter(function (d) { return d.type !== "statement" && d.type !== "minutes" && (d.published_at || "") > (st.published_at || ""); }) : [];
    var nx = (J.calendar || []).filter(function (c) { return c.bank === b && c.kind === "decision" && c.date >= new Date().toISOString().slice(0, 10); }).sort(function (x, y) { return x.date < y.date ? -1 : 1; })[0];
    var DIR = { tighten: ["HIKE", "hawk"], ease: ["CUT", "dove"], hold: ["HOLD", "neu"] }, KEY = { HIKE: "tighten", CUT: "ease", HOLD: "hold" };
    function tm(iso) { return iso ? new Date(iso).toLocaleString("en-US", { timeZone: "America/Toronto", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) + " ET" : "—"; }
    var votes = { HIKE: 0, CUT: 0, HOLD: 0 }, toneD = [];
    var rows = since.map(function (d) {
      var g = d.guidance || {}, dir = DIR[g.direction], ch = d.baseline && d.baseline.institution && d.score != null ? d.score - d.baseline.institution.score : null;
      if (dir) votes[dir[0]]++; if (ch != null && d.policy_relevant !== false) toneD.push(ch);   /* off-topic talks do not move the tone read */
      return '<li class="pg-r"><span class="pg-t">' + esc(tm(d.published_at)) + '</span><span class="pg-w"><b>' + esc(who(d)) + "</b> · " + esc(TYPE[d.type] || d.type) + "</span>" +
        '<span class="pg-s"><span class="pi-badge ' + lcls(d.label) + '">' + sgn(d.score) + "</span>" + (ch != null ? ' <small class="' + (ch >= 1 ? "hawk" : ch <= -1 ? "dove" : "neu") + '">' + (ch >= 0 ? "+" : "−") + Math.abs(ch).toFixed(1) + " vs meeting</small>" : "") + "</span>" +
        (dir ? '<span class="pg-g ' + dir[1] + '">' + dir[0] + (g.conditional ? " (conditional)" : "") + "</span>" : '<span class="pg-g neu">' + (d.policy_relevant === false ? "not about policy" : "no explicit guidance") + "</span>") +
        (g.quote ? '<q class="pg-q">' + esc(g.quote) + "</q>" : "") + "</li>";
    }).join("");
    var mk = "", P = (window.DATA && DATA.fx && DATA.fx.policy) || {};
    if (b === "fed" && P.fed && P.fed[0]) { var f = P.fed[0]; mk = "Market: " + Math.round(f.hike_pct) + "% hike · " + Math.round(f.no_change_pct) + "% hold · " + Math.round(f.ease_pct) + "% cut for " + esc(f.meeting) + " (fed funds futures)"; }
    if (b === "boc" && P.corra && P.corra[0] && P.corra_now != null) { var bp = Math.round((P.corra[0].implied_rate_pct - (+P.corra_now)) * 100); mk = "Market: CORRA futures imply " + (bp > 0 ? "+" : "") + bp + " bp by " + esc(P.corra[0].month) + " (" + (bp >= 13 ? "a hike priced" : bp <= -13 ? "a cut priced" : "no change priced") + ")"; }
    var n = votes.HIKE + votes.CUT + votes.HOLD, lead = n ? Object.keys(votes).sort(function (x, y) { return votes[y] - votes[x]; })[0] : null;
    var mt = toneD.length ? toneD.reduce(function (a, c) { return a + c; }, 0) / toneD.length : null;
    var exp = !since.length ? "No remarks since the meeting yet — the statement is the latest guidance."
      : (n ? 'Remarks lean <b class="' + DIR[KEY[lead]][1] + '">' + lead + "</b> (" + votes[lead] + " of " + n + " with explicit guidance)" : "No explicit rate guidance in the remarks") +
        (mt != null ? " · tone " + (mt >= 0 ? "+" : "−") + Math.abs(mt).toFixed(1) + " vs the meeting statement (" + (mt >= 1 ? "more hawkish" : mt <= -1 ? "more dovish" : "about the same") + ")" : "") + ".";
    return '<div class="pg"><div class="pg-h">Toward the next decision' + (nx ? " · " + esc(day(nx.date + "T12:00:00Z")) : "") + " · " + since.length + " remark" + (since.length === 1 ? "" : "s") + " since the meeting</div>" +
      '<div class="pg-x">' + exp + (mk ? '<div class="pg-m">' + mk + "</div>" : "") + "</div>" +
      (rows ? '<ul class="pg-l">' + rows + "</ul>" : "") + "</div>";
  }

  /* ---------- 3. transcript intelligence ---------- */
  function themeBars(t, cmp, cmpLab) {   /* this document vs the previous comparable one, each number labelled */
    var keys = ["inflation", "employment", "growth", "financial", "guidance"], mx = 1;
    keys.forEach(function (k) { mx = Math.max(mx, Math.abs(t[k] || 0), cmp ? Math.abs(cmp[k] || 0) : 0); });
    return '<div class="pi-th' + (cmp ? " c3" : "") + '"><div class="pi-tr pi-thh"><span class="pi-tk"></span><span class="pi-axis"><i>◀ dovish</i><i>hawkish ▶</i></span><span class="pi-tv">This</span>' + (cmp ? '<span class="pi-tv">' + esc(cmpLab || "Prior") + '</span><span class="pi-tv">Change</span>' : "") + "</div>" +
      keys.map(function (k) { var v = t[k] || 0, c = cmp ? cmp[k] || 0 : null;
      function bar(x, cl) { var w = Math.abs(x) / mx * 50; return '<span class="pi-bar ' + cl + '" style="' + (x >= 0 ? "left:50%" : "right:50%") + ";width:" + w.toFixed(1) + '%"></span>'; }
      var dv = c != null ? v - c : null;
      return '<div class="pi-tr"><span class="pi-tk">' + k + '</span><span class="pi-track">' + (c != null ? bar(c, "prev") : "") + bar(v, v >= 0 ? "hawk" : "dove") + '</span><span class="pi-tv ' + (v > 0 ? "hawk" : v < 0 ? "dove" : "neu") + '">' + sgn(v) + "</span>" +
        (c != null ? '<span class="pi-tv neu">' + sgn(c) + '</span><span class="pi-tv ' + (dv >= 1 ? "hawk" : dv <= -1 ? "dove" : "neu") + '">' + (Math.abs(dv) < 0.05 ? "—" : (dv > 0 ? "▲ " : "▼ ") + Math.abs(dv).toFixed(1)) + "</span>" : "") + "</div>"; }).join("") +
      '<div class="pi-sub" style="margin-top:6px">Theme score = weighted hawkish minus dovish phrases on that theme in this document (0 = balanced or not discussed). Hollow bar = ' + esc(cmpLab || "previous comparable item") + "; ▲ more hawkish, ▼ more dovish than then.</div></div>";
  }
  function participants(d) {
    var V2 = d.votes, W = d.views || [], h = "";
    if (V2 && (V2.for.length || V2.against.length)) {
      var yes = V2.for.filter(function (n) { return V2.against.indexOf(n) < 0; });
      h += '<div class="pi-vote"><div class="pi-l">The vote <span class="pi-vn"><b class="ok">' + yes.length + " for</b> · <b class=\"hawk\">" + V2.against.length + " against</b></span></div>" +
        '<div class="pi-chips">' + yes.map(function (n) { return '<span class="pi-ch ok">' + esc(n) + "</span>"; }).join("") + V2.against.map(function (n) { return '<span class="pi-ch no">✕ ' + esc(n) + "</span>"; }).join("") + "</div>" +
        (V2.against.length && V2.preferred ? '<div class="pi-sub"><b>Dissenters preferred</b> ' + esc(V2.preferred) + ".</div>" : "") + "</div>";
    }
    if (W.length) {
      var lab = { hawk: "Leans hawkish", dove: "Leans dovish", mixed: "Two-sided", neutral: "Observation" };
      h += '<div class="pi-views"><div class="pi-l">Where participants stood <span class="h2note">— the minutes’ own wording, largest group first · the Fed’s scale: one &lt; a couple &lt; a few &lt; some &lt; several &lt; many &lt; most &lt; almost all &lt; all</span></div>' +
        (function () { var row = function (v) { return '<div class="pi-vw"><span class="pi-vq"><span class="pi-vb" style="width:' + (v.rank / 7 * 100).toFixed(0) + '%"></span><b>' + esc(v.who) + '</b></span><span class="pi-vs ' + v.stance + '">' + lab[v.stance] + '</span><span class="pi-vt">“' + esc(v.q) + '” <small>¶' + v.para + "</small></span></div>"; }, A = W.filter(function (v) { return v.stance !== "neutral"; }), B = W.filter(function (v) { return v.stance === "neutral"; });
          return A.map(row).join("") + (B.length ? '<details class="pi-more"><summary>' + B.length + " more observations (no rate lean)</summary>" + B.map(row).join("") + "</details>" : ""); })() + "</div>";
    }
    return h ? '<div class="pi-part">' + h + "</div>" : "";
  }
  function quotes(d) {
    return d.evidence.length ? d.evidence.map(function (e) { return '<blockquote class="pi-q ' + e.dir + '"><span>' + (e.dir === "hawk" ? "Hawkish" : "Dovish") + " · " + esc(e.theme) + (e.cond ? " · conditional (½ weight)" : "") + " · ¶" + e.para + "</span>“" + esc(e.q) + "”</blockquote>"; }).join("") : '<p class="note">No sentence matched the policy lexicon strongly enough to quote.</p>';
  }
  function transcriptHTML() {
    var L = docs(), d = L.filter(function (x) { return x.id === V.doc; })[0] || L[0];
    if (!d) return '<div class="tile wide"><p class="note">No documents yet.</p></div>';
    var prev = L.filter(function (x) { return x.id !== d.id && x.bank === d.bank && (x.published_at || "") < (d.published_at || "") && (d.speaker !== "Committee" ? x.speaker === d.speaker : x.type === d.type); })[0];
    var opts = L.slice(0, 60).map(function (x) { return '<option value="' + x.id + '"' + (x.id === d.id ? " selected" : "") + ">" + esc(x.bank.toUpperCase() + " · " + day(x.published_at) + " · " + x.speaker + " — " + x.title.slice(0, 70)) + "</option>"; }).join("");
    var g = d.guidance;
    return '<div class="tile wide"><h2>Transcript intelligence <span class="h2note">— what was said, what changed, what it may mean</span></h2><select class="pi-sel" data-pisel>' + opts + "</select>" +
      '<div class="pi-doc"><div class="pi-dh">' + fl(J.banks[d.bank].cc) + " <b>" + esc(d.title) + '</b> <button type="button" class="pi-say" data-pispeak="' + esc(d.id) + '" title="Listen: this document explained in plain words">🔊 Read aloud</button><div class="pi-sub">' + esc(bname(d.bank)) + " · " + esc(TYPE[d.type] || d.type) + " · " + esc(who(d)) + " · voting " + esc(d.voting_status.replace("_", " ").toLowerCase()) + " · " + d.words + " words" + "</div><div class=\"pi-ts\">🕑 Published <b>" + esc(new Date(d.published_at).toLocaleString("en-US", { timeZone: "America/New_York", weekday: "short", month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" })) + " ET</b> · read by the desk " + esc(new Date(d.fetched_at).toLocaleString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })) + " ET" + (d.version > 1 ? " · reading v" + d.version : "") +
        "</div></div>" +
      '<div class="pi-3"><div><div class="pi-l">1 · What was said (rhetoric score)</div><div class="pi-big ' + lcls(d.label) + '">' + sgn(d.score) + " <small>" + esc(d.label) + "</small></div><div class=\"pi-sub\">hawkish weight " + d.hawk_n + " · dovish " + d.dove_n + " · confidence <b>" + esc(d.confidence.level) + "</b>" + (d.confidence.why.length ? " (" + esc(d.confidence.why.join(", ")) + ")" : "") + "</div></div>" +
        '<div><div class="pi-l">2 · What changed</div>' + (d.baseline.speaker ? '<div class="pi-sub">vs ' + esc(who(d)) + "’s own baseline (" + d.baseline.speaker.n + " item" + (d.baseline.speaker.n > 1 ? "s" : "") + " since " + esc(d.baseline.speaker.since) + (d.baseline.speaker.low_confidence ? ", thin — extended past 60 days" : "") + "): " + chg(d.baseline.speaker.change) + "</div>" : '<div class="pi-sub">first item on record for this speaker</div>') +
          (d.baseline.institution && d.type !== "statement" ? '<div class="pi-sub">vs the bank’s last statement (' + esc(d.baseline.institution.date) + ", " + sgn(d.baseline.institution.score) + "): " + chg(d.baseline.institution.change) + "</div>" : "") +
          (d.dissent && d.dissent.length ? '<div class="pi-l" style="margin-top:8px">Disagreement on record</div>' + d.dissent.map(function (x) { return '<blockquote class="pi-q g">“' + esc(x.q) + "” <small>¶" + x.para + "</small></blockquote>"; }).join("") : "") +
          (d.revised_from && Math.abs((d.revised_from.score || 0) - (d.score || 0)) >= 0.1 ? '<div class="pi-sub">⚠ the official text was revised after first publication (score was ' + sgn(d.revised_from.score) + ")</div>" : "") + "</div>" +
        '<div><div class="pi-l">3 · What it may mean (inference)</div><div class="pi-sub"><b>' + esc(g.next_action) + "</b></div>" + (g.quote ? '<blockquote class="pi-q g">“' + esc(g.quote) + "”</blockquote>" : "") + '<div class="pi-sub">Guidance is read separately from the score: conditional language is never treated as a commitment.</div></div></div>' +
      participants(d) +
      '<div class="pi-2"><div><div class="pi-l">Themes' + (prev ? " — this item vs the previous comparable one (" + esc(day(prev.published_at)) + ", in brackets)" : "") + "</div>" + themeBars(d.themes, prev && prev.themes, prev ? day(prev.published_at) : "") + "</div>" +
        '<div><div class="pi-l">Evidence — exact sentences from the official text</div>' + quotes(d) + "</div></div>" +
      (prev ? '<details class="pi-prev"><summary>Previous comparable item: ' + esc(prev.title.slice(0, 90)) + " (" + esc(day(prev.published_at)) + ", " + sgn(prev.score) + ")</summary>" + quotes(prev) + "</details>" : "") + "</div></div>";
  }

  /* ---------- 4. policy & markets ---------- */
  function marketsHTML() {
    var F = (window.DATA && DATA.fx && DATA.fx.policy) || {}, fed = (F.fed || []).slice(0, 3), corra = F.corra || [];
    var rh = function (b) { var s = (J.stance || {})[b]; return s && s.statement ? '<span class="pi-badge ' + lcls(s.statement.label) + '">' + sgn(s.statement.score) + "</span> " + esc(s.statement.label.toLowerCase()) + " (statement " + day(s.statement.published_at) + ")" + (s.speeches_mean != null ? " · remarks since " + sgn(s.speeches_mean) : "") : "no statement read yet"; };
    return '<div class="tile wide"><h2>Policy &amp; markets <span class="h2note">— rhetoric (inferred from text) shown apart from market pricing (observed)</span></h2><div class="pi-2">' +
      '<div class="pi-mk"><div class="pi-l">' + fl("us") + " Federal Reserve</div><div class=\"pi-sub\"><b>Rhetoric:</b> " + rh("fed") + '</div><div class="pi-sub"><b>Market pricing</b> (fed funds futures): ' + (fed.length ? "" : "not loaded") + "</div>" +
        fed.map(function (m) { return '<div class="pi-sub">' + esc(day(m.meeting + "T12:00:00Z")) + ": hold " + m.no_change_pct + "% · hike " + m.hike_pct + "% · cut " + m.ease_pct + "%</div>"; }).join("") + "</div>" +
      '<div class="pi-mk"><div class="pi-l">' + fl("ca") + " Bank of Canada</div><div class=\"pi-sub\"><b>Rhetoric:</b> " + rh("boc") + '</div><div class="pi-sub"><b>Market pricing</b> (CORRA futures' + (F.corra_asof ? ", " + esc(F.corra_asof) : "") + "): current " + (F.corra_now != null ? F.corra_now.toFixed(2) + "%" : "—") + "</div>" +
        corra.map(function (c) { return '<div class="pi-sub">' + esc(c.month) + ": implied " + c.implied_rate_pct.toFixed(2) + "% (" + sgn((c.implied_rate_pct - (F.corra_now || 0)) * 100).replace(".0", "") + " bp)</div>"; }).join("") + "</div>" +
      ["ecb", "boe", "boj"].map(function (b) { return '<div class="pi-mk"><div class="pi-l">' + fl(J.banks[b].cc) + " " + esc(bname(b)) + '</div><div class="pi-sub"><b>Rhetoric:</b> ' + rh(b) + '</div><div class="pi-sub neu">Market pricing (OIS) not connected yet — next phase.</div></div>'; }).join("") +
      '</div><div class="stamp">A hawkish-sounding speech that markets already expected moves pricing little; a genuine surprise reprices the path. Scores are a phrase-based reading of official text, not a forecast or trading advice.</div></div>';
  }

  /* ---- Minutes & summaries (Fed FOMC minutes, BoC Summary of Governing Council deliberations) ----
     The summary is one verbatim sentence per topic from the official text (scripts/policy_intel.py summarize) — nothing paraphrased. */
  var MBANKS = [["fed", "Federal Reserve", "FOMC minutes"], ["boc", "Bank of Canada", "Summary of Governing Council deliberations"]];
  function minutesDocs(bank) { return ((J && J.docs) || []).filter(function (d) { return d.bank === bank && d.type === "minutes"; })
    .sort(function (a, b) { return (b.published_at || "").localeCompare(a.published_at || ""); }); }
  function nextMinutes(bank) { var now = Date.now(); return ((J && J.calendar) || []).filter(function (c) { return c.bank === bank && c.kind === "minutes" && calMs(c) > now; })
    .sort(function (a, b) { return calMs(a) - calMs(b); })[0]; }
  function calMs(c) { var p = c.date.split("-"), h = (c.time || "12:00").split(":"); try { return window.zonedMs(+p[0], +p[1], +p[2], +h[0], +h[1], c.tz); } catch (e) { return Date.parse(c.date); } }
  function summaryHTML(d) {
    var S = d.summary || [];
    return '<div class="mn-doc"><div class="mn-t"><a href="' + esc(d.url) + '" target="_blank" rel="noopener">' + esc(d.title) + '</a> <button type="button" class="pi-say" data-pispeak="' + esc(d.id) + '" title="Listen: the minutes explained in plain words">🔊 Read aloud</button></div>' +
      '<div class="mn-m">Published ' + esc(new Date(d.published_at).toLocaleString("en-US", { timeZone: TZ, month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" })) + " ET" +
      (d.label ? " · tone <b>" + esc(d.label) + "</b>" + (d.score != null ? " (" + (d.score > 0 ? "+" : "") + d.score + ")" : "") : "") + " · " + (d.words || 0).toLocaleString() + " words</div>" +
      (S.length ? '<ul class="mn-s">' + S.map(function (b) { return '<li><span class="mn-k">' + esc(b.topic) + "</span>“" + esc(b.text) + "”</li>"; }).join("") + "</ul>"
        : '<p class="note">Summary is being prepared from the official text — it appears within a few minutes of publication.</p>') + "</div>";
  }
  function minutesHTML() {
    return '<div class="tile wide"><h2>Minutes &amp; summaries <span class="h2note">— Fed FOMC minutes and BoC Summary of deliberations · each line is quoted word-for-word from the official document</span></h2><div class="mn-grid">' +
      MBANKS.map(function (b) {
        var D = minutesDocs(b[0]), nx = nextMinutes(b[0]), last = D[0];
        return '<div class="mn-col"><h3 class="mp-h">' + esc(b[1]) + " · " + esc(b[2]) + "</h3>" +
          (nx ? '<div class="mn-next">Next: <b>' + esc(nx.what) + "</b> · " + esc(new Date(calMs(nx)).toLocaleString("en-US", { timeZone: TZ, weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })) + " ET</div>" : "") +
          (last ? summaryHTML(last) : '<p class="note">No document read yet.</p>') +
          (D.length > 1 ? '<details class="mn-old"><summary>Earlier (' + (D.length - 1) + ")</summary>" + D.slice(1, 4).map(summaryHTML).join("") + "</details>" : "") + "</div>";
      }).join("") + "</div></div>";
  }
  /* for Events: the minutes document published for a calendar entry (same bank, within a day of the scheduled time) */
  function minutesFor(bank, t) { return minutesDocs(bank).filter(function (d) { var p = Date.parse(d.published_at); return Math.abs(p - t) < 36 * 3600e3; })[0] || null; }

  // A decision whose statement the reader could not capture (site blocked or not yet posted) is said plainly, never hidden behind older documents.
  function gapHTML() {
    var out = [];
    Object.keys(J.status || {}).forEach(function (b) {
      var s = J.status[b];
      (s.missing || []).forEach(function (m) {
        var dec = m.decision ? " The Bank's own rate data confirms it <b>" + esc(m.decision.text) + "</b> <small>(" + esc(m.decision.src) + ")</small>." : "";
        out.push('<div class="pi-gap">⚠ <b>' + esc(bname(b)) + " — " + esc(m.what) + " (" + esc(m.date) + ")</b>: the policy statement is not in transcript intelligence yet — " + esc(m.why) + "." + dec +
          (s.blocked ? " The bank's website refuses automated reads, so its statement text can't be scored automatically; the desk will not work around that block." : " Rechecked every 15 minutes.") + "</div>");
      });
      if (s.blocked && !(s.missing || []).length) out.push('<div class="pi-gap low">' + esc(bname(b)) + ": its website is refusing automated reads (" + esc(s.blocked.join(", ")) + "); documents shown are the last ones read.</div>");
    });
    return out.length ? '<div class="tile wide pi-gaps">' + out.join("") + "</div>" : "";
  }

  function render() {
    if (!J) { P.innerHTML = '<div class="tile wide">' + (err ? '<div class="unreach">⚠ Sorry, we can’t be reached now <small>— policy intelligence did not load; retrying every minute</small></div>' : '<p class="note">Loading policy intelligence…</p>') + "</div>"; return; }
    var subs = [["monitor", "Stance monitor"], ["minutes", "Minutes & summaries"], ["transcript", "Transcript intelligence"], ["calendar", "Policy calendar"], ["markets", "Policy & markets"], ["wire", "North America wire"], ["parliament", "Parliament of Canada"], ["congress", "U.S. Congress"]];
    var BR = { wire: 1, parliament: 1, congress: 1 }, brH = BR[V.sub] ? ((window.BRIEFING && BRIEFING.policyHTML && BRIEFING.policyHTML(V.sub)) || '<div class="tile wide"><p class="note">Loading the North America briefing…</p></div>') : "";
    var src = Object.keys(J.status || {}).map(function (b) { var s = J.status[b], ok = Object.keys(s.sources || {}).filter(function (u) { return s.sources[u] === 200; }).length, n = Object.keys(s.sources || {}).length;
      return esc(b.toUpperCase()) + " " + ok + "/" + n; }).join(" · ");
    P.innerHTML = '<div class="pi-lay"><aside class="pi-left"><div class="gr-col-h">Central Banks</div>' + strip() +
      '<button class="pi-card pi-all ' + (V.bank === "all" ? "on" : "") + '" data-pib="all"><div class="pi-ch">All banks</div><div class="pi-sub">Fed · ECB · BoE · BoC · BoJ</div></button></aside><div class="pi-main"><div class="tile wide pi-head"><h2>Central bank policy intelligence <span class="h2note">— read from the banks’ own sites</span></h2>' +
      '<div class="pi-nav">' + subs.map(function (s) { var nw = s[0] === "minutes" ? newOf().some(function (d) { return d.type === "minutes"; }) : s[0] === "monitor" || s[0] === "transcript" ? newOf().length > 0 : false; return '<button data-pisub="' + s[0] + '" aria-pressed="' + (V.sub === s[0]) + '">' + s[1] + (nw ? " " + DOT : "") + "</button>"; }).join("") +
'</div><div class="stamp">Updated ' + esc(new Date(J.updated_at).toLocaleString("en-US", { timeZone: TZ, month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })) + " ET</div></div>" +
      gapHTML() + (V.sub !== "transcript" && !BR[V.sub] ? freshHTML() : "") + (BR[V.sub] ? brH : V.sub === "minutes" ? minutesHTML() : V.sub === "calendar" ? calendarHTML() : V.sub === "transcript" ? transcriptHTML() : V.sub === "markets" ? marketsHTML() : monitorHTML()) +
      '<div class="tile wide"><div class="stamp">Method: ' + esc(J.method || "") + " Evidence is quoted word-for-word with its paragraph number and the official link; voting status is shown only where it is certain for that date (BoC decides by consensus).</div></div></div></div>";
  }
  P.addEventListener("click", function (ev) {
    var t = ev.target.closest ? ev.target : null; if (!t) return;
    var b = t.closest("[data-pib]"); if (b) { V.bank = b.getAttribute("data-pib"); save(); render(); return; }
    b = t.closest("[data-pisub]"); if (b) { V.sub = b.getAttribute("data-pisub"); save(); render(); return; }
    b = t.closest("[data-pisort]"); if (b) { V.sort = b.getAttribute("data-pisort"); save(); render(); return; }
    b = t.closest("[data-pidoc]"); if (b && !t.closest("a")) { seen(b.getAttribute("data-pidoc")); V.doc = b.getAttribute("data-pidoc"); V.sub = "transcript"; save(); render(); window.scrollTo({ top: 0, behavior: "smooth" }); }
  });
  P.addEventListener("change", function (ev) { var s = ev.target.closest && ev.target.closest("[data-pisel]"); if (s) { V.doc = s.value; save(); render(); } });
  document.addEventListener("click", function (ev) { if (ev.target.closest && ev.target.closest("#tabbtn-policy")) { render(); poll(true); } });
  /* every minute while the tab is open; every 5 minutes in the background so new statements reach the Events feed */
  /* …and every 30 s from 2 minutes before to 40 minutes after any scheduled decision / minutes release (owner, Nov 18 2026) */
  function hot() { var n = Date.now(); return !!(J && (J.calendar || []).some(function (c) { var t = calTime(c); return t && n > t - 12e4 && n < t + 24e5; })); }
  setInterval(function () { if (P.classList.contains("active") || Date.now() - lastTry > (hot() ? 25000 : 300000)) poll(); }, hot() ? 30000 : 60000);
  setInterval(function () { if (hot() && Date.now() - lastTry > 25000) poll(); }, 30000);
  window.addEventListener("desk:unlock", function () { poll(true); });
  /* ---------- read aloud (owner, Nov 21 2026): the selected statement, speech or minutes explained in plain words, spoken by
     the browser's own voice (Web Speech API — nothing leaves the device). Pause, resume, stop and speed sit in a small player. ---------- */
  var SP = { rate: 1, q: [], on: false, title: "" };
  try { SP.rate = +localStorage.getItem("desk.pi.rate") || 1; } catch (e) {}
  function words(v) { return v == null ? "" : (v > 0 ? "plus " : v < 0 ? "minus " : "") + Math.abs(v).toFixed(1); }
  function explain(d) {
    var L = [], tone = /HAWK/.test(d.label || "") ? "hawkish" : /DOV/.test(d.label || "") ? "dovish" : "neutral";
    L.push(bname(d.bank) + ". " + (TYPE[d.type] || d.type) + (who(d) && who(d) !== "Committee" ? " by " + who(d) : "") + ": " + d.title + ". Published " + day(d.published_at) + ".");
    if (d.label) L.push("Overall the language reads " + tone + ", with a rhetoric score of " + words(d.score) + "." +
      (tone === "hawkish" ? " Hawkish means the bank leans toward keeping rates high, or raising them, to bring inflation down." : tone === "dovish" ? " Dovish means the bank leans toward lower rates to support growth and jobs." : " Neutral means the text does not lean clearly toward hikes or cuts."));
    var bi = d.baseline && d.baseline.institution;
    if (bi && bi.change != null && d.type !== "statement") L.push("Compared with the bank's last statement on " + day(bi.date + "T12:00:00Z") + ", the tone is " + (bi.change >= 1 ? "more hawkish" : bi.change <= -1 ? "more dovish" : "about the same") + ".");
    var bs = d.baseline && d.baseline.speaker;
    if (bs && bs.change != null) L.push("Against this speaker's own recent remarks, the tone is " + (bs.change >= 1 ? "firmer" : bs.change <= -1 ? "softer" : "unchanged") + ".");
    (d.summary || []).forEach(function (x) { L.push("On " + String(x.topic).toLowerCase() + ": " + x.text); });
    (d.dissent || []).slice(0, 2).forEach(function (x) { L.push("Disagreement on record: " + x.q); });
    var g = d.guidance; if (g && g.next_action) L.push("What it may mean for the next decision: " + g.next_action + "." + (g.quote ? " The key line was: " + g.quote : ""));
    L.push("This is a reading of the official text, not a forecast.");
    return L.join(" ");
  }
  function chunks(t) { return (t.replace(/\s+/g, " ").match(/[^.!?]+[.!?]+["”’]?\s*|[^.!?]+$/g) || [t]).reduce(function (a, s2) { if (a.length && (a[a.length - 1] + s2).length < 220) a[a.length - 1] += s2; else a.push(s2); return a; }, []); }
  function voice() { var V2 = (window.speechSynthesis.getVoices() || []); return V2.filter(function (v) { return /en[-_]CA/i.test(v.lang); })[0] || V2.filter(function (v) { return /en[-_]US/i.test(v.lang) && /natural|google|samantha|aria|jenny/i.test(v.name); })[0] || V2.filter(function (v) { return /^en/i.test(v.lang); })[0] || null; }
  function player() {
    var p = document.getElementById("pi-player");
    if (!p) { p = document.createElement("div"); p.id = "pi-player"; document.body.appendChild(p);
      p.addEventListener("click", function (ev) { var b = ev.target.closest("[data-pp]"); if (!b) return; var a = b.getAttribute("data-pp"), S = window.speechSynthesis;
        if (a === "pause") S.pause(); else if (a === "resume") S.resume(); else if (a === "stop") stop(); else { SP.rate = +a; try { localStorage.setItem("desk.pi.rate", a); } catch (e) {} var rest = SP.q.slice(SP.i); stop(true); speakList(rest, SP.title); }
        paintPlayer(); }); }
    return p;
  }
  function paintPlayer() {
    var p = player(), S = window.speechSynthesis; if (!SP.on) { p.hidden = true; return; }
    p.hidden = false;
    p.innerHTML = '<span class="pp-ic">🔊</span><span class="pp-t">' + esc(SP.title) + ' <small>' + Math.min(SP.i + 1, SP.q.length) + "/" + SP.q.length + "</small></span>" +
      (S.paused ? '<button data-pp="resume">Resume</button>' : '<button data-pp="pause">Pause</button>') + '<button data-pp="stop">Stop</button>' +
      [0.85, 1, 1.2].map(function (r) { return '<button data-pp="' + r + '" aria-pressed="' + (SP.rate === r) + '">' + r + "×</button>"; }).join("");
  }
  function stop(keep) { SP.on = false; SP.gen = (SP.gen || 0) + 1; try { window.speechSynthesis.cancel(); } catch (e) {} if (!keep) SP.q = []; paintPlayer(); }
  function speakList(list, title) {
    var S = window.speechSynthesis, gen = (SP.gen || 0) + 1; SP.gen = gen; SP.q = list; SP.i = 0; SP.on = true; SP.title = title; paintPlayer();
    var next = function () { if (SP.gen !== gen) return; if (SP.i >= SP.q.length) { SP.on = false; paintPlayer(); return; }
      var u = new SpeechSynthesisUtterance(SP.q[SP.i]); u.rate = SP.rate; var v = voice(); if (v) { u.voice = v; u.lang = v.lang; } else u.lang = "en-CA";
      u.onend = function () { if (SP.gen !== gen) return; SP.i++; paintPlayer(); next(); }; u.onerror = u.onend; S.speak(u); };
    next();
  }
  function speakDoc(id) {
    if (!("speechSynthesis" in window)) { var n = document.querySelector('[data-pispeak="' + id + '"]'); if (n) n.textContent = "Read-aloud is not supported in this browser"; return; }
    var d = ((J && J.docs) || []).filter(function (x) { return x.id === id; })[0]; if (!d) return;
    stop(); speakList(chunks(explain(d)), bname(d.bank) + " · " + (TYPE[d.type] || d.type) + " · " + day(d.published_at));
  }
  document.addEventListener("click", function (ev) { var b = ev.target.closest && ev.target.closest("[data-pispeak]"); if (!b) return; ev.preventDefault(); ev.stopPropagation(); speakDoc(b.getAttribute("data-pispeak")); }, true);
  if ("speechSynthesis" in window) window.speechSynthesis.onvoiceschanged = function () {};
  var spcss = document.createElement("style");
  spcss.textContent = ".pi-say{all:unset;cursor:pointer;font-size:12px;font-weight:700;color:#ffb84d;border:1px solid rgba(255,184,77,.5);border-radius:999px;padding:2px 10px;margin-left:8px;vertical-align:middle;white-space:nowrap}.pi-say:hover{background:rgba(255,184,77,.12)}" +
    "#pi-player{position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:9500;display:flex;align-items:center;gap:8px;background:#0b1016;border:1px solid #ffb84d;border-radius:999px;padding:8px 14px;box-shadow:0 10px 30px rgba(0,0,0,.6);max-width:calc(100vw - 32px)}" +
    "#pi-player[hidden]{display:none}#pi-player .pp-t{font-size:13px;color:#e8edf3;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:380px}#pi-player .pp-t small{color:#8a97a8;margin-left:4px}" +
    "#pi-player button{all:unset;white-space:nowrap;cursor:pointer;font-size:12px;font-weight:700;color:#c9d4e2;border:1px solid #2a3442;border-radius:999px;padding:3px 10px}#pi-player button:hover,#pi-player button[aria-pressed=true]{border-color:#ffb84d;color:#ffb84d}";
  document.head.appendChild(spcss);

  window.POLICY = { render: render, poll: poll, _data: function () { return J; }, minutesFor: minutesFor, summaryHTML: function (d) { return summaryHTML(d); },
    open: function (id) { if (id === "minutes" || id === "calendar" || id === "monitor") V.sub = id; else { V.doc = id; V.sub = "transcript"; } save(); render(); } };
  render(); if (window.DESK_LOCKED === false) poll(true);
  var pmcss = document.createElement("style");
  pmcss.textContent = ".mn-grid{display:grid;grid-template-columns:1fr 1fr;gap:16px}@media (max-width:900px){.mn-grid{grid-template-columns:1fr}}.mn-next{font-size:13px;color:var(--muted);margin:0 0 8px}.mn-next b{color:var(--ink)}.mn-doc{border:1px solid var(--line);border-radius:8px;padding:10px 12px;margin-bottom:10px}.mn-t a{color:var(--ink);font-weight:600}.mn-m{font-size:12px;color:var(--faint);margin:3px 0 8px}.mn-s{margin:0;padding-left:0;list-style:none}.mn-s li{font-size:13px;line-height:1.45;color:var(--text);padding:5px 0;border-top:1px solid var(--line)}.mn-k{display:inline-block;min-width:150px;font:700 10.5px 'IBM Plex Sans',sans-serif;letter-spacing:.06em;text-transform:uppercase;color:#e8b93d;margin-right:6px}.mn-old summary{cursor:pointer;color:var(--muted);font-size:13px;margin:4px 0 8px}" +
    ".pg{border:1px solid var(--line);border-radius:8px;padding:8px 10px;margin:8px 0;background:rgba(155,140,255,.05)}.pg-h{font:700 11px 'IBM Plex Mono',monospace;letter-spacing:.08em;text-transform:uppercase;color:#b9aefc}.pg-x{font-size:13px;margin-top:4px}.pg-m{font:11.5px 'IBM Plex Mono',monospace;color:var(--muted);margin-top:3px}.pg-l{list-style:none;margin:6px 0 0;padding:0;max-height:260px;overflow:auto}.pg-r{display:grid;grid-template-columns:120px 1fr auto auto;gap:4px 8px;align-items:center;padding:5px 0;border-top:1px dashed var(--line);font-size:12.5px}.pg-t{font:11px 'IBM Plex Mono',monospace;color:var(--faint)}.pg-g{font:700 10.5px 'IBM Plex Mono',monospace}.pg-g.hawk,.pg-x b.hawk{color:#ff8a84}.pg-g.dove,.pg-x b.dove{color:#7dd8e6}.pg-g.neu{color:var(--muted);font-weight:400}.pg-q{grid-column:1/-1;color:#d4deea;font-style:italic}.pm-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(560px,1fr));gap:14px}.pm-card{border:1px solid var(--line);border-radius:10px;background:var(--panel2);padding:12px 14px}" +
    ".pm-h{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:6px 14px;padding-bottom:8px;border-bottom:1px solid var(--line)}.pm-b{font-size:15px;display:flex;align-items:center;gap:6px}" +
    ".pm-s{display:flex;flex-wrap:wrap;align-items:center;gap:6px 10px;font-size:12.5px}.pm-l{font:600 11.5px 'IBM Plex Mono',monospace;text-transform:uppercase;letter-spacing:.06em}.pm-g{color:var(--muted)}.pm-d{font:11.5px 'IBM Plex Mono',monospace;color:var(--faint)}" +
    ".pi-dot{display:inline-block;width:8px;height:8px;border-radius:50%;background:#ff4d4d;box-shadow:0 0 0 3px rgba(255,77,77,.18);margin-right:6px;vertical-align:1px;animation:piPulse 2s ease-in-out infinite}@keyframes piPulse{50%{box-shadow:0 0 0 6px rgba(255,77,77,.05)}}" +
    ".pi-nb{font-size:10px;font-weight:800;color:#ff6b6b;letter-spacing:.04em;margin-left:4px;white-space:nowrap}.pi-card.has-new{border-color:rgba(255,77,77,.55)!important}.pm-r.is-new{background:rgba(255,77,77,.07)}.pm-r.is-new .pm-dt{color:#ff8a8a;font-weight:700}" +
    ".pi-fresh{border:1px solid rgba(255,184,77,.45);background:linear-gradient(180deg,rgba(255,184,77,.06),transparent 70%)}.pi-fresh.is-new{border-color:rgba(255,77,77,.6);background:linear-gradient(180deg,rgba(255,77,77,.08),transparent 70%)}.pf-top{display:flex;align-items:center;gap:10px;flex-wrap:wrap;font-size:12px}.pf-new{font-weight:800;letter-spacing:.08em;color:#ff6b6b}.pf-new.seen{color:#ffb84d}.pf-k{font-weight:700}.pf-t{color:var(--faint);margin-right:auto}" +
    ".pf-h{font-size:17px;font-weight:800;margin:8px 0 6px;line-height:1.3}.pf-g{font-size:14px;margin-bottom:8px}.pf-l{margin:0 0 10px;padding-left:18px;font-size:13.5px;line-height:1.55}.pf-l li{margin-bottom:4px}.pf-a{display:flex;gap:14px;align-items:center}.pf-a button{all:unset;cursor:pointer;font-weight:700;font-size:13px;padding:6px 12px;border:1px solid var(--line);border-radius:8px}.pf-a button:hover{border-color:#ffb84d;color:#ffb84d}.pf-a a{font-size:13px}" +
    ".pm-ti{display:flex;align-items:center;gap:8px;min-width:0}.pm-tt{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}.pm-ti .evc{flex:none}" +
    ".pi-ts{font-size:13px;margin:6px 0 2px;color:var(--ink)}.pi-part{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,2fr);gap:14px;margin:14px 0}.pi-vote,.pi-views{border:1px solid var(--line);border-radius:10px;padding:12px 14px}.pi-vn{float:right;font-size:13px;text-transform:none;letter-spacing:0}.pi-vn .ok{color:#3fb97f}.pi-chips{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0}.pi-ch{font-size:12.5px;padding:4px 9px;border-radius:999px;border:1px solid rgba(63,185,127,.45);color:#3fb97f}.pi-ch.no{border-color:rgba(255,98,98,.6);color:#ff6b6b;font-weight:700}" +
    ".pi-vw{display:grid;grid-template-columns:200px 108px minmax(0,1fr);gap:10px;align-items:start;padding:8px 0;border-bottom:1px dashed var(--line);font-size:13px}.pi-vq{position:relative;padding:3px 6px}.pi-vb{position:absolute;left:0;top:0;bottom:0;background:rgba(255,184,77,.14);border-radius:4px}.pi-vq b{position:relative}.pi-vs{font-size:11px;font-weight:800;letter-spacing:.04em;text-transform:uppercase;padding:3px 6px;border-radius:4px;text-align:center}.pi-vs.hawk{color:#ff6b6b;background:rgba(255,98,98,.1)}.pi-vs.dove{color:#3fb97f;background:rgba(63,185,127,.1)}.pi-vs.mixed{color:#ffb84d;background:rgba(255,184,77,.1)}.pi-vs.neutral{color:var(--faint);background:rgba(150,160,180,.08)}.pi-vt{line-height:1.45}" +
    ".pi-th.c3 .pi-tr{grid-template-columns:90px minmax(0,1fr) 54px 54px 62px}.pi-thh .pi-tv{font-family:inherit}.pi-thh{font-size:10.5px;letter-spacing:.06em;text-transform:uppercase;color:var(--faint)}.pi-axis{display:flex;justify-content:space-between;font-style:normal}.pi-axis i{font-style:normal}.pi-tv.hawk{color:#ff6b6b}.pi-tv.dove{color:#3fb97f}" +
    "@media (max-width:900px){.pi-part{grid-template-columns:1fr}.pi-vw{grid-template-columns:1fr}}" +
    ".pm-list{list-style:none;margin:6px 0 0;padding:0}.pm-r{display:grid;grid-template-columns:52px 112px minmax(0,1fr) 54px 84px;gap:10px;align-items:center;padding:9px 6px;border-bottom:1px dashed var(--line);border-radius:6px;cursor:pointer;font-size:13px}" +
    ".pm-r:hover{background:rgba(56,182,201,.07)}.pm-dt{font:11.5px 'IBM Plex Mono',monospace;color:var(--faint)}.pm-ty{font:600 11px 'IBM Plex Mono',monospace;color:var(--cyan);text-transform:uppercase;letter-spacing:.04em}" +
    ".pm-ti{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:var(--muted)}.pm-ti b{color:var(--ink);font-weight:600}.pm-sc{text-align:right}.pm-vs{font:12px 'IBM Plex Mono',monospace;text-align:right}.pm-vs small{color:var(--faint)}" +
    ".pm-more{font:11.5px 'IBM Plex Mono',monospace;color:var(--faint);margin-top:6px}" +
    "@media (max-width:760px){.pm-grid{grid-template-columns:minmax(0,1fr)}.pm-card{min-width:0;overflow-wrap:anywhere}.pm-r{grid-template-columns:48px minmax(0,1fr) 52px}.pm-ty,.pm-vs{display:none}}";
  document.head.appendChild(pmcss);
  var lay = document.createElement("style");
  lay.textContent = ".pi-lay{display:grid;grid-template-columns:262px minmax(0,1fr);gap:14px;align-items:start}.pi-left{position:sticky;top:calc(var(--strip-h,40px) + 64px);display:flex;flex-direction:column;gap:10px}" +
    ".pi-left .gr-col-h{font-size:15px;font-weight:600;color:#e8eef4;margin:6px 0 0}.pi-left .pi-strip{display:flex!important;flex-direction:column;gap:10px;margin:0}" +
    ".pi-left .pi-card{width:100%;text-align:left;background:#0c121c;border:1px solid #1f2a3a;border-radius:10px;padding:12px 14px;cursor:pointer;position:relative}" +
    ".pi-left .pi-card.on{border-color:#d9b46a;box-shadow:0 0 0 1px #d9b46a55,0 0 18px #d9b46a1f}" +
    ".pi-left .pi-sc{font-family:'IBM Plex Mono','IBM Plex Mono',monospace;font-size:24px;font-weight:500}.pi-left .pi-ch{font-size:12.5px;letter-spacing:.03em;color:#c9d4e2;display:flex;align-items:center;gap:6px}" +
    "body.fxo .pi-left .pi-card{background:#000}" +
    ".pi-nav{display:flex!important;flex-wrap:wrap;gap:0 4px;border-bottom:1px solid #1a1a1a;margin:8px 0 6px}" +
    ".pi-nav button{all:unset;cursor:pointer;padding:8px 12px 9px;font:500 13.5px 'IBM Plex Sans',system-ui,sans-serif;color:#8f9db3;border-bottom:1px solid transparent;margin-bottom:-1px}" +
    ".pi-nav button:hover{color:#fff}.pi-nav button[aria-pressed=true]{color:#d9b46a!important;border-bottom-color:#d9b46a;background:transparent!important}" +
    "@media (max-width:1020px){.pi-lay{grid-template-columns:1fr}.pi-left{position:static}.pi-left .pi-strip{display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr))}}" +
    "@media (max-width:760px){.pi-left .pi-strip{grid-template-columns:repeat(2,minmax(0,1fr))}.pi-nav{flex-wrap:nowrap!important;overflow-x:auto}.pi-nav button{white-space:nowrap}}";
  document.head.appendChild(lay);
})();

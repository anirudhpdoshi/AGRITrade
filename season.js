/* season.js — seasonal look (restored Dec 15 2026; owner: "the animation for Christmas or crop year on the mouse arrow is
   missing … follow the unique display for seasons, holidays and festivals"). The Nov 1 version was lost when the repo moved;
   this is it again, fitted to the current app header (#app-hd) without moving anything in it:
   - a themed cursor (the day's emblem) with a short trail of the theme's particles, on every page;
   - particles drifting through the header (behind its content, no clicks taken) and a light sweep along its bottom edge;
   - a compact chip at the right of the header: emblem + greeting, the market note (closures / early closes) in its tooltip.
   Holidays and festivals win over the crop-year season. Toronto dates. Effects are always on (BRD FX-1) except for users
   whose system asks for reduced motion. Festival dates with no fixed rule come from the Toronto Metropolitan University
   2027 observances calendar. */
(function () {
  "use strict";
  var doc = document;
  function et(d) { var p = {}; new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(d).forEach(function (x) { p[x.type] = +x.value; }); return p; }
  var T = et(new Date()), Y = T.year, today = new Date(Date.UTC(Y, T.month - 1, T.day));
  function D(m, d, y) { return new Date(Date.UTC(y || Y, m - 1, d)); }
  function nth(m, wd, n, y) { var d = D(m, 1, y); while (d.getUTCDay() !== wd) d.setUTCDate(d.getUTCDate() + 1); d.setUTCDate(d.getUTCDate() + 7 * (n - 1)); return d; }
  function last(m, wd, y) { var d = D(m + 1, 0, y); while (d.getUTCDay() !== wd) d.setUTCDate(d.getUTCDate() - 1); return d; }
  function add(d, n) { var x = new Date(d); x.setUTCDate(x.getUTCDate() + n); return x; }
  function easter(y) { var a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30,
    i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), mo = Math.floor((h + l - 7 * m + 114) / 31), da = ((h + l - 7 * m + 114) % 31) + 1; return D(mo, da, y); }
  function victoria(y) { var d = D(5, 24, y); while (d.getUTCDay() !== 1) d.setUTCDate(d.getUTCDate() - 1); return d; }
  var E = easter(Y), usTg = nth(11, 4, 4);
  /* [from, to, theme, title, note] — note = what it means for the desk's markets */
  var HOL = [
    [D(12, 31, Y - 1), D(1, 2), "newyear", "Happy New Year", "Jan 1: US and Canadian exchanges closed"],
    [D(12, 31), D(12, 31), "newyear", "Happy New Year's Eve", "Early closes on some markets today"],
    [add(nth(2, 1, 3), -1), nth(2, 1, 3), "family", "Family Day (Canada) · Presidents' Day (US)", "CBOT closed; Canadian markets closed in most provinces"],
    [D(2, 14), D(2, 14), "valentine", "Happy Valentine's Day", ""],
    [D(3, 17), D(3, 17), "stpat", "Happy St. Patrick's Day", ""],
    [add(E, -2), add(E, 1), "easter", "Happy Easter", "Good Friday: CBOT and Canadian exchanges closed"],
    [add(victoria(Y), -2), victoria(Y), "victoria", "Victoria Day weekend", "Monday: Canadian markets closed, CBOT open"],
    [add(last(5, 1), -2), last(5, 1), "memorial", "Memorial Day weekend (US)", "Monday: CBOT closed"],
    [D(6, 19), D(6, 19), "memorial", "Juneteenth (US)", "CBOT closed"],
    [D(6, 30), D(7, 1), "canada", "Happy Canada Day", "Jul 1: Canadian markets closed"],
    [D(7, 3), D(7, 4), "july4", "Happy Independence Day (US)", "Jul 4: CBOT closed"],
    [add(nth(8, 1, 1), -2), nth(8, 1, 1), "summer", "Civic Holiday long weekend (Canada)", "Monday: most Canadian markets closed"],
    [add(nth(9, 1, 1), -2), nth(9, 1, 1), "labour", "Labour Day · Labor Day", "Monday: CBOT and Canadian exchanges closed"],
    [D(9, 30), D(9, 30), "orange", "National Day for Truth and Reconciliation", "Federal holiday in Canada"],
    [add(nth(10, 1, 2), -2), nth(10, 1, 2), "thanks", "Happy Thanksgiving, Canada", "Monday: Canadian markets closed, CBOT open"],
    [D(10, 25), D(10, 31), "halloween", "Happy Halloween", ""],
    [D(11, 8), D(11, 11), "remember", "Remembrance Day · Veterans Day — Lest we forget", "Nov 11: US bond market closed; CBOT open"],
    [add(usTg, -3), add(usTg, 1), "thanksus", "Happy Thanksgiving (US)", "Thanksgiving Thursday: CBOT closed · Friday: early close"],
    [D(12, 15), D(12, 26), "xmas", "Season's greetings", "Dec 25: markets closed · Dec 26: Boxing Day, Canadian markets closed"]
  ];
  /* festivals with lunar / lunisolar dates: one row per year (TMU 2027 observances calendar) */
  var FEST = {
    2027: [[D(2, 6, 2027), D(2, 8, 2027), "lunar", "Happy Lunar New Year — Year of the Sheep", ""],
           [D(3, 9, 2027), D(3, 10, 2027), "eid", "Eid Mubarak (Eid al-Fitr)", ""],
           [D(3, 22, 2027), D(3, 22, 2027), "holi", "Happy Holi", ""],
           [D(4, 14, 2027), D(4, 14, 2027), "vaisakhi", "Happy Vaisakhi", ""],
           [D(5, 16, 2027), D(5, 16, 2027), "eid", "Eid Mubarak (Eid al-Adha)", ""],
           [D(9, 30, 2027), D(10, 8, 2027), "navratri", "Happy Navratri", ""],
           [D(10, 27, 2027), D(10, 31, 2027), "diwali", "Happy Diwali", "Indian exchanges observe Diwali — check the India tab's market hours"]]
  };
  var SEAS = [
    [D(4, 15), D(6, 10), "planting", "Planting season", "Weekly crop progress (Mon 4 pm ET) sets the pace — corn vs soybean acres in focus"],
    [D(6, 11), D(9, 14), "growing", "Growing season — the weather market", "Crop conditions and the forecast drive price; WASDE yield updates matter most"],
    [D(9, 15), D(11, 20), "harvest", "Harvest season", "Harvest pace, basis and export sales lead — seasonal supply pressure on prices"],
    [D(11, 21), D(12, 31), "winter", "Winter marketing season", "Export demand, South American planting and the roll into March lead"],
    [D(1, 1), D(4, 14), "winter", "Winter marketing season", "South American harvest, Prospective Plantings (Mar 31) and the March–May roll lead"]
  ];
  function pick(L) { for (var i = 0; i < L.length; i++) if (today >= L[i][0] && today <= L[i][1]) return L[i]; return null; }
  var h = pick(HOL) || pick(FEST[Y] || []), s = pick(SEAS), th = h || s; if (!th) return;
  var EMB = { newyear: "🎆", family: "👨‍👩‍👧", valentine: "💝", stpat: "☘️", easter: "🐣", victoria: "👑", memorial: "🇺🇸", canada: "🍁", july4: "🎇", summer: "☀️", labour: "🛠️", orange: "🧡",
              thanks: "🦃", halloween: "🎃", remember: "🌺", thanksus: "🦃", xmas: "🎄", planting: "🌱", growing: "🌽", harvest: "🌾", winter: "❄️",
              lunar: "🧧", eid: "🌙", holi: "🎨", vaisakhi: "🌾", navratri: "🪔", diwali: "🪔" };
  var COL = { newyear: "#6c5ce7", family: "#38b6c9", valentine: "#e05a8a", stpat: "#3fb97f", easter: "#c9a3ff", victoria: "#7b8cff", memorial: "#6ea8ff", canada: "#e0453a", july4: "#e0453a",
              summer: "#f5c542", labour: "#9aa8bb", orange: "#f08a24", thanks: "#e8a33d", halloween: "#ff7a1a", remember: "#d9363e", thanksus: "#e8a33d", xmas: "#e0453a",
              planting: "#5cc98a", growing: "#a3d14a", harvest: "#e8a33d", winter: "#8fd3f4", lunar: "#e0453a", eid: "#5cc98a", holi: "#e05ad0", vaisakhi: "#f5c542", navratri: "#f08a24", diwali: "#f5c542" };
  var PART = { newyear: "✨🎉", valentine: "💗", stpat: "☘️", easter: "🌸🥚", canada: "🍁", july4: "✨⭐", summer: "☀️", thanks: "🍂🍁", halloween: "🦇🍂", remember: "🌺",
               thanksus: "🍂🍁", xmas: "❄️✨🎄", planting: "🌱💧", growing: "🌽🌿", harvest: "🌾🍂", winter: "❄️", orange: "🧡", family: "✨", memorial: "⭐", victoria: "✨", labour: "✨",
               lunar: "🧧✨", eid: "🌙✨", holi: "🎨🌈", vaisakhi: "🌾✨", navratri: "🪔✨", diwali: "🪔✨" };
  var key = th[2], em = EMB[key] || "✨", acc = COL[key] || COL.winter, chars = Array.from(PART[key] || "✨");
  var reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  var css = doc.createElement("style");
  css.textContent =
    ":root{--ss2:" + acc + "}" +
    ".ss-sky{position:absolute;inset:0;overflow:hidden;pointer-events:none;z-index:0}" +
    ".ss-sky span{position:absolute;top:-24px;opacity:.5;animation:ssfall linear infinite}" +
    "@keyframes ssfall{0%{transform:translate(0,0) rotate(0)}100%{transform:translate(var(--dx),90px) rotate(260deg);opacity:0}}" +
    "#app-hd.ss-on>*:not(.ss-sky){position:relative;z-index:1}" +
    "#app-hd.ss-on::after{content:'';position:absolute;left:0;right:0;bottom:-1px;height:2px;pointer-events:none;background:linear-gradient(90deg,transparent,var(--ss2),transparent);background-size:40% 100%;background-repeat:no-repeat;animation:sssweep 7s ease-in-out infinite;opacity:.75}" +
    "@keyframes sssweep{0%{background-position:-40% 0}100%{background-position:140% 0}}" +
    ".ss-chip{display:inline-flex;align-items:center;gap:6px;flex:0 0 auto;max-width:240px;padding:2px 9px 2px 6px;border:1px solid color-mix(in srgb,var(--ss2) 50%,transparent);border-radius:999px;" +
      "background:color-mix(in srgb,var(--ss2) 10%,transparent);font:600 11px 'IBM Plex Sans',sans-serif;color:var(--s-ink,#e8edf3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;cursor:help}" +
    ".ss-chip i{font-style:normal;font-size:14px;line-height:1;animation:ssb 3.2s ease-in-out infinite}@keyframes ssb{0%,100%{transform:translateY(0)}50%{transform:translateY(-2px) rotate(-8deg)}}" +
    ".ss-chip b{font-weight:600;color:var(--ss2)}" +
    ".ss-fx body,.ss-fx main{cursor:var(--ss-cur)}.ss-fx a,.ss-fx button,.ss-fx [role=tab],.ss-fx [role=button],.ss-fx summary,.ss-fx label{cursor:pointer}.ss-fx input,.ss-fx textarea,.ss-fx select{cursor:auto}" +
    ".ss-tr{position:fixed;z-index:9999;pointer-events:none;font-size:13px;transform:translate(-50%,-50%);animation:sstr .9s ease-out forwards}" +
    "@keyframes sstr{0%{opacity:.9;transform:translate(-50%,-50%) scale(1)}100%{opacity:0;transform:translate(calc(-50% + var(--dx)),calc(-50% + 26px)) scale(.5) rotate(90deg)}}" +
    "@media (max-width:760px){.ss-chip b{display:none}}" +
    "@media (prefers-reduced-motion:reduce){.ss-sky,#app-hd.ss-on::after{display:none}.ss-chip i{animation:none}}";
  doc.head.appendChild(css);
  /* themed cursor + trail: everywhere, from the first paint */
  var cur = "url(\"data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28"><text x="2" y="22" font-size="20">' + em + "</text></svg>") + "\") 4 4, auto";
  doc.documentElement.classList.add("ss-fx"); doc.documentElement.style.setProperty("--ss-cur", cur);
  var lastT = 0, pool = 0;
  function trail(e) {
    var now = performance.now(); if (now - lastT < 70 || pool > 12) return; lastT = now; pool++;
    var t = doc.createElement("span"); t.className = "ss-tr no-invert"; t.textContent = chars[Math.floor(Math.random() * chars.length)];
    t.style.left = e.clientX + "px"; t.style.top = e.clientY + "px"; t.style.setProperty("--dx", ((Math.random() - .5) * 40).toFixed(0) + "px");
    doc.body.appendChild(t); setTimeout(function () { t.remove(); pool--; }, 900);
  }
  if (!reduce) doc.addEventListener("mousemove", trail, { passive: true });
  /* header: particles + sweep + chip, once #app-hd exists (shell.js builds it) */
  var tries = 0;
  (function mount() {
    var H = doc.getElementById("app-hd");
    if (!H) { if (++tries < 100) setTimeout(mount, 100); return; }
    if (H.classList.contains("ss-on")) return;
    H.classList.add("ss-on");
    if (!reduce) {
      var sky = doc.createElement("div"); sky.className = "ss-sky no-invert"; sky.setAttribute("aria-hidden", "true");
      for (var i = 0; i < 16; i++) { var sp = doc.createElement("span"); sp.textContent = chars[i % chars.length];
        sp.style.left = (Math.random() * 100).toFixed(1) + "%"; sp.style.animationDelay = (-Math.random() * 14).toFixed(1) + "s"; sp.style.animationDuration = (8 + Math.random() * 7).toFixed(1) + "s";
        sp.style.fontSize = (10 + Math.random() * 8).toFixed(0) + "px"; sp.style.setProperty("--dx", ((Math.random() - .5) * 120).toFixed(0) + "px"); sky.appendChild(sp); }
      H.insertBefore(sky, H.firstChild);
    }
    var R = doc.getElementById("ah-r"), chip = doc.createElement("span"); chip.className = "ss-chip no-invert";
    chip.title = th[3] + (th[4] ? " — " + th[4] : "") + (h && s ? "\n" + EMB[s[2]] + " " + s[3] + ": " + s[4] : "");
    chip.innerHTML = "<i>" + em + "</i><b>" + th[3].replace(/</g, "&lt;") + "</b>";
    if (R) R.insertBefore(chip, R.firstChild); else H.appendChild(chip);
  })();
  window.SEASON = { theme: key, title: th[3], season: s ? s[3] : null, fx: function () { return !reduce; } };
})();

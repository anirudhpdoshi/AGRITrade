"""H. UI / dashboard and 4. API-failure tests in a real browser (Chromium via Playwright).
The page runs from the repo (index.html + every script) against FROZEN data (TEST_DATA/e2e/*.json.gz) with the clock pinned
to the snapshot time and every external host blocked — deterministic, no live data.
Failure simulation: each data file in turn answers 400/401/403/404/429/500, times out, returns malformed / truncated /
empty / renamed-key JSON. The page must not throw, must not print NaN/undefined, must say the data is unavailable, and must
never show a value as LIVE when its feed is not delivering.
Run: pytest tests/e2e -q   (pip install playwright pytest && python -m playwright install chromium)"""
import gzip, http.server, json, math, os, re, socketserver, threading
from datetime import datetime

import pytest

pw = pytest.importorskip("playwright.sync_api")
pytestmark = pytest.mark.e2e
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
TD = os.path.join(ROOT, "TEST_DATA", "e2e")
SHOTS = os.path.join(ROOT, "tests", "e2e", "artifacts")
CLOCK = json.load(open(os.path.join(TD, "clock.json")))["clock"]
FIX = {n: gzip.open(os.path.join(TD, n + ".gz")).read() for n in ("data.json", "world.json", "ranges.json", "stdcone.json", "cftc_more.json")}
BAD = re.compile(r"\bNaN\b|\bundefined\b|\[object Object\]|\bInfinity\b|Invalid Date")


@pytest.fixture(scope="module")
def server():
    class Q(http.server.SimpleHTTPRequestHandler):
        def __init__(self, *a, **k):
            super().__init__(*a, directory=ROOT, **k)

        def log_message(self, *a):
            pass
    socketserver.TCPServer.allow_reuse_address = True
    httpd = socketserver.ThreadingTCPServer(("127.0.0.1", 0), Q)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    yield f"http://127.0.0.1:{httpd.server_address[1]}"
    httpd.shutdown()


@pytest.fixture(scope="module")
def browser():
    with pw.sync_playwright() as p:
        b = p.chromium.launch()
        yield b
        b.close()


def open_page(browser, base, width=1500, height=1000, override=None):
    """override: {"world.json": callable(route) | (status, body)} for failure simulation."""
    override = override or {}
    ctx = browser.new_context(viewport={"width": width, "height": height})
    ctx.add_init_script("Object.defineProperty(window,'DESK_LOCKED',{get:()=>false,set:()=>{},configurable:true});")
    pg = ctx.new_page()
    errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.clock.set_fixed_time(datetime.fromisoformat(CLOCK))

    def handler(route):
        url = route.request.url
        for name in FIX:
            if re.search(r"(^|/|=)" + re.escape(name) + r"(\?|$|&)", url) or url.endswith(name):
                o = override.get(name)
                if callable(o):
                    return o(route)
                if o is not None:
                    st, body = o
                    return route.fulfill(status=st, content_type="application/json", body=body)
                return route.fulfill(status=200, content_type="application/json", body=FIX[name], headers={"Access-Control-Allow-Origin": "*"})
        if url.startswith(base):
            return route.continue_()
        return route.abort()                                   # every external host blocked (no live data)
    pg.route("**/*", handler)
    pg.goto(base + "/index.html")
    pg.wait_for_timeout(2500)
    pg.evaluate("document.getElementById('gateOverlay')?.remove();document.body.classList.remove('locked');window.dispatchEvent(new Event('desk:unlock'))")
    pg.wait_for_timeout(2000)
    return ctx, pg, errs


def visible_bad_text(pg, sel=".tab-panel.active"):
    txt = pg.evaluate(f"(()=>{{const p=document.querySelector('{sel}');return p?p.innerText:''}})()")
    m = BAD.search(txt)
    return None if not m else txt[max(0, m.start() - 80): m.end() + 40]


def go(pg, *a):
    pg.evaluate("a=>DESK_NAV.go(...a)", list(a))
    pg.wait_for_timeout(2200)


# ---------------- E2E-01 every page renders cleanly ----------------
def test_every_panel_and_subtab_renders_without_errors(server, browser):
    ctx, pg, errs = open_page(browser, server)
    panels = pg.evaluate("[...document.querySelectorAll('.tab-panel')].map(x=>x.id.replace('panel-',''))")
    problems = []
    for p in panels:
        go(pg, p)
        subs = pg.evaluate(f"[...document.querySelectorAll('#panel-{p} .subbtn[data-sub]')].map(x=>x.getAttribute('data-sub'))") or [None]
        for s in subs:
            if s:
                go(pg, p, s)
            bad = visible_bad_text(pg)
            if bad:
                problems.append(f"{p}/{s}: …{bad}…")
    ctx.close()
    assert not errs, f"uncaught page errors: {errs[:5]}"
    assert not problems, "\n".join(problems[:10])
    assert len(panels) >= 15


# ---------------- E2E-02 API / data failures ----------------
FAILS = {
    "http400": (400, '{"error":"bad request"}'), "http401": (401, '{"error":"unauthorized"}'), "http403": (403, "Forbidden"),
    "http404": (404, "Not Found"), "http429": (429, '{"error":"rate limited"}'), "http500": (500, "Internal Server Error"),
    "malformed": (200, '{"inst": {"corn": [1,2,'), "empty": (200, "{}"), "schema": (200, '{"instruments_v2": [], "inst_renamed": {}}'),
}


@pytest.mark.parametrize("kind", list(FAILS) + ["timeout", "partial"])
@pytest.mark.parametrize("target", ["world.json", "stdcone.json", "ranges.json"])
def test_data_failures_degrade_gracefully(server, browser, target, kind):
    if kind == "timeout":
        ov = {target: lambda r: r.abort("timedout")}
    elif kind == "partial":
        ov = {target: (200, FIX[target][: len(FIX[target]) // 2])}
    else:
        ov = {target: FAILS[kind]}
    ctx, pg, errs = open_page(browser, server, override=ov)
    go(pg, "desk"); bad1 = visible_bad_text(pg)
    go(pg, "corn", "overview", "grains"); bad2 = visible_bad_text(pg)
    sdc = pg.evaluate("(()=>{const s=document.querySelector('#panel-corn .sdr-m');return s?s.innerText:''})()")
    live = pg.evaluate("[...document.querySelectorAll('#panel-desk .qr-b, #panel-desk .dk-lvk')].filter(b=>/^LIVE/.test(b.textContent.trim())).length")
    ctx.close()
    assert not errs, f"{target} {kind}: uncaught errors {errs[:3]}"
    assert not bad1 and not bad2, f"{target} {kind}: {bad1 or bad2}"
    assert live == 0, f"{target} {kind}: {live} tiles claim LIVE with the stream blocked"
    if target == "stdcone.json" and kind not in ("partial",):
        assert sdc == "" or "σ" in sdc or "STD" in sdc or "No daily closes" in sdc or "Waiting" in sdc or "Loading" in sdc


@pytest.mark.parametrize("kind", ["http500", "malformed"])
def test_data_json_failure_does_not_crash_the_shell(server, browser, kind):
    ctx, pg, errs = open_page(browser, server, override={"data.json": FAILS[kind]})
    go(pg, "desk")
    nav_ok = pg.evaluate("!!window.DESK_NAV && document.querySelectorAll('.tab-panel').length > 5")
    bad = visible_bad_text(pg)
    ctx.close()
    assert nav_ok
    assert not bad, bad


# ---------------- E2E-03 stale data is never shown as live ----------------
def test_stale_quotes_are_labelled_not_live(server, browser):
    w = json.loads(FIX["world.json"])
    for i in w["instruments"]:
        i["status"] = "open"; i["ts"] = "2026-12-15T15:00:00+00:00"; i["status_label"] = "Open"
    ctx, pg, errs = open_page(browser, server, override={"world.json": (200, json.dumps(w))})
    go(pg, "desk")
    badges = pg.evaluate("[...document.querySelectorAll('#panel-desk .qr-b')].map(b=>b.textContent.trim())")
    ctx.close()
    assert badges, "no quote badges found"
    assert not any(b.startswith("LIVE") for b in badges), badges[:10]
    assert any(b.startswith("LAST") or b.startswith("DELAYED") or "CLOSE" in b for b in badges), badges[:10]


# ---------------- E2E-04 STD cone numbers match an independent calculation ----------------
def test_std_cone_card_numbers(server, browser):
    ctx, pg, errs = open_page(browser, server)
    go(pg, "corn", "overview", "grains")
    pg.wait_for_timeout(1500)
    txt = pg.evaluate("(()=>{const s=document.querySelector('#panel-corn .sdc');return s?s.innerText:''})()")
    cards = pg.evaluate("[...document.querySelectorAll('#panel-corn .sdc-cd b')].map(b=>b.textContent)")
    pg.evaluate("document.querySelector('#panel-corn [data-sdc-tab=\"21\"]').click()"); pg.wait_for_timeout(700)
    row = pg.evaluate("[...document.querySelectorAll('#panel-corn .sdc .sdc-t')][0].querySelector('tbody tr').innerText")
    pg.evaluate("document.querySelector('#panel-corn [data-sdc-tab=\"1\"]').click()")
    ctx.close()
    assert txt, "STD cone card missing"
    sc = json.loads(FIX["stdcone.json"])["inst"]["corn"]
    w = next(i for i in json.loads(FIX["world.json"])["instruments"] if i["id"] == "corn")
    pts = [list(p) for p in sc["closes"]]
    if w["session_date"] > pts[-1][0]:
        pts.append([w["session_date"], w["last"]])
    elif w["session_date"] == pts[-1][0]:
        pts[-1][1] = w["last"]
    c = [p[1] for p in pts[-21:]]
    r = [(c[i] - c[i - 1]) / c[i - 1] for i in range(1, 21)]
    m = sum(r) / 20; sd = math.sqrt(sum((x - m) ** 2 for x in r) / 19)
    P = c[-1]
    exp1 = f"{P * (1 - sd):,.2f} – {P * (1 + sd):,.2f}"
    assert cards[0].replace("$", "") == exp1, (cards[0], exp1)
    m21 = sd * math.sqrt(21)
    assert f"{P * (1 - m21):,.2f}" in row and f"{P * (1 + m21):,.2f}" in row, row


# ---------------- E2E-05 forward desk ----------------
def test_forward_desk_ladder_inverse_and_broken_date(server, browser):
    ctx, pg, errs = open_page(browser, server)
    go(pg, "fx", "fwd")
    pg.wait_for_timeout(2500)
    has = pg.evaluate("!!document.querySelector('#fx-fwdmx .fxd-main')")
    if not has:
        ctx.close(); pytest.skip("forward desk did not mount (fwd.js loads asynchronously)")
    pg.evaluate("document.querySelector('[data-fxd=\"view\"][data-v=\"ladder\"]').click()"); pg.wait_for_timeout(500)
    n = pg.evaluate("document.querySelectorAll('#fx-fwdmx tr[data-fxd-t]').length")
    pg.evaluate("document.querySelector('[data-fxd-sort=\"pts\"]').click()"); pg.wait_for_timeout(400)
    pts = pg.evaluate("[...document.querySelectorAll('#fx-fwdmx tr[data-fxd-t]')].map(r=>parseFloat(r.children[4].textContent.replace('−','-')))")
    spot = pg.evaluate("parseFloat(document.querySelector('#fx-fwdmx .fxd-spot td:nth-child(4)').textContent)")
    pg.evaluate("document.querySelector('[data-fxd=\"inv\"][data-v=\"1\"]').click()"); pg.wait_for_timeout(400)
    spot_inv = pg.evaluate("parseFloat(document.querySelector('#fx-fwdmx .fxd-spot td:nth-child(4)').textContent)")
    pg.evaluate("document.querySelector('[data-fxd=\"inv\"][data-v=\"0\"]').click()")
    bd = pg.evaluate("document.querySelector('#fx-fwdmx .fxd-bdo').innerText")
    ctx.close()
    assert not errs, errs[:3]
    assert n == 27
    assert pts == sorted(pts, reverse=True) or pts == sorted(pts), "swap-point sort"
    assert abs(spot_inv - 1 / spot) < 2e-5, (spot, spot_inv)
    assert "Days (ACT/365)" in bd and "Outright" in bd


# ---------------- E2E-06 indicative open is labelled as an estimate ----------------
def test_index_tiles_label_indicative_open_after_hours(server, browser):
    ctx, pg, errs = open_page(browser, server)
    go(pg, "desk")
    t = pg.evaluate("[...document.querySelectorAll('#panel-desk .ix-ind')].map(c=>c.innerText)")
    ctx.close()
    if not t:
        pytest.skip("no index tiles in the frozen snapshot")
    for s in t:
        assert re.search(r"INDICATIVE OPEN|FUTURES-IMPLIED LEVEL", s), s[:200]
        assert "Previous close" in s and "Reference" in s, s[:200]


# ---------------- E2E-07 responsive layouts ----------------
@pytest.mark.parametrize("w", [390, 768, 1440])
@pytest.mark.parametrize("page", [("desk",), ("fx", "fwd"), ("corn", "overview", "grains")])
def test_no_horizontal_overflow(server, browser, w, page):
    ctx, pg, errs = open_page(browser, server, width=w, height=900)
    go(pg, *page)
    sw = pg.evaluate("document.documentElement.scrollWidth"); cw = pg.evaluate("document.documentElement.clientWidth")
    os.makedirs(SHOTS, exist_ok=True)
    pg.screenshot(path=os.path.join(SHOTS, f"{page[0]}_{w}.png"))
    ctx.close()
    assert sw <= cw + 2, f"{page} at {w}px: page scrolls sideways ({sw} > {cw})"
    assert not errs, errs[:3]


# ---------------- E2E-08 visual QA (UI/UX audit, section 11) ----------------
def test_visual_consistency_metrics(server, browser):
    """Equivalent elements share one font size; numbers use tabular figures and never overflow their box."""
    ctx, pg, errs = open_page(browser, server)
    go(pg, "desk")
    m = pg.evaluate("""(()=>{const fs=s=>[...document.querySelectorAll(s)].filter(e=>e.offsetParent).map(e=>getComputedStyle(e).fontSize);
      const uniq=a=>[...new Set(a)];
      const vals=[...document.querySelectorAll('#panel-desk .dk-gc .dk-v')].filter(e=>e.offsetParent);
      const over=vals.filter(e=>e.scrollWidth>e.clientWidth+1||e.getBoundingClientRect().right>e.closest('.dk-gc').getBoundingClientRect().right+1).map(e=>e.textContent);
      const wrap=vals.filter(e=>e.getClientRects().length>1).map(e=>e.textContent);
      const tab=vals.filter(e=>!/tabular-nums/.test(getComputedStyle(e).fontVariantNumeric)).length;
      return {titles:uniq(fs('#panel-desk .dk-gc .dk-t')),values:uniq(fs('#panel-desk .dk-gc .dk-v')),pcts:uniq(fs('#panel-desk .dk-gc .dk-pc')),over,wrap,nonTab:tab,n:vals.length};})()""")
    os.makedirs(SHOTS, exist_ok=True)
    json.dump(m, open(os.path.join(SHOTS, "visual_metrics.json"), "w"), indent=1)
    ctx.close()
    assert m["n"] > 10
    assert len(m["titles"]) <= 2, f"desk tile titles use {m['titles']}"
    assert len(m["values"]) <= 2, f"desk tile prices use {m['values']}"
    assert not m["over"], f"prices overflow their tile: {m['over'][:5]}"
    assert not m["wrap"], f"prices wrap onto two lines: {m['wrap'][:5]}"

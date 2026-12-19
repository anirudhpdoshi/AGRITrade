"""A. Market-data integrity on the JSON files the page actually loads (live repo data, marker `data`).
These read whatever the pipelines last wrote, so they are run on every push and daily; each check is a consistency rule
that must hold for ANY day's data (recomputed independently), plus freshness limits for the feeds the desk shows as current.
world.json is read from the `world` branch (git) — the test is skipped if that branch is not available locally."""
import json, math, os, statistics as st, subprocess, warnings
from datetime import datetime, timedelta, timezone

import pytest

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
pytestmark = pytest.mark.data


def strict_load(path_or_bytes):
    def bad(c):
        raise ValueError(f"non-JSON number {c}")
    raw = path_or_bytes if isinstance(path_or_bytes, (bytes, str)) and not os.path.exists(str(path_or_bytes)[:300]) else open(path_or_bytes, "rb").read()
    return json.loads(raw, parse_constant=bad)


def ts(s):
    d = datetime.fromisoformat(str(s).replace("Z", "+00:00"))
    assert d.tzinfo is not None, f"timestamp without a timezone: {s}"
    return d


@pytest.fixture(scope="module")
def D():
    return strict_load(os.path.join(ROOT, "data.json"))["DATA"]


@pytest.fixture(scope="module")
def W():
    r = subprocess.run(["git", "-C", ROOT, "show", "origin/world:world.json"], capture_output=True)
    if r.returncode:
        pytest.skip("world branch not fetched")
    return strict_load(r.stdout)


@pytest.mark.parametrize("name", ["data.json", "ranges.json", "stdcone.json", "cftc_more.json", "indices-data.json", "ai-debt.json", "metals.json", "mcap.json"])
def test_json_files_parse_with_no_nan_or_infinity(name):
    p = os.path.join(ROOT, name)
    if not os.path.exists(p):
        pytest.skip(f"{name} not in repo")
    strict_load(p)


def test_meta_timestamps_are_zoned_and_not_in_future(D):
    now = datetime.now(timezone.utc) + timedelta(minutes=10)
    for k, v in D["meta"]["asof"].items():
        assert ts(v) <= now, f"meta.asof.{k} is in the future: {v}"
    assert ts(D["meta"]["updated_at"]) <= now


CRITICAL_FEEDS = {"fx_spot": 4, "fx_closes": 5, "grains_settle": 5, "grains_quote": 5, "options": 6, "yields": 6, "cftc_grains": 11}


@pytest.mark.parametrize("feed,max_days", sorted(CRITICAL_FEEDS.items()))
def test_core_feeds_are_fresh(D, feed, max_days):
    """Calendar-day limits wide enough for weekends and a holiday; a feed older than this is stale and must not look current."""
    age = datetime.now(timezone.utc) - ts(D["meta"]["asof"][feed])
    assert age <= timedelta(days=max_days), f"{feed} last updated {D['meta']['asof'][feed]} ({age.days} days ago)"


def test_report_secondary_feed_age(D):
    stale = {k: v for k, v in D["meta"]["asof"].items() if k not in CRITICAL_FEEDS and datetime.now(timezone.utc) - ts(v) > timedelta(days=14)}
    for k, v in stale.items():
        warnings.warn(f"secondary feed {k} last updated {v}")
    failed = D["meta"].get("last_run", {}).get("failed") or []
    if failed:
        warnings.warn(f"last refresh reported failed parts: {failed}")


# ---------------- grains: fan, history, quotes ----------------
GR = ("corn", "wheat", "soybeans")


@pytest.mark.parametrize("g", GR)
def test_fan_is_consistent_with_its_own_closes(D, g):
    G = D["grains"][g]; f = G["fan"]; t = G["tail50"]
    ma20 = sum(t[-20:]) / 20; ma50 = sum(t[-50:]) / 50
    z = (t[-1] - ma20) / st.stdev(t[-20:])
    sig = st.stdev([t[i] - t[i - 1] for i in range(len(t) - 30, len(t))])
    assert abs(float(f["ma20"]) - ma20) <= 0.006, (f["ma20"], ma20)
    assert abs(float(f["ma50"]) - ma50) <= 0.006, (f["ma50"], ma50)
    assert abs(float(f["z"]) - z) <= 0.006, (f["z"], z)
    assert abs(f["sig"] - sig) <= 1e-9
    a = f["anchor"]
    assert f["r5"] == [round(a - 1.96 * sig * 5 ** .5, 2), round(a + 1.96 * sig * 5 ** .5, 2)]


@pytest.mark.parametrize("g", GR)
def test_history_is_continuous_and_emas_follow_the_recursion(D, g):
    H = D["grains"][g]["history"]
    ds = [h["d"] for h in H]
    assert ds == sorted(ds) and len(set(ds)) == len(ds), "dates must be unique and ascending"
    for a, b in zip(H, H[1:]):
        gap = (datetime.fromisoformat(b["d"]) - datetime.fromisoformat(a["d"])).days
        assert 1 <= gap <= 5, f"{g}: {gap}-day gap {a['d']} -> {b['d']}"
        for n in (20, 50):
            if a[f"ema{n}"] is not None and b[f"ema{n}"] is not None:
                assert abs(b[f"ema{n}"] - (a[f"ema{n}"] + 2 / (n + 1) * (b["s"] - a[f"ema{n}"]))) <= 2e-4, (g, n, b["d"])


@pytest.mark.parametrize("g", GR)
def test_quotes_and_settles_agree(D, g):
    G = D["grains"][g]
    for c, q in G["quotes"].items():
        if q.get("px") is None:
            continue
        assert q["px"] > 0 and ts(q["ts"])
        if q.get("settle") is not None:
            assert abs(q["px"] / q["settle"] - 1) < 0.06, (g, c, q["px"], q["settle"])
    so = G.get("settle_official") or {}
    if so.get("px"):
        assert not str(so.get("src", "")).startswith("IBKR"), "IBKR prices must not be written to site data"


@pytest.mark.parametrize("g", GR)
@pytest.mark.parametrize("leg", ["near", "far"])
def test_option_chain_totals_pcr_walls(D, g, leg):
    ch = D["grains"][g].get(leg)
    if not ch or not ch.get("rows"):
        pytest.skip("no chain")
    rows = ch["rows"]; ks = [r[0] for r in rows]
    assert ks == sorted(ks) and len(set(ks)) == len(ks)
    calls, puts = sum(r[1] or 0 for r in rows), sum(r[2] or 0 for r in rows)
    assert ch["calls"] == calls and ch["puts"] == puts
    assert abs(ch["pcr"] - round(puts / calls, 2)) <= 0.005
    u = ch["underlying"]
    if ch.get("call_wall"):
        assert ch["call_wall"][0] >= u and ch["call_wall"][1] == max(r[1] or 0 for r in rows if r[0] >= u)
    if ch.get("put_wall"):
        assert ch["put_wall"][0] <= u and ch["put_wall"][1] == max(r[2] or 0 for r in rows if r[0] <= u)


@pytest.mark.parametrize("g", GR)
def test_cftc_series_weekly_and_net_equals_long_minus_short(D, g):
    s = D["grains"][g]["cftc"]
    ds = [x["date"] for x in s]
    assert ds == sorted(ds) and len(set(ds)) == len(ds)
    for a, b in zip(ds, ds[1:]):
        assert 1 <= (datetime.fromisoformat(b) - datetime.fromisoformat(a)).days <= 14, (g, a, b)
    for x in s:
        assert x["net"] == x["long"] - x["short"], x
        if datetime.fromisoformat(x["date"]).weekday() != 1:
            warnings.warn(f"{g}: COT as-of date {x['date']} is not a Tuesday (as published by the CFTC API)")


def test_cftc_more_series(D):
    m = strict_load(os.path.join(ROOT, "cftc_more.json"))["markets"]
    for k, v in m.items():
        ds = [x["date"] for x in v["series"]]
        assert ds == sorted(ds) and len(set(ds)) == len(ds), k
        for x in v["series"]:
            if x.get("long") is not None and x.get("short") is not None:
                assert x["net"] == x["long"] - x["short"], (k, x["date"])


# ---------------- FX ----------------
def test_fx_closes_and_forward_inputs(D):
    c = D["fx"]["closes"]
    ds = [d for d, _ in c]
    assert ds == sorted(ds) and len(set(ds)) == len(ds)
    assert all(1.0 < v < 2.0 for _, v in c), "USD/CAD outside 1.0-2.0"
    I = D["fx"]["fwd_inputs"]
    for side in ("us", "ca"):
        for k, v in I[side]["nodes"].items():
            assert v is not None and -1 < v < 15, (side, k, v)


# ---------------- ranges / STD cone ----------------
def test_ranges_bands_follow_the_lognormal_formula():
    R = strict_load(os.path.join(ROOT, "ranges.json"))
    Z = R["z"]
    for k, e in R["inst"].items():
        for h, r in (e.get("ranges") or {}).items():
            s = r["sigma_pct"] / 100
            for b, z in Z.items():
                lo, hi = r["bands"][b]
                assert lo == pytest.approx(e["last"] * math.exp(-z * s), rel=5e-4), (k, h, b)
                assert hi == pytest.approx(e["last"] * math.exp(z * s), rel=5e-4), (k, h, b)


def test_grain_ranges_are_roll_adjusted():
    R = strict_load(os.path.join(ROOT, "ranges.json"))
    for k, e in R["inst"].items():
        if e.get("group") in ("grains", "oilseeds"):
            assert "roll_adjusted" in e, f"{k}: ranges built before the roll back-adjustment (BUG-001) — rerun the ranges job"


def test_stdcone_series():
    S = strict_load(os.path.join(ROOT, "stdcone.json"))
    if S.get("pending"):
        pytest.skip("stdcone.json not built yet")
    for k, v in S["inst"].items():
        ds = [d for d, _ in v["closes"]]
        assert ds == sorted(ds) and len(set(ds)) == len(ds), k
        assert len(v["closes"]) >= 21, k
        c = [x for _, x in v["closes"]]
        for n, arr in v["ema"].items():
            kk = 2 / (int(n) + 1)
            for i in range(1, len(c)):
                if arr[i] is not None and arr[i - 1] is not None:
                    assert abs(arr[i] - (arr[i - 1] + kk * (c[i] - arr[i - 1]))) <= 2e-6 * max(1, c[i]), (k, n, ds[i])
        if v["sym"].endswith("=F"):
            assert v["contract"] or v["continuous"], k


# ---------------- world.json (delayed quotes) ----------------
def test_world_quotes_internally_consistent_and_never_stale_as_live(W):
    up = ts(W["updated_at"])
    for i in W["instruments"]:
        if i.get("last") is None:
            continue
        assert i["last"] > 0 or i.get("kind") == "yield", i["id"]
        if i.get("prev_close") and i.get("chg") is not None and i.get("pct") is not None:
            assert i["chg"] == pytest.approx(i["last"] - i["prev_close"], abs=1e-6 * max(1, abs(i["last"]))), i["id"]
            assert i["pct"] == pytest.approx(i["chg"] / i["prev_close"] * 100, abs=1e-6), i["id"]
        if i.get("status") == "open" and i.get("ts"):
            assert up - ts(i["ts"]) <= timedelta(minutes=45), f"{i['id']} marked open with a quote {up - ts(i['ts'])} old"
        if i.get("high") is not None and i.get("low") is not None:
            assert i["low"] <= i["last"] * 1.0005 and i["high"] >= i["last"] * 0.9995, i["id"]


def test_cross_panel_corn_price_consistency(D, W):
    """The Desk tile (world.json, ¢/bu) and the grains panel (data.json, $/bu) quote the same front contract."""
    w = next((i for i in W["instruments"] if i["id"] == "corn"), None)
    if not w:
        pytest.skip("no corn in world.json")
    q = D["grains"]["corn"]["quotes"].get(D["grains"]["corn"]["fan"]["front"])
    if not q:
        pytest.skip("no front quote")
    assert abs(w["last"] / 100 / q["px"] - 1) < 0.03, (w["last"], q["px"])


# ---------------- G. AI debt ----------------
def test_ai_debt_rows_are_complete_and_traceable():
    A = strict_load(os.path.join(ROOT, "ai-debt.json"))["rows"]
    seen = set()
    for r in A:
        assert r["company"] and r["currency"] and r["issue_month"][:4].isdigit(), r
        if r["amount"] is None:                     # undisclosed amount: allowed only if kept out of every total (never counted as 0)
            assert r.get("include_in_total") is False and r.get("amount_usd_b") is None, r
            continue
        assert isinstance(r["amount"], (int, float)) and r["amount"] > 0, r
        assert r.get("sources"), f"no source for {r['company']} {r['issue_month']}"
        if r.get("amount_usd_b") is not None:
            assert r["amount_usd_b"] > 0
            if r["currency"] == "USD" and r.get("fx_rate_used") in (None, 1, 1.0):
                assert abs(r["amount_usd_b"] - r["amount"] / 1000) <= 0.0015 or abs(r["amount_usd_b"] - r["amount"]) <= 0.0015, r
        key = (r["company"], r["issue_month"], r["amount"], r["currency"], r["instrument_type"], r.get("yield_or_coupon_pct"), r.get("notes"))
        assert key not in seen or not r.get("include_in_total"), f"duplicate row counted twice: {key}"
        if r.get("include_in_total"):
            seen.add(key)


# ---------------- G. AI debt financial analytics (ai-debt-enhancement.json) ----------------
def _companies():
    p = os.path.join(ROOT, "ai-debt-enhancement.json")
    return strict_load(p)["companies"] if os.path.exists(p) else []


AIC = _companies()


def _close(a, b, tol):
    return a is None or b is None or abs(a - b) <= tol


def _d(x):
    return x if isinstance(x, dict) else {}


@pytest.mark.parametrize("c", AIC, ids=[c.get("ticker") or c["company"] for c in AIC])
def test_ai_debt_free_cash_flow_and_traceability(c):
    ds = _d(c.get("debt_service"))
    for k in ("latest_fy", "ttm"):
        d = _d(ds.get(k))
        if not d:
            continue
        assert d.get("accession") and d.get("period_end"), f"{c['company']} {k}: no SEC accession / period"
        if None not in (d.get("operating_cash_flow_usd_b"), d.get("capex_usd_b"), d.get("free_cash_flow_usd_b")):
            assert _close(d["free_cash_flow_usd_b"], d["operating_cash_flow_usd_b"] - d["capex_usd_b"], 0.0015), (c["company"], k)
    ttm = _d(ds.get("ttm"))
    if ds.get("debt_service_12m_usd_b") is not None and ttm.get("interest_expense_usd_b") is not None and ds.get("principal_maturing_12m_usd_b") is not None:
        assert _close(ds["debt_service_12m_usd_b"], ttm["interest_expense_usd_b"] + ds["principal_maturing_12m_usd_b"], 0.0025), (c["company"], "12M debt service = TTM interest + 12M principal")
    if ds.get("fcf_after_debt_service_usd_b") is not None and ttm.get("free_cash_flow_usd_b") is not None and ds.get("debt_service_12m_usd_b") is not None:
        assert _close(ds["fcf_after_debt_service_usd_b"], ttm["free_cash_flow_usd_b"] - ds["debt_service_12m_usd_b"], 0.0025), (c["company"], "FCF after debt service")
    if ds.get("verdict") in ("yes", "no") and ds.get("fcf_after_debt_service_usd_b") is not None and ttm.get("free_cash_flow_usd_b") is not None:
        assert (ds["verdict"] == "yes") == (ttm["free_cash_flow_usd_b"] >= ds["debt_service_12m_usd_b"]) or ds["verdict"] == "yes" and ds.get("debt_service_12m_usd_b") == 0, (c["company"], "verdict vs numbers")
    for y in c.get("annual_profile") or []:
        if not isinstance(y, dict):
            continue
        if None not in (y.get("operating_cash_flow_usd_b"), y.get("capex_usd_b"), y.get("free_cash_flow_usd_b")):
            assert _close(y["free_cash_flow_usd_b"], y["operating_cash_flow_usd_b"] - y["capex_usd_b"], 0.0015), (c["company"], y.get("year"))
        if y.get("ebitda_usd_b") is not None and y.get("ebit_usd_b") is not None:
            assert y["ebitda_usd_b"] >= y["ebit_usd_b"] - 0.0015, (c["company"], y.get("year"), "EBITDA < EBIT")


@pytest.mark.parametrize("c", AIC, ids=[c.get("ticker") or c["company"] for c in AIC])
def test_ai_debt_maturity_ladder_sums(c):
    L = _d(c.get("maturity_ladder"))
    p = _d(L.get("principal_maturing_usd_b"))
    if not p or not L.get("total_debt_at_schedule_date_usd_b"):
        pytest.skip("no maturity schedule")
    yrs = sorted(k for k in p if k.isdigit())
    years = sum(p[k] or 0 for k in yrs); m12 = p.get("maturing_12m") or 0; th = L.get("thereafter_total_usd_b") or 0
    # the 12-month bucket is either separate from the year buckets, or is the first fiscal-year bucket (non-December year ends)
    assert _close(L.get("schedule_total_usd_b"), m12 + years + th, 0.0025) or _close(L.get("schedule_total_usd_b"), years + th, 0.0025), (c["company"], L.get("schedule_total_usd_b"))
    first_is_12m = yrs and _close(L.get("schedule_total_usd_b"), years + th, 0.0025) and not _close(L.get("schedule_total_usd_b"), m12 + years + th, 0.0025)
    nxt = p.get(yrs[1]) if first_is_12m and len(yrs) > 1 else (p.get(yrs[0]) if yrs else None)
    if L.get("maturing_24m_usd_b") is not None and nxt is not None:
        assert _close(L["maturing_24m_usd_b"], m12 + nxt, 0.0025), c["company"]
    td = L["total_debt_at_schedule_date_usd_b"]
    for h in ("12m", "24m", "3y"):
        if L.get(f"pct_of_total_debt_{h}") is not None and L.get(f"maturing_{h}_usd_b") is not None:
            assert _close(L[f"pct_of_total_debt_{h}"], L[f"maturing_{h}_usd_b"] / td * 100, 0.011), (c["company"], h)


@pytest.mark.parametrize("c", AIC, ids=[c.get("ticker") or c["company"] for c in AIC])
def test_ai_debt_refinancing_scenarios(c):
    m = _d(_d(c.get("refinancing_scenarios")).get("maturing_12m"))
    P = m.get("maturing_principal_usd_b")
    if not P or not isinstance(m.get("scenarios"), dict):
        pytest.skip("no refinancing scenario")
    for k, s in m["scenarios"].items():
        if not isinstance(s, dict):
            continue
        bps = int(k.strip("+bps"))
        if s.get("incremental_annual_interest_usd_b") is not None:
            assert _close(s["incremental_annual_interest_usd_b"], P * bps / 1e4, 0.0011), (c["company"], k)

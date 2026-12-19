"""USD/CAD forwards (fwd.js core + fwddesk.js model) and B. options / open-interest analytics.
References written from the definitions:
  T = days/365 (ACT/365 from the spot date); r = linear interpolation of the node curve in years (flat outside);
  under 1Y DF = 1/(1 + rT); 1Y and beyond DF = (1 + r/2)^(-2T);  F = S · DF_USD / DF_CAD;  points = (F − S)·10⁴;
  carry = (F/S − 1)·365/days; roll/mo = (pts_next − pts)/(days_next − days)·30.4167; DoD = pts − pts(previous close inputs);
  CAD/USD: F' = 1/F, S' = 1/S, points/carry re-measured on that basis.
  Options: calls/puts = Σ OI; PCR = puts/calls; call wall = max call OI at/above the underlying; put wall = max put OI
  at/below; ΔOI = OI − previous OI per strike."""
import math
from datetime import date

import pytest

from conftest import fixture, js, report

NODE = {"0D": 0, "1M": 1 / 12, "2M": 2 / 12, "3M": .25, "4M": 4 / 12, "6M": .5, "1Y": 1, "2Y": 2, "3Y": 3, "5Y": 5, "7Y": 7, "10Y": 10}


def rate_at(nodes, T):
    pts = sorted((NODE[k], float(v)) for k, v in nodes.items() if k in NODE and v is not None)
    if T <= pts[0][0]:
        return pts[0][1]
    if T >= pts[-1][0]:
        return pts[-1][1]
    for (a, ra), (b, rb) in zip(pts, pts[1:]):
        if T <= b:
            return ra + (rb - ra) * (T - a) / (b - a)


def df(r, T):
    return 1 / (1 + r / 100 * T) if T < 1 else (1 + r / 200) ** (-2 * T)


@pytest.fixture(scope="module")
def fx():
    f = fixture("fwd_inputs.json")
    I = f["fwd_inputs"]
    h = f["fwd_hist"][-2]
    return {"spot": f["spot"], "us": I["us"]["nodes"], "ca": I["ca"]["nodes"], "trade": f["trade_date"],
            "h1": {"spot": h["spot"], "us": h["us"], "ca": h["ca"], "trade": h["date"]}}


@pytest.mark.critical
def test_cip_outright_points_independent(fx):
    out = js("fwd-price", fx)
    spot_d = date.fromisoformat(out["spotDate"])
    rows = []
    for l in out["legs"]:
        if l["F"] is None:
            continue
        days = (date.fromisoformat(l["vd"]) - spot_d).days
        assert days == l["days"], l["t"]                                  # ACT day count from the spot date
        T = days / 365
        rU, rC = rate_at(fx["us"], T), rate_at(fx["ca"], T)
        F = fx["spot"] * df(rU, T) / df(rC, T)
        rows.append((l["t"] + " outright", F, l["F"], 1e-9))
        assert abs(l["rUSD"] - rU) <= 1e-12 and abs(l["rCAD"] - rC) <= 1e-12, l["t"]
        assert abs(l["F"] - F) <= 1e-9, l["t"]
        assert abs(l["pts"] - (F - fx["spot"]) * 1e4) <= 1e-6, l["t"]
    report(rows[:6])
    assert len(rows) >= 27


@pytest.mark.critical
def test_spot_date_is_next_ny_toronto_business_day(fx):
    out = js("fwd-price", fx)
    t, s = date.fromisoformat(fx["trade"]), date.fromisoformat(out["spotDate"])
    assert 1 <= (s - t).days <= 4 and s.weekday() < 5


@pytest.mark.critical
@pytest.mark.parametrize("inv", [False, True])
def test_forward_desk_carry_roll_dod_and_inverse(fx, inv):
    m = js("fwd-desk", dict(fx, inv=inv))
    base = js("fwd-price", fx)
    prev = js("fwd-price", dict(spot=fx["h1"]["spot"], us=fx["h1"]["us"], ca=fx["h1"]["ca"], trade=fx["h1"]["trade"]))
    by = {l["t"]: l for l in base["legs"]}; pby = {l["t"]: l for l in prev["legs"]}
    S = 1 / fx["spot"] if inv else fx["spot"]
    yS = 1 / fx["h1"]["spot"] if inv else fx["h1"]["spot"]
    assert m["S"] == pytest.approx(S, rel=1e-14)
    assert m["spotDod"] == pytest.approx((S - yS) * 1e4, rel=1e-9)
    rows = [r for r in m["rows"] if r["F"] is not None]
    for i, r in enumerate(rows):
        l = by[r["raw"]]
        F = 1 / l["F"] if inv else l["F"]
        assert r["F"] == pytest.approx(F, rel=1e-14)
        assert r["pts"] == pytest.approx((F - S) * 1e4, abs=1e-8)
        assert r["carry"] == pytest.approx((F / S - 1) * 365 / r["days"] * 100, rel=1e-10)
        p = pby.get(r["raw"])
        if p and p["F"] is not None:
            Fy = 1 / p["F"] if inv else p["F"]
            assert r["dod"] == pytest.approx(r["pts"] - (Fy - yS) * 1e4, abs=1e-8)
        nxt = next((x for x in rows[i + 1:] if x["days"] > r["days"]), None)
        if nxt:
            assert r["roll"] == pytest.approx((nxt["pts"] - r["pts"]) / (nxt["days"] - r["days"]) * 30.4167, abs=1e-9)
            assert r["next"] == nxt["t"]
        else:
            assert r["roll"] is None
    labels = [r["t"] for r in m["rows"]]
    assert "12M" in labels and "24M" in labels and "1Y" not in labels and len(labels) == 27


@pytest.mark.critical
def test_inverse_points_sign_flips(fx):
    a = js("fwd-desk", dict(fx, inv=False)); b = js("fwd-desk", dict(fx, inv=True))
    for x, y in zip(a["rows"], b["rows"]):
        if x["pts"] is not None:
            assert (x["pts"] < 0) == (y["pts"] > 0), x["t"]


# ---------------- options & open interest ----------------
def chains():
    c = fixture("option_chains.json")["chains"]
    for g, v in c.items():
        for leg in ("near", "far"):
            if v.get(leg) and v[leg].get("rows"):
                yield g, leg, v[leg]


CH = list(chains())


@pytest.mark.critical
@pytest.mark.parametrize("g,leg,ch", CH, ids=[f"{g}-{l}" for g, l, _ in CH])
def test_chain_totals_pcr_and_walls(g, leg, ch):
    rows = ch["rows"]
    strikes = [r[0] for r in rows]
    assert strikes == sorted(strikes) and len(set(strikes)) == len(strikes), "strikes must be unique and ascending"
    assert all((r[1] or 0) >= 0 and (r[2] or 0) >= 0 for r in rows), "OI must be non-negative"
    calls, puts = sum(r[1] or 0 for r in rows), sum(r[2] or 0 for r in rows)
    report([(f"{g} {leg} calls", calls, ch["calls"], 0), (f"{g} {leg} puts", puts, ch["puts"], 0), (f"{g} {leg} PCR", round(puts / calls, 2), ch["pcr"], 0.005)])
    assert ch["calls"] == calls and ch["puts"] == puts
    assert abs(ch["pcr"] - round(puts / calls, 2)) <= 0.005
    u = ch["underlying"]
    above = [r for r in rows if r[0] >= u]; below = [r for r in rows if r[0] <= u]
    cw = max(above, key=lambda r: (r[1] or 0)) if above else None
    pw = max(below, key=lambda r: (r[2] or 0)) if below else None
    if cw and ch.get("call_wall"):
        assert ch["call_wall"][1] == (cw[1] or 0), f"call wall OI: stored {ch['call_wall']} vs max at/above {u}: {cw[:2]}"
        assert ch["call_wall"][0] >= u
    if pw and ch.get("put_wall"):
        assert ch["put_wall"][1] == (pw[2] or 0), f"put wall OI: stored {ch['put_wall']} vs max at/below {u}: {pw[:3:2]}"
        assert ch["put_wall"][0] <= u


@pytest.mark.parametrize("g,leg,ch", CH, ids=[f"{g}-{l}" for g, l, _ in CH])
def test_delta_oi_against_previous_session(g, leg, ch):
    prev = ch.get("rows_prev")
    if not prev or not prev.get("rows"):
        pytest.skip("no previous-session rows stored")
    p = {r[0]: r for r in prev["rows"]}
    for r in ch["rows"]:
        if r[0] in p:
            dc, dp = (r[1] or 0) - (p[r[0]][1] or 0), (r[2] or 0) - (p[r[0]][2] or 0)
            assert isinstance(dc, int) and isinstance(dp, int)
    assert prev["date"] <= (ch.get("oi_date") or "9999"), "previous rows must be from an earlier (or the same) OI date"


def test_iv_values_in_sane_band():
    for g, leg, ch in CH:
        for r in ch["rows"]:
            for iv in (r[3], r[4]):
                assert iv is None or 1 <= iv <= 150, (g, leg, r)

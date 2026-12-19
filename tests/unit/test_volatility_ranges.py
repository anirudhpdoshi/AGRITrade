"""D. Statistical volatility and range models.
  STD cone (sdrange.js): σ = sample std (N−1) of the last 20 simple close-to-close returns ending at the current price;
    period σ = σ√T; targets = P(1 ± kσ_T); annualised = σ√252.
  Ranges engine (scripts/ranges.py): log returns, realised vol × √252, bands = last · exp(±z σ_h) with z 1 / 1.96 / 3.353,
    σ_h = σ_daily √h; CBOT roll back-adjustment (roll_days / roll_adjust).
Statistical estimates, not guaranteed price boundaries — the tests check the arithmetic, not any probability claim."""
import math
import random

import numpy as np
import pytest

from conftest import fixture, js, report


def simple_returns(c):
    return [(c[i] - c[i - 1]) / c[i - 1] for i in range(1, len(c))]


def sstd(x):
    m = sum(x) / len(x)
    return math.sqrt(sum((v - m) ** 2 for v in x) / (len(x) - 1))


# ---------------- STD cone ----------------
@pytest.mark.critical
def test_std_cone_sigma_matches_independent_reference():
    s = fixture("stdcone_corn.json")
    pts = s["closes"]
    got = js("sdr-stats", {"pts": pts})
    c = [v for _, v in pts[-21:]]
    sd = sstd(simple_returns(c))
    report([("1-day σ (20 returns)", sd, got["sd"], 1e-12), ("annualised σ√252", sd * math.sqrt(252), got["sd"] * math.sqrt(252), 1e-10)])
    assert got["n"] == 20 and got["from"] == pts[-21][0] and got["base"] == pts[-1][0]
    assert abs(got["sd"] - sd) <= 1e-12
    assert abs(got["sd"] - float(np.std(simple_returns(c), ddof=1))) <= 1e-12


@pytest.mark.critical
@pytest.mark.parametrize("T", [1, 5, 21])
def test_std_cone_targets_scale_with_sqrt_t(T):
    s = fixture("stdcone_corn.json")
    got = js("sdr-stats", {"pts": s["closes"]})
    P, sd = got["px"], got["sd"]
    m = sd * math.sqrt(T)
    lo1, hi1, lo2, hi2 = P * (1 - m), P * (1 + m), P * (1 - 2 * m), P * (1 + 2 * m)
    assert hi1 - P == pytest.approx(P - lo1, rel=1e-12) and hi2 - P == pytest.approx(2 * (hi1 - P), rel=1e-12)
    # the page renders exactly these numbers; the e2e suite reads them back off the card
    assert lo2 < lo1 < P < hi1 < hi2


def test_std_cone_needs_21_closes():
    s = fixture("stdcone_corn.json")
    assert js("sdr-stats", {"pts": s["closes"][-20:]}) is None


def test_std_cone_constant_prices_give_zero_sigma_not_nan():
    pts = [[f"2026-11-{d:02d}", 100.0] for d in range(1, 22)]
    got = js("sdr-stats", {"pts": pts})
    assert got["sd"] == 0


@pytest.mark.critical
@pytest.mark.parametrize("frm,to,cal,exp", [
    ("2026-12-18", "2027-02-19", "grain", 41),   # Dec 25, Jan 1 closed; MLK Jan 18 and Presidents' Day Feb 15: no CBOT day session
    ("2026-12-18", "2026-12-24", "grain", 4),
    ("2026-12-18", "2026-12-29", "nse", 6),      # NSE closed Dec 25
    ("2026-12-18", "2027-01-15", "us", 18),      # NYSE: Dec 25 and Jan 1 closed
])
def test_trading_day_count_on_exchange_calendar(frm, to, cal, exp):
    assert js("sdr-tdays", {"from": frm, "to": to, "cal": cal}) == exp


@pytest.mark.critical
@pytest.mark.parametrize("rule,base,cal,exp", [
    ("us3f", "2026-12-18", "us", "2027-01-15"),   # third Friday after the base session
    ("us3f", "2026-12-17", "us", "2026-12-18"),
    ("nseTue", "2026-12-18", "nse", "2026-12-29"),
    ("bseThu", "2026-12-18", "nse", "2026-12-31"),
])
def test_default_options_expiry_rules(rule, base, cal, exp):
    assert js("sdr-expiry", {"rule": rule, "base": base, "cal": cal})["d"] == exp


# ---------------- ranges engine ----------------
def gbm(n=1300, sigma_d=0.012, seed=7, p0=100.0):
    rnd = random.Random(seed)
    C = [p0]
    for _ in range(n - 1):
        C.append(C[-1] * math.exp(rnd.gauss(0, sigma_d)))
    C = np.array(C)
    O = np.concatenate([[p0], C[:-1]])
    H, L = np.maximum(O, C) * 1.002, np.minimum(O, C) * 0.998
    d0 = np.datetime64("2021-01-04")
    dates = [str(d0 + np.timedelta64(i, "D")) for i in range(n)]
    return dates, O, H, L, C


@pytest.mark.critical
def test_ranges_engine_realised_vol_and_bands():
    import ranges
    dates, O, H, L, C = gbm()
    e, _ = ranges.engine(dates, O, H, L, C, (20, 60))
    r = np.diff(np.log(C))
    for w in (10, 20, 60):
        exp = float(np.std(r[-w:], ddof=1) * math.sqrt(252) * 100)
        assert e["rv"][str(w)] == pytest.approx(exp, abs=0.006), w
    sig = np.mean([np.std(r[-w:], ddof=1) * math.sqrt(252) for w in (20, 60)])
    assert e["sigma"] == pytest.approx(sig * 100, abs=0.006)
    last = float(C[-1])
    for key, h in (("d", 1), ("w", 5), ("m", 21)):
        R = e["ranges"][key]
        sd_h = sig / math.sqrt(252) * math.sqrt(h)
        assert R["sigma_pct"] == pytest.approx(sd_h * 100, abs=0.0006)
        for band, z in ranges.Z.items():
            lo, hi = R["bands"][band]
            assert lo == pytest.approx(last * math.exp(-z * sd_h), rel=2e-6), (key, band)
            assert hi == pytest.approx(last * math.exp(z * sd_h), rel=2e-6), (key, band)
            assert math.log(hi / last) == pytest.approx(-math.log(lo / last), rel=1e-4)   # log-symmetric


def test_ranges_z_values_match_stated_confidence():
    import ranges
    from statistics import NormalDist
    N = NormalDist()
    for band, z in ranges.Z.items():
        conf = {"68": 0.6827, "95": 0.95, "9992": 0.9992}[band]
        assert 2 * N.cdf(z) - 1 == pytest.approx(conf, abs=2e-4), band


@pytest.mark.critical
def test_roll_days_follow_cbot_last_trading_day():
    import ranges
    days = [str(np.datetime64("2026-12-01") + np.timedelta64(i, "D")) for i in range(31)]
    wk = [d for d in days if np.datetime64(d).astype("datetime64[D]").item().weekday() < 5]
    idx = ranges.roll_days("ZC=F", wk)
    assert [wk[i] for i in idx] == ["2026-12-15"]            # Dec contract LTD Mon Dec 14 -> roll on Tue Dec 15
    assert ranges.roll_days("^GSPC", wk) == []               # cash indices never roll


@pytest.mark.critical
def test_roll_adjust_removes_artificial_gap_and_keeps_latest_prices():
    import ranges
    wk = [d for d in (str(np.datetime64("2026-11-02") + np.timedelta64(i, "D")) for i in range(60)) if np.datetime64(d).astype("datetime64[D]").item().weekday() < 5]
    n = len(wk)
    C = np.array([4.20 + 0.001 * i for i in range(n)])
    i_roll = wk.index("2026-12-15")
    C[i_roll:] += 0.20                                      # new contract trades 20¢ over the old one
    O = C.copy(); O[i_roll] = C[i_roll] - 0.004             # new contract opens 0.4¢ under its close
    H, L = C + 0.01, C - 0.01
    O2, H2, L2, C2, rolls = ranges.roll_adjust("ZC=F", wk, O, H, L, C)
    r_raw = math.log(C[i_roll] / C[i_roll - 1])
    r_adj = math.log(C2[i_roll] / C2[i_roll - 1])
    assert rolls == ["2026-12-15"]
    assert r_raw > 0.04                                     # the raw series shows a ~4.7 % "move"
    assert r_adj == pytest.approx(math.log(C[i_roll] / O[i_roll]), abs=1e-12)   # only the new contract's own day move
    assert list(C2[i_roll:]) == list(C[i_roll:])            # latest prices untouched
    ret_raw = np.diff(np.log(C)); ret_adj = np.diff(np.log(C2))
    mask = np.ones(len(ret_raw), bool); mask[i_roll - 1] = False
    assert np.allclose(ret_raw[mask], ret_adj[mask])        # every other day's return unchanged


def test_roll_days_flag_the_real_corn_roll_artifacts():
    """Real ZC=F closes 2021-2024: the calendar rule must flag the days with known contract-switch jumps
    (Jul 2023 +16.8 %, Jul 2022 +13.1 %), and roll-day |returns| run several times the median (BUG-001)."""
    import ranges
    pts = fixture("corn_continuous_closes.json")["closes"]
    dates = [d for d, _ in pts]
    C = np.array([v for _, v in pts], float)
    idx = ranges.roll_days("ZC=F", dates)
    flagged = {dates[i] for i in idx}
    assert {"2023-07-17", "2022-07-15", "2023-12-15"} <= flagged
    r = np.abs(np.diff(np.log(C)))
    roll_med = float(np.median(r[[i - 1 for i in idx]])); other_med = float(np.median(np.delete(r, [i - 1 for i in idx])))
    assert roll_med > 2.5 * other_med

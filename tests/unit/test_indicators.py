"""C. Technical indicators — MA20/50/100, EMA20/50/100, STD20, z-score, the σ fan (ud_grains._fan_from), the desk's
EMA/SMA standard (ma-core.js) and the STD-cone EMAs (stdcone.ema_series). References are written out from the definitions:
  SMA_n = mean of the last n closes;  EMA_n seeded with SMA of the first n, then E += 2/(n+1)·(c − E);
  STD20 = sample standard deviation (n − 1) of the last 20 closes;  z = (close − MA20) / STD20."""
import math
import statistics as st

import pytest

from conftest import fixture, js, report

TOL = 1e-9


def sma(c, n):
    return sum(c[-n:]) / n


def ema_ref(c, n):
    out = [None] * len(c)
    if len(c) < n:
        return out
    e = sum(c[:n]) / n
    out[n - 1] = e
    for i in range(n, len(c)):
        e = e + 2.0 / (n + 1) * (c[i] - e)
        out[i] = e
    return out


def sstd(x):
    m = sum(x) / len(x)
    return math.sqrt(sum((v - m) ** 2 for v in x) / (len(x) - 1))


@pytest.fixture(scope="module")
def settles():
    s = fixture("corn_contract_settles.json")["settles"]
    return [(d, float(v)) for d, v in s]


@pytest.mark.critical
def test_fan_moving_averages_zscore_and_sigma(settles):
    import ud_grains
    fan, hist, tail = ud_grains._fan_from(settles)
    c = [v for _, v in settles]
    ma20, ma50, ma100 = sma(c, 20), sma(c, 50), sma(c, 100)
    z = (c[-1] - ma20) / sstd(c[-20:])
    diffs = [c[i] - c[i - 1] for i in range(1, len(c))]
    sig = sstd(diffs[-30:])
    report([("MA20", ma20, float(fan["ma20"]), 0.005), ("MA50", ma50, float(fan["ma50"]), 0.005), ("MA100", ma100, float(fan["ma100"]), 0.005),
            ("z-score", z, float(fan["z"]), 0.005), ("σ of daily changes (30)", sig, fan["sig"], TOL)])
    assert abs(float(fan["ma20"]) - ma20) <= 0.005          # stored as a 2-dp string
    assert abs(float(fan["ma50"]) - ma50) <= 0.005
    assert abs(float(fan["ma100"]) - ma100) <= 0.005
    assert abs(float(fan["z"]) - z) <= 0.005
    assert abs(fan["sig"] - sig) <= TOL
    assert fan["anchor"] == c[-1] and fan["settle_date"] == settles[-1][0]
    assert tail == c[-50:]


@pytest.mark.critical
def test_fan_emas_match_definition(settles):
    import ud_grains
    fan, hist, _ = ud_grains._fan_from(settles)
    c = [v for _, v in settles]
    for n in (20, 50, 100):
        exp = ema_ref(c, n)[-1]
        report([(f"EMA{n}", exp, fan[f"ema{n}"], 5e-5)])
        assert abs(fan[f"ema{n}"] - exp) <= 5e-5           # stored to 4 dp
    e20, e50 = ema_ref(c, 20), ema_ref(c, 50)
    for j, h in enumerate(hist):                           # the 25-session history rows
        i = len(c) - 25 + j
        assert abs(h["ma20"] - sma(c[: i + 1], 20)) <= 5e-5
        assert abs(h["ma50"] - sma(c[: i + 1], 50)) <= 5e-5
        assert abs(h["ema20"] - e20[i]) <= 5e-5 and abs(h["ema50"] - e50[i]) <= 5e-5


@pytest.mark.critical
def test_fan_ranges_use_sqrt_time_and_stated_z(settles):
    import ud_grains
    fan, _, _ = ud_grains._fan_from(settles)
    a, s = fan["anchor"], fan["sig"]
    for key, z, h in (("r5", 1.96, 5), ("r10", 1.96, 10), ("r10_99", 2.576, 10)):
        lo, hi = round(a - z * s * math.sqrt(h), 2), round(a + z * s * math.sqrt(h), 2)
        assert fan[key] == [lo, hi], key
        assert abs((hi - a) - (a - lo)) <= 0.011              # symmetric about the anchor (rounding only)


def test_fan_insufficient_history_is_not_invented(settles):
    import ud_grains
    short = settles[-60:]                                   # < 100 closes: no MA100, no EMA100 (needs n + 10)
    fan, _, _ = ud_grains._fan_from(short)
    assert fan["ma100"] is None and fan["ema100"] is None
    assert fan["ema50"] is not None


def test_fan_zero_standard_deviation_does_not_crash():
    """A flat 20-day window (limit-locked or a stale feed) has STD20 = 0: z must not divide by zero."""
    import ud_grains
    flat = [(f"2026-01-{i:02d}" if i < 32 else f"2026-02-{i - 31:02d}", 4.0 + (0.01 * i if i < 100 else 0)) for i in range(1, 140)]
    flat = [(f"d{i:03d}", v) for i, (_, v) in enumerate(flat)]
    flat[-25:] = [(d, 5.0) for d, _ in flat[-25:]]          # last 25 closes identical
    fan, _, _ = ud_grains._fan_from(flat)
    assert fan["z"] in ("0.00", None) or math.isfinite(float(fan["z"]))


@pytest.mark.critical
@pytest.mark.parametrize("typ", ["ema", "sma"])
@pytest.mark.parametrize("n", [20, 50, 100])
def test_ma_core_series_matches_definition(settles, typ, n):
    c = [v for _, v in settles]
    got = js("ma-series", {"c": c, "n": n, "type": typ})
    exp = ema_ref(c, n) if typ == "ema" else [None if i < n - 1 else sum(c[i - n + 1: i + 1]) / n for i in range(len(c))]
    assert len(got) == len(c)
    for g, e in zip(got, exp):
        assert (g is None and e is None) or abs(g - e) <= 1e-9


def test_ma_core_short_series_returns_nulls():
    assert js("ma-series", {"c": [1, 2, 3], "n": 20, "type": "ema"}) == [None, None, None]


@pytest.mark.critical
def test_stdcone_ema_series_matches_definition(settles):
    import stdcone
    c = [v for _, v in settles]
    for n in (9, 20, 50, 100, 200):
        got, exp = stdcone.ema_series(c, n), ema_ref(c, n)
        assert all((g is None and e is None) or abs(g - e) <= 1e-12 for g, e in zip(got, exp)), n


@pytest.mark.critical
def test_stored_stdcone_emas_obey_the_recursion():
    """Each stored EMA value must follow from the previous one and that day's close: E_t = E_t-1 + k (c_t − E_t-1)."""
    s = fixture("stdcone_corn.json")
    c = [v for _, v in s["closes"]]
    for n, arr in s["ema"].items():
        k = 2 / (int(n) + 1)
        for i in range(1, len(c)):
            if arr[i] is None or arr[i - 1] is None:
                continue
            assert abs(arr[i] - (arr[i - 1] + k * (c[i] - arr[i - 1]))) <= 2e-6, (n, i)

"""india_deriv.py: pricing, IV, Greeks, calendar, GARCH and term-structure checks (no network)."""
import math, os, sys
from datetime import date
import numpy as np
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "scripts"))
import india_deriv as M


def test_iv_roundtrip_and_parity():
    F, K, T = 26000.0, 26300.0, 14 / 365
    for call in (True, False):
        px = M.b76(F, K, T, 0.14, call)
        assert abs(M.iv76(px, F, K, T, call) - 0.14) < 1e-5
    c, p = M.b76(F, K, T, 0.14, True), M.b76(F, K, T, 0.14, False)
    assert abs((c - p) * math.exp(M.R * T) - (F - K)) < 1e-6   # put-call parity on the forward


def test_greeks():
    S, F, K, T = 25900.0, 26000.0, 26000.0, 7 / 365
    dc, g, thc, v = M.greeks(S, F, K, T, 0.13, True)
    dp, gp, thp, vp = M.greeks(S, F, K, T, 0.13, False)
    assert abs((dc - dp) - math.exp(-M.R * T) * F / S) < 1e-9 and g > 0 and v > 0 and thc < 0 and abs(g - gp) < 1e-12
    h = 1.0   # gamma against a finite difference of the call delta
    d_up = M.greeks(S + h, F * (S + h) / S, K, T, 0.13, True)[0]; d_dn = M.greeks(S - h, F * (S - h) / S, K, T, 0.13, True)[0]
    assert abs((d_up - d_dn) / (2 * h) - g) / g < 1e-3


def test_calendar():
    assert M.sessions_between(date(2026, 12, 15), date(2026, 12, 29)) == 9   # Dec 25 holiday
    assert M.next_sessions(date(2026, 12, 24), 1)[0] == date(2026, 12, 28)


def test_garch_recovers():
    rng = np.random.default_rng(1); w, a, b = 2e-6, 0.08, 0.9; s2 = w / (1 - a - b); r = []
    for _ in range(4000):
        x = math.sqrt(s2) * rng.standard_normal(); r.append(x); s2 = w + a * x * x + b * s2
    w_, a_, b_ = M.garch_fit(np.array(r))
    assert abs(a_ - a) < 0.04 and abs(b_ - b) < 0.05 and abs(a_ + b_ - 0.98) < 0.02


def test_term_variance():
    ex = [{"T": 7 / 365, "atm": 0.12}, {"T": 28 / 365, "atm": 0.14}]
    v = M.term_var(ex, 14 / 365)
    w0, w1 = 0.12 ** 2 * 7 / 365, 0.14 ** 2 * 28 / 365
    assert abs(v - (w0 + (w1 - w0) / 3)) < 1e-12
    assert abs(M.term_var(ex, 2 / 365) - 0.12 ** 2 * 2 / 365) < 1e-12


if __name__ == "__main__":
    for k, f in list(globals().items()):
        if k.startswith("test_"): f()
    print("india_deriv ok")

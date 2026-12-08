"""Owner, Dec 7 2026: NIFTY stayed on the Dec 4 close in the range engine — make sure it cannot happen silently again."""
import sys, os
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "scripts"))
import numpy as np
import ranges as R

R._IN = {"^NSEI": {"sym": "^NSEI", "quality": "EOD", "session_date": "2026-12-07", "open": 100.0, "high": 103.0, "low": 99.0, "last": 102.0}}
D, O, H, L, C = R.india_patch("^NSEI", ["2026-12-04"], np.array([1.0]), np.array([1.0]), np.array([1.0]), np.array([1.0]))
assert D == ["2026-12-04", "2026-12-07"] and C[-1] == 102.0, "official India close must be appended when Yahoo lags"
D, O, H, L, C = R.india_patch("^NSEI", ["2026-12-07"], np.array([1.0]), np.array([1.0]), np.array([1.0]), np.array([5.0]))
assert D == ["2026-12-07"] and C[-1] == 102.0, "same session: official close replaces Yahoo's"
lag = R.session_check({"NIFTY": {"sym": "^NSEI", "asof": "2026-12-04"}})
assert lag and lag[0]["expected"] == "2026-12-07", "a lagging Indian index must be flagged"
assert not R.session_check({"NIFTY": {"sym": "^NSEI", "asof": "2026-12-07"}}), "an up-to-date index must not be flagged"
print("ranges freshness: 4/4 passed")

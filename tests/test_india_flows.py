"""NSDL FPI parser — checks against a captured copy of the public report (Dec 1 2026)."""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "scripts"))
import india_flows as f
D = os.path.join(os.path.dirname(__file__), "fixtures")
L = [l.rstrip() for l in open(os.path.join(D, "nsdl_latest.txt"), encoding="utf-8")]
d = f.parse_daily(L)["2026-12-01"]
assert d["cash"]["equity"]["Sub-total"] == [79597.06, 69450.97, 10146.09, 1096.04], d["cash"]["equity"]
assert d["cash"]["total"]["Sub-total"][2] == 5054.65 and d["fx"] == 92.5699
assert d["der"]["idx_fut"] == [14406.0, 2539.16, 8075.0, 1443.6, 165036.0, 29028.0]
assert f.num("(1,234.50)") == -1234.5 and f.num("-") is None
yr, m = f.parse_year([l.rstrip() for l in open(os.path.join(D, "nsdl_year.txt"), encoding="utf-8")])
assert yr == 2026 and m["2026-11"]["equity"] == 156489 and m["2026-01"]["total"] == -29240
print("india flows: ok")
day = {"cash": {"equity": {"Sub-total": [10, 5, 5, 0.5]}, "debt_gl": {"Sub-total": [4, 6, -2, -0.2]}, "total": {"Sub-total": [900, 1000, -100, -10]}}}
f.fix_total(day); assert day["cash"]["total"]["Sub-total"] == [14, 11, 3, 0.3], day
print("india flows totals: ok")

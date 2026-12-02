"""ixchain: expiry classification (monthly = third Friday, Thursday when that Friday is a holiday; weekly = other Fridays)."""
import os, sys
from datetime import date
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "scripts"))
import ixchain as X
assert X.third_friday(date(2026, 12, 1)) == date(2026, 12, 18)
assert X.kind(date(2026, 12, 18)) == "monthly" and X.kind(date(2026, 12, 11)) == "weekly" and X.kind(date(2026, 12, 9)) == "daily"
assert X.kind(date(2027, 3, 18), [date(2027, 3, 18), date(2027, 3, 19)]) == "daily"   # a Thursday before a listed monthly Friday is a daily
assert X.kind(date(2026, 4, 16), [date(2026, 4, 16)]) == "monthly"                       # Friday Apr 17 listed? not listed → Thursday is the monthly
assert X.num(float("nan")) is None and X.num("3.5") == 3.5
assert X.kind(date(2026, 12, 24)) == "weekly" and X.kind(date(2026, 12, 31)) == "quarterly"
print("ixchain: ok")

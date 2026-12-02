"""Market radar engine (India / US): levels, fresh-high/low flags against the correct prior period, returns, missing history."""
import os, sys
from datetime import datetime, timezone, timedelta, date
import pandas as pd
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "scripts"))
import markets as M

IST = M.IST
def daily_frame(days, start=1000.0):
    idx, rows, v = [], [], start
    d = datetime(2025, 1, 1)
    while len(idx) < days:
        if d.weekday() < 5:
            idx.append(pd.Timestamp(d)); rows.append([v, v + 5, v - 5, v]); v += 1
        d += timedelta(days=1)
    return pd.DataFrame(rows, index=pd.DatetimeIndex(idx), columns=["Open", "High", "Low", "Close"])

def intra_frame(day, closes):
    t0 = datetime(day.year, day.month, day.day, 9, 15, tzinfo=IST)
    idx = [pd.Timestamp(t0 + timedelta(minutes=5 * i)) for i in range(len(closes))]
    return pd.DataFrame([[c, c + 1, c - 1, c] for c in closes], index=pd.DatetimeIndex(idx), columns=["Open", "High", "Low", "Close"])

u = {"id": "t", "name": "T", "short": "T", "group": "broad", "sym": "^T"}
d = daily_frame(400)
last_day = d.index[-1].date()
sess = last_day + timedelta(days=3 if last_day.weekday() == 4 else 1)
prev_close = float(d["Close"].iloc[-1])
it = intra_frame(sess, [prev_close + 10, prev_close + 20, prev_close + 30])
r = M.build(u, d, it, datetime.now(timezone.utc))
assert r["session_date"] == sess.isoformat()
assert abs(r["prev_close"] - prev_close) < 1e-9
assert abs(r["chg"] - 30) < 1e-9
assert r["history"] and r["levels"]["day"][0] == prev_close + 31
# a steady uptrend: today's high clears the previous week, month, 20-day and 52-week highs; no fresh lows
f = r["flags"]
assert f["above_prev_week_high"] and f["above_prev_month_high"] and f["new_20d_high"] and f["new_52w_high"]
assert not f["below_prev_week_low"] and not f["new_52w_low"]
# reference excludes today: the previous-week high is the prior week's own max
assert r["levels"]["prev_week"][0] < r["levels"]["week"][0]
assert r["returns"]["1W"] is not None and r["returns"]["1W"] > 0 and r["returns"]["5Y"] is None
S = r["series"]; assert len(S["dd"]) == len(S["c"]) - 1 and S["c"][-1] == round(r["last"], 2)
assert (date.fromisoformat(S["t0"]) + timedelta(days=sum(S["dd"]))) == sess
assert r["spark"][-1] == round(prev_close + 30, 2)
# index with intraday bars only (Yahoo daily history missing): previous close from the prior session's last 5-min bar, no levels
prevday = intra_frame(last_day, [500.0, 510.0])
it2 = pd.concat([prevday, intra_frame(sess, [520.0, 525.0])])
r2 = M.build(u, None, it2, datetime.now(timezone.utc))
assert r2["prev_close"] == 510.0 and abs(r2["pct"] - (525 / 510 - 1) * 100) < 1e-9
assert r2["history"] is False and "levels" not in r2 and "flags" not in r2
# quote previous close (official) beats the previous session's last 5-min bar; official close replaces the last bar after the session
r3 = M.build(u, None, it2, datetime.now(timezone.utc), {"last": 526.5, "prev": 511.0, "sess": sess.isoformat()}, closed=True)
assert r3["prev_close"] == 511.0 and r3["last"] == 526.5 and r3["basis"]["last"] == "quote close"
r4 = M.build(u, d, it, datetime.now(timezone.utc), None, closed=False)
assert r4["basis"] == {"last": "5-min bar", "prev": "daily close"}
# breakouts: steady uptrend -> today's high breaks the previous week high at the first bar, holding; streak of higher highs
b = r["breaks"]["prev_week_high"]; assert b["hit"] and b["holding"] and not b["failed"]
# broken today (first session of the week) -> time of the first bar; broken earlier this week -> the date, no time
if sess.weekday() == 0: assert b["at"].startswith(sess.isoformat()) and b["since"] is None
else: assert b["at"] is None and b["since"] is not None and b["since"] < sess.isoformat()
# the 52-week reference already includes earlier sessions, so it is always today's own break
assert r["breaks"]["w52_high"]["at"].startswith(sess.isoformat()) and r["breaks"]["w52_high"]["since"] is None
assert r["breaks"]["prev_week_low"]["hit"] is False and r["streak"]["higher_highs"] >= 5 and r["streak"]["lower_lows"] == 0
# failed breakout: spike above the 20-day high, close back below it
spike = intra_frame(sess, [prev_close + 30, prev_close - 40])
rf = M.build(u, d, spike, datetime.now(timezone.utc))
lvl = rf["breaks"]["d20_high"]["level"]; assert prev_close + 31 > lvl and rf["breaks"]["d20_high"]["failed"]
# session clock
assert M.session_state(datetime(2026, 12, 25, 6, 0, tzinfo=timezone.utc))[0] == "holiday"
assert M.session_state(datetime(2026, 12, 2, 6, 0, tzinfo=timezone.utc))[0] == "open"
assert M.session_state(datetime(2026, 12, 2, 3, 40, tzinfo=timezone.utc))[0] == "pre"
assert M.session_state(datetime(2026, 12, 5, 6, 0, tzinfo=timezone.utc))[0] == "closed"
# US session: NYSE hours, holiday, early close
M.use("us")
assert M.session_state(datetime(2026, 12, 2, 15, 0, tzinfo=timezone.utc))[0] == "open"
assert M.session_state(datetime(2026, 12, 25, 15, 0, tzinfo=timezone.utc))[0] == "holiday"
assert M.session_state(datetime(2026, 12, 24, 18, 30, tzinfo=timezone.utc))[0] == "closed"   # 1:30 pm ET, after the 1 pm early close
assert M.session_state(datetime(2026, 12, 24, 17, 30, tzinfo=timezone.utc))[0] == "open"
M.use("india")
print("test_markets ok")

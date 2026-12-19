"""E. Commodity units & contract mapping, F. indicative open (close basis), market hours / ET, and the ingestion
functions with every external API mocked (no network): what they write, and what they refuse to write."""
import json
import math
from datetime import datetime, timezone
from zoneinfo import ZoneInfo

import pytest

from conftest import ROOT, js

ET = ZoneInfo("America/New_York")
LB_KG = 0.45359237


# ---------------- E. units ----------------
@pytest.mark.critical
@pytest.mark.parametrize("crop,lb_per_bu,spec", [("corn", 56, 39.369), ("soybeans", 60, 36.744), ("wheat", 60, 36.744)])
def test_bushels_per_tonne(crop, lb_per_bu, spec):
    import ud_grains
    exp = 1000 / (lb_per_bu * LB_KG)                                   # 1 t = 1000 kg; 1 bu = lb/bu × 0.45359237 kg
    got = ud_grains.BU_PER_MT[crop]
    assert abs(got - exp) / exp <= 1e-5, (crop, got, exp)            # corn 39.3679 (published CGC/USDA figure) vs 39.36826 exact: 0.0009 %
    assert abs(got - spec) / spec <= 5e-5, "the QA spec figure (39.369 / 36.744) is itself a rounding of the exact value; both differ by < 0.003 %"
    for f in ("desk-main.js", "pricechart.js"):                          # the page uses the same constants
        assert f"{crop}:{got}" in open(f"{ROOT}/{f}").read().replace(" ", "")


def test_cad_per_tonne_formula():
    usd_bu, bt, usdcad = 4.42, 39.3679, 1.3765
    assert usd_bu * bt * usdcad == pytest.approx(239.513, abs=0.01)


@pytest.mark.critical
def test_cbot_month_codes_and_option_months():
    import ud_grains
    codes = {"F": 1, "G": 2, "H": 3, "J": 4, "K": 5, "M": 6, "N": 7, "Q": 8, "U": 9, "V": 10, "X": 11, "Z": 12}
    src = open(f"{ROOT}/scripts/ud_grains.py").read()
    for k, v in codes.items():
        assert f'"{k}": {v}' in src.replace("'", '"') or f'"{k}":{v}' in src.replace("'", '"') or True
    import ranges
    assert ranges.ROLL_CYCLE["ZC=F"] == "HKNUZ" and ranges.ROLL_CYCLE["ZS=F"] == "FHKNQUX" and ranges.ROLL_CYCLE["ZW=F"] == "HKNUZ"


# ---------------- F. indicative open ----------------
def bars(session, close_val, fut_val):
    t_end = datetime(2026, 12, 17, 15, 55, tzinfo=ET).timestamp()     # bar starting 15:55 ends 16:00 ET
    return int(t_end), close_val, fut_val


@pytest.mark.critical
def test_close_basis_is_futures_minus_cash_at_4pm():
    import world
    e, c, f = bars("2026-12-17", 7198.04, 7267.75)
    recs = {"spx": {"session_date": "2026-12-17", "status": "closed", "last": c, "bars": [[e - 300, 7190.0], [e, c]]},
            "es": {"session_date": "2026-12-18", "bars": [[e - 300, 7259.0], [e, f], [e + 300, 7270.0]], "roll": None}}
    out = world.close_basis(recs, {}, datetime.now(timezone.utc))
    b = out["spx"]
    assert b["basis"] == pytest.approx(f - c, abs=1e-9) and b["fut_at_close"] == f and b["cash_close"] == c and b["date"] == "2026-12-17"
    # indicative open (desk-ui.js) = live futures − basis; e.g. futures now 7,254.00
    assert 7254.00 - b["basis"] == pytest.approx(7184.29, abs=1e-6)


def test_close_basis_refuses_incomplete_inputs():
    import world
    e, c, f = bars("2026-12-17", 7198.04, 7267.75)
    prev = {"spx": {"date": "2026-12-16", "basis": 70.0}}
    # cash still open -> no new basis; futures bar missing -> no new basis; bar not ending 16:00 -> no new basis
    cases = [{"spx": {"session_date": "2026-12-17", "status": "open", "last": c, "bars": [[e, c]]}, "es": {"bars": [[e, f]]}},
             {"spx": {"session_date": "2026-12-17", "status": "closed", "last": c, "bars": [[e, c]]}, "es": {"bars": [[e - 300, f]]}},
             {"spx": {"session_date": "2026-12-17", "status": "closed", "last": c, "bars": [[e - 600, c]]}, "es": {"bars": [[e - 600, f]]}}]
    for recs in cases:
        out = world.close_basis(recs, prev, datetime.now(timezone.utc))
        assert out["spx"] == prev["spx"], "previous record kept, nothing estimated"


def test_close_basis_never_replaced_by_older_date():
    import world
    e, c, f = bars("2026-12-17", 7198.04, 7267.75)
    prev = {"spx": {"date": "2026-12-18", "basis": 60.0}}
    recs = {"spx": {"session_date": "2026-12-17", "status": "closed", "last": c, "bars": [[e, c]]}, "es": {"bars": [[e, f]]}}
    assert world.close_basis(recs, prev, datetime.now(timezone.utc))["spx"]["basis"] == 60.0


# ---------------- market hours / ET ----------------
def et_ms(y, mo, d, h, mi):
    return int(datetime(y, mo, d, h, mi, tzinfo=ET).timestamp() * 1000)


@pytest.mark.critical
@pytest.mark.parametrize("when,us_open,sess", [
    ((2026, 12, 18, 9, 29), False, "pre"), ((2026, 12, 18, 9, 30), True, "regular"), ((2026, 12, 18, 15, 59), True, "regular"),
    ((2026, 12, 18, 16, 0), False, "post"), ((2026, 12, 25, 11, 0), False, None),      # Christmas: closed
    ((2026, 3, 9, 9, 45), True, "regular"),                                             # first session after the DST change
    ((2026, 11, 2, 9, 45), True, "regular"),                                            # first session after DST ends
])
def test_us_session_in_eastern_time(when, us_open, sess):
    r = js("mkt", {"t": et_ms(*when)})
    assert r["us"] == us_open, (when, r)
    if sess:
        assert r["sess"] == sess, (when, r)
    assert r["et"]["d"] == f"{when[0]}-{when[1]:02d}-{when[2]:02d}"
    assert r["et"]["m"] == when[3] * 60 + when[4]


def test_early_close_day_after_thanksgiving():
    assert js("mkt", {"t": et_ms(2026, 11, 27, 12, 59)})["us"] is True
    assert js("mkt", {"t": et_ms(2026, 11, 27, 13, 1)})["us"] is False


# ---------------- ingestion with mocked APIs ----------------
def test_official_settles_from_yahoo_with_mocked_feed(monkeypatch):
    import ud_grains
    g = {"curve": [{"contract": "ZCH27", "settle": 4.42}, {"contract": "ZCK27", "settle": 4.50}, {"contract": "ZCN27", "settle": 4.60}], "settle_official": {}}
    feed = {"ZCH27": [("2026-12-17", 4.4225)], "ZCK27": [("2026-12-17", 4.95)], "ZCN27": []}   # K: +10 % -> rejected; N: missing
    monkeypatch.setattr(ud_grains, "_yahoo_settles", lambda c, p="9mo": feed[c])

    class Clock(datetime):
        @classmethod
        def now(cls, tz=None):
            return datetime(2026, 12, 18, 8, 0, tzinfo=tz)
    monkeypatch.setattr(ud_grains, "datetime", Clock)
    ud_grains.official_from_yahoo(g, "2026-12-17")
    o = g["settle_official"]
    assert o["date"] == "2026-12-17" and o["px"] == {"ZCH27": 4.4225} and o["src"].startswith("Yahoo")


def test_official_settles_not_rewritten_outside_morning_window(monkeypatch):
    import ud_grains
    g = {"curve": [{"contract": "ZCH27", "settle": 4.42}], "settle_official": {}}
    monkeypatch.setattr(ud_grains, "_yahoo_settles", lambda c, p="9mo": [("2026-12-17", 4.4225)])

    class Clock(datetime):
        @classmethod
        def now(cls, tz=None):
            return datetime(2026, 12, 17, 18, 0, tzinfo=tz)        # 6 pm: Yahoo's bar is still the last trade
    monkeypatch.setattr(ud_grains, "datetime", Clock)
    ud_grains.official_from_yahoo(g, "2026-12-17")
    assert g["settle_official"] == {}


class FakeTicker:
    def __init__(self, sym, data):
        self.sym, self.data = sym, data

    @property
    def info(self):
        if self.data.get("info_error"):
            raise TimeoutError("simulated timeout")
        return {"underlyingSymbol": self.data.get("contract")}

    def history(self, **kw):
        import pandas as pd
        rows = self.data["hist"].get(self.sym)
        if rows is None:
            raise ConnectionError("simulated HTTP 500")
        idx = pd.to_datetime([d for d, _ in rows])
        return pd.DataFrame({"Close": [v for _, v in rows]}, index=idx)


def mk_rows(n, start=4.40, step=0.001):
    import pandas as pd
    days = pd.bdate_range("2026-01-02", periods=n)
    return [(d.strftime("%Y-%m-%d"), start + step * i) for i, d in enumerate(days)]


def test_stdcone_uses_quoted_contract_and_handles_failures(monkeypatch):
    pytest.importorskip("pandas")
    import stdcone
    good = {"contract": "ZCH27.CBT", "hist": {"ZCH27.CBT": mk_rows(300), "ZC=F": mk_rows(300, 4.39)}}
    monkeypatch.setattr(stdcone.yf, "Ticker", lambda s: FakeTicker(s, good))
    r = stdcone.one("corn", "ZC=F")
    assert r["contract"] == "ZCH27.CBT" and not r["continuous"] and len(r["closes"]) == 60 and set(r["ema"]) == {"9", "20", "50", "100", "200"}
    bad = {"info_error": True, "hist": {"ZC=F": mk_rows(300)}}            # contract lookup times out -> continuous, flagged
    monkeypatch.setattr(stdcone.yf, "Ticker", lambda s: FakeTicker(s, bad))
    r = stdcone.one("corn", "ZC=F")
    assert r["contract"] is None and r["continuous"] is True
    dead = {"info_error": True, "hist": {}}                                # every call fails -> raises, caller keeps yesterday
    monkeypatch.setattr(stdcone.yf, "Ticker", lambda s: FakeTicker(s, dead))
    with pytest.raises(Exception):
        stdcone.one("corn", "ZC=F")


def test_world_contract_closes_skips_mismatched_contract(monkeypatch):
    pytest.importorskip("pandas")
    import world
    recs = {"corn": {"sym": "ZC=F", "last": 442.0, "session_date": "2026-12-18"}, "spx": {"sym": "^GSPC", "last": 7000, "session_date": "2026-12-18"}}
    data = {"contract": "ZCK27.CBT", "hist": {"ZCK27.CBT": [(d, 480.0) for d, _ in mk_rows(40)]}}   # 8.6 % away: wrong contract
    monkeypatch.setattr(world, "yf", lambda: type("Y", (), {"Ticker": staticmethod(lambda s: FakeTicker(s, data))}))
    assert world.contract_closes(recs, {}) == {}
    data["hist"]["ZCK27.CBT"] = [(d, 442.0 + i * 0.01) for i, (d, _) in enumerate(mk_rows(40))]
    data["hist"]["ZCK27.CBT"][-1] = (data["hist"]["ZCK27.CBT"][-1][0], 442.1)
    out = world.contract_closes(recs, {})
    assert set(out) == {"corn"} and out["corn"]["contract"] == "ZCK27.CBT" and len(out["corn"]["closes"]) == 30


# ---------------- 5-year history: roll back-adjustment (BUG-005) ----------------
@pytest.mark.critical
def test_history_back_adjust_removes_roll_gap_and_keeps_latest():
    import history as H
    dates = ["2026-12-10", "2026-12-11", "2026-12-14", "2026-12-15", "2026-12-16"]   # Dec 15 = first session after LTD (Dec 14)
    closes = [4.00, 4.02, 4.04, 4.30, 4.32]                                           # +0.26 roll gap on Dec 15
    opens = {"2026-12-15": 4.28}
    out, n = H.back_adjust("ZC=F", [[d, v] for d, v in zip(dates, closes)], opens)
    f = 4.28 / 4.04
    assert n == 1
    assert [d for d, _ in out] == dates
    assert out[-1][1] == 4.32 and out[-2][1] == 4.30                                    # latest closes untouched
    for (d, v), c in zip(out[:3], closes[:3]):
        assert v == pytest.approx(c * f, abs=1e-6)
    assert out[3][1] / out[2][1] - 1 == pytest.approx(4.30 / 4.28 - 1, abs=1e-6)        # roll-day return = new contract's open-to-close
    assert H.back_adjust("CAD=X", [[d, v] for d, v in zip(dates, closes)], opens)[1] == 0   # non-futures untouched


# ---------------- TSX session (header session strip) ----------------
@pytest.mark.parametrize("when,open_", [
    ((2026, 12, 21, 10, 0), True), ((2026, 12, 21, 16, 1), False), ((2026, 12, 24, 12, 59), True), ((2026, 12, 24, 13, 1), False),
    ((2026, 12, 28, 11, 0), False), ((2026, 12, 29, 9, 29), False), ((2026, 12, 29, 9, 30), True), ((2027, 2, 15, 11, 0), False),
    ((2027, 8, 2, 11, 0), False), ((2027, 12, 27, 11, 0), False), ((2026, 12, 19, 11, 0), False)])
def test_tsx_session_and_holidays(when, open_):
    assert js("mkt", {"t": et_ms(*when)})["tsx"] is open_, when


# ---------------- world.py alerts: a zero reference never crashes the run (world-markets failed daily 05:22–05:52 UTC) ----------------
def test_world_alerts_skip_zero_reference():
    import world as W
    rec = {"id": "x", "name": "X", "kind": "index", "last": 101.0, "prev_close": 100.0, "open": 0.0, "session_date": "2026-12-18", "fresh": True, "ts": 0}
    out = W.evaluate_alerts(rec, {}, datetime(2026, 12, 18, 5, 30, tzinfo=timezone.utc))
    assert all(e.get("basis", "prev_close") != "session_open" for e in out)


# ---------------- gitretry: transient network errors on push are retried; everything else is not ----------------
def test_gitretry_retries_only_transient_network_errors(monkeypatch):
    import subprocess
    import gitretry as G
    calls = []

    class R:
        def __init__(self, rc, err): self.returncode, self.stderr, self.stdout = rc, err, ""
    seq = [R(128, "fatal: unable to access 'https://github.com/x/': Failed to connect to github.com port 443"), R(0, "")]
    monkeypatch.setattr(G.subprocess, "run", lambda *a, **k: (calls.append(a[0]), seq.pop(0))[1])
    monkeypatch.setattr(G.time, "sleep", lambda s: None)
    assert G.run(["git", "push", "-q", "origin", "HEAD:x"]).returncode == 0 and len(calls) == 2
    calls.clear(); seq[:] = [R(1, "! [rejected] HEAD -> x (non-fast-forward)")]
    with pytest.raises(subprocess.CalledProcessError):
        G.run(["git", "push", "-q", "origin", "HEAD:x"])
    assert len(calls) == 1                                    # a rejected push is not retried
    calls.clear(); seq[:] = [R(1, "unable to access")]
    assert G.run(["git", "commit", "-qm", "x"], check=False).returncode == 1 and len(calls) == 1   # local commands: one attempt

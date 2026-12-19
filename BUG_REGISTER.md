# AGRITrade — Bug Register

Audit date: 18 Dec 2026 (ET). Severity per spec §8: Critical / High / Medium / Low. Status: Fixed = code changed and retested; Open = known, not fixed; Limitation = source or design constraint, labelled in the app.

| ID | Severity | Module | Title | Status | Test |
|---|---|---|---|---|---|
| BUG-001 | High | D Volatility & ranges | Grain/oilseed expected ranges inflated by contract-roll gaps | Fixed | TC-D-10, TC-E-01…03 |
| BUG-002 | Critical | A Market data | IBKR prices written to site data as official settlements | Fixed | TC-A-06, TC-I-01 |
| BUG-003 | Low | H UI | Desk tile flash never visible | Fixed | manual + TC-H-01 |
| BUG-004 | High | C Indicators | z-score divides by zero on a flat 20-day window | Fixed | TC-C-05 |
| BUG-005 | Medium | D Volatility & ranges | 5-year history before the splice point is a continuous (unadjusted) series | Fixed (approved 19 Dec) | TC-E-07 |
| BUG-006 | Medium | D Volatility & ranges | Metals ranges and world.json sparklines use continuous, unadjusted series | Open (labelled) | TC-D-11 |
| BUG-007 | Medium | A Market data | Secondary feeds stale / two refresh parts failing | Open | TC-A-04 |
| BUG-008 | Low | B Options & OI | CFTC report dates not always Tuesday | Limitation (source) | TC-B-05 |
| BUG-009 | Medium | F FX forwards | Forward day-on-day baseline lags one day | Limitation (labelled) | TC-F-03 |
| UX-01 | Low | H UI / 11 UX | Desk prices do not use tabular numerals | Open → UI audit | TC-H-09 |
| GAP-01 | — | E Contracts | FY Oct 1 – Sep 30 crop-year mapping (2021–2029) not implemented | Not in scope of app | — |
| GAP-02 | — | E Contracts | HRSW / MGEX spring wheat contract not carried | Not in scope of app | — |

---

### BUG-001 — Roll gaps inflated grain/oilseed volatility (High, Fixed)
- **Where:** `scripts/ranges.py` → `ranges.json` → Ranges panel and the STD cone fallback.
- **Steps:** compute 20-day realised vol from the Yahoo continuous series `ZC=F` across a roll date.
- **Expected:** roll days behave like ordinary sessions.
- **Actual (before):** on roll days the median |return| was 3.7 %, against 0.93 % on normal days. Jul 2023 showed +16.8 % in one session, which is the Jul→Sep switch and not a market move. Corn RV20 read 22.5 % and σ 21.75 %.
- **Root cause:** the continuous series splices contracts with no back-adjustment.
- **Fix:** `roll_days()` uses the CBOT rule (last trading day is the business day before the 15th of the contract month; the roll is the next session). `roll_adjust()` ratio-back-adjusts every earlier price by `open[roll] / close[roll−1]`. The output records `roll_adjusted` and `last_roll`, and the panel footnote says the series is back-adjusted.
- **Retest:** corn RV20 16.05 %, σ 17.39 %; 75 rolls adjusted; last roll 2026-12-15. Unit tests use a synthetic roll and the real corn roll artifacts; the integration test checks `roll_adjusted` on live data.
- **Formula change documented:** yes, in the `ranges.py` docstring and the panel footnote.

### BUG-002 — IBKR prices as official settlements (Critical, Fixed)
- **Actual (before):** the scheduled refresh copied IBKR snapshot prices into `settle_official`.
- **Fix:** `official_from_yahoo()` re-reads Yahoo's daily bar the next morning (7–17 ET), which is the CBOT settlement. It applies a 3 % sanity check against the curve and skips missing contracts. The scheduled tasks read only OI, volume and IV from IBKR and never write IBKR prices.
- **Retest:** all 32 contracts matched IBKR's settlement exactly on the day of the switch. The integration test asserts that no `settle_official` source names IBKR.

### BUG-003 — Desk flash not visible (Low, Fixed)
- **Root cause:** a locked `box-shadow … !important` rule overrode the flash class.
- **Fix:** a child `.dk-wash` element carries the flash. FX rates now show 5 dp with a background flash.

### BUG-004 — z-score ZeroDivision (High, Fixed)
- **Where:** `scripts/ud_grains.py::_fan_from`.
- **Steps:** a 20-day window of identical settles (limit days, holiday-thin markets).
- **Actual (before):** `ZeroDivisionError` stopped the whole grains refresh.
- **Fix:** `z = (a − ma20) / sd20 if sd20 > 0 else 0.0`.
- **Retest:** TC-C-05 passes.

### BUG-005 — Pre-splice history not roll-adjusted (Medium, Fixed)
- `history.json` (5-year Market pulse charts) and the 18-month grain price chart (`grain_long`) filled dates before the front contract's first bar with the continuous series, so 5-year charts showed roll steps.
- **Fix (approved 19 Dec):** the continuous bars are back-adjusted with the same CBOT roll rule and ratio method as the ranges (`ranges.roll_days` / `roll_adjust`) before the ratio join. The series records `roll_adjusted`, and the chart footnote says so.
- **Retest:** unit test `test_history_back_adjust_removes_roll_gap_and_keeps_latest` checks that the roll gap is removed and the latest closes are unchanged.

### BUG-006 — Metals / sparkline continuous series (Medium, Open, labelled)
- Metals rolls follow a different cycle (COMEX), so they are not adjusted yet. The panel keeps its roll warning.
- The STD cone uses the quoted contract. It falls back to the continuous series only when the contract is unavailable, and flags the fallback on screen.

### BUG-007 — Stale secondary feeds (Medium, Open)
- At the audit snapshot, `meta.last_run` listed failed parts `us_states` and `fx_model`.
- Stale feeds: sentiment (2026-10-21), FX options (2026-10-16), Canada macro (2026-11-18).
- The app hides or dates these sections, so nothing stale is shown as current. TC-A-04 reports them on every run.
- **Next step:** inspect the two failing jobs' logs.

### BUG-008 — CFTC as-of dates (Low, Limitation)
- The CFTC public API returns some report dates on Mondays or Wednesdays (2026-12-14, 2026-12-16) around holiday weeks.
- The test checks cadence (1–14 days) and warns on non-Tuesday dates.

### BUG-009 — Forward DoD baseline (Medium, Limitation)
- US Treasury par yields publish with a one-day lag, so the day-on-day forward-points change is measured against the 16 Dec curve. The ladder labels the baseline date.

### UX-01 — Tabular numerals (Low, Open)
- The visual test found all 31 desk price elements use proportional digits, so columns jitter when prices tick.
- This is handled in the UI/UX audit (`UI_UX_AUDIT_REPORT.md`).

# AGRITrade — QA Execution Report

Run date: 18 Dec 2026 (ET). Commit `6532cdb` on main.

## Results

| Suite | Where | Cases | Passed | Failed | Skipped / blocked | Time |
|---|---|---|---|---|---|---|
| Static: JS syntax, ruff, YAML, secret scan | CI | 4 checks | 4 | 0 | 0 | <1 min |
| Unit: calculations (pytest, 49 critical) | CI + local | 71 | 71 | 0 | 0 | 2.7 s |
| Unit: existing JS suites (`tests/*.test.js`) | CI | 11 suites | 11 | 0 | 0 | <1 min |
| Integration: live data integrity | CI + local | 88 | 76 | 0 | 12 | 0.2 s |
| E2E: browser (Playwright, Chromium) | CI + local | 50 | 50 | 0 | 0 | 9 min 43 s |
| Deploy gate: critical calculation tests | deploy-pages.yml | 49 | 49 | 0 | 0 | — |
| **Total new QA cases** | | **209** | **197** | **0** | **12** | |

- **CI run:** QA workflow run 50437351695 passed, with all five jobs green: static, unit, integration, e2e, summary.
- **Deploy gate:** the deploy-pages runs that followed the gate (`ad19c1a`, `df4a1c4`) passed it and published.
- **The 12 skips are not failures.** They are AI-debt companies with no SEC maturity schedule or refinancing scenario (private filers, Form D only). The tests skip them rather than invent inputs.
- **Pre-existing suites:** all 43 legacy test files pass: 11 JS suites in the QA unit job, and 32 Python suites in the separate `tests.yml` workflow.

## Warnings (reported on every run, not failures)

- Two refresh parts failed in the last data refresh: `us_states` and `fx_model` (BUG-007).
- Stale secondary feeds: sentiment (2026-10-21), FX options (2026-10-16), Canada macro (2026-11-18). The app dates or hides each one.
- CFTC report dates: 2026-12-14 is a Monday and 2026-12-16 a Wednesday (BUG-008, source).

## Defects found during execution

| ID | Severity | Found by | Result after fix |
|---|---|---|---|
| BUG-001 roll-gap volatility | High | TC-E-03 real-data detection | Corn RV20 22.5 % → 16.05 %; TC-D-10 passes |
| BUG-004 z-score ZeroDivision | High | TC-C-05 | Passes |
| UX-01 proportional digits on desk prices | Low | TC-H-09 | Moved to the UI audit |

Two of my own test assumptions were wrong and were corrected; the app was not at fault:
- The COT Tuesday rule became a warning, because CFTC itself publishes off-Tuesday dates.
- AI-debt duplicates were really distinct tranches, so the duplicate key now includes currency and notes.

## How to rerun

```
pip install -r scripts/requirements.txt pytest numpy playwright && python -m playwright install chromium
python -m pytest tests/unit tests/integration tests/e2e --junitxml=reports/all.xml
python tests/tools/qa_matrix.py > TEST_CASE_MATRIX.md     # rebuild the matrix from the JUnit files
python tests/tools/make_fixtures.py                        # refresh TEST_DATA from current data (then re-run)
```

In GitHub, open Actions → QA → Run workflow. Each run uploads JUnit XML and screenshots as artifacts.

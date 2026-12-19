# AGRITrade — QA Audit Report

Audit date: 18 Dec 2026 (ET). Scope: the whole application: data ingestion, calculations, site build, browser UI and CI.

Companion files:
- `TEST_CASE_MATRIX.md`: every test case and its result.
- `BUG_REGISTER.md`: defects.
- `QA_EXECUTION_REPORT.md`: run results.
- `TEST_DATA/`: frozen fixtures.

## 1. Architecture

```
External public sources ──► 40 GitHub Actions workflows ──► 55 Python scripts (scripts/)
 (Yahoo delayed, CFTC, USDA FAS/NASS/AMS, SEC EDGAR, US Treasury,         │
  BoC Valet, FRED, BLS, BEA, EIA, NY Fed, NSE/BSE EOD, FMP, Finnhub …)    ▼
                                         JSON on main (data.json, ranges.json, stdcone.json,
                                         cftc_more.json, ai-debt*.json …) and on data branches
                                         (world: every 15 min, history, breakouts, live, cues …)
                                                         │
                       deploy-pages.yml: critical calc tests ─► scripts/build_site.py ─► _site ─► GitHub Pages
                                                         │
                       Browser: index.html + ~100 plain-JS modules (no framework, no bundler)
                       shell.js (navigation, desk), desk-*.js, chain-ui.js, sdrange.js, fwd.js / fwddesk.js,
                       range-ui.js, oil-ui.js, ai-debt-v2.js …; data loaded with fetch(); Chart drawing in canvas/SVG
```

- **Stack:** Python 3.12 (requests, yfinance, numpy, pandas) for ingestion. Vanilla ES2020 JavaScript in the browser. GitHub Pages hosting. A passcode gate on the client. A Cloudflare Worker serves the optional live proxy.
- **Timing:** world.json refreshes every 15 min. Grains and FX refresh several times a day. Ranges and STD cone refresh daily. CFTC is weekly. Times are ET throughout (`zoneinfo America/Toronto` / `America/New_York`).
- **Secrets:** 13 repository secrets (API keys, passcode, SEC contact, webhooks). They are passed to scripts only as environment variables and never placed in URLs or code. The QA static job greps the repo for key patterns on every push.
- **Read-only broker link:** IBKR is used read-only, and only for OI, volume and IV. IBKR prices are never written to repo or site data (BUG-002).

## 2. Data sources checked

| Feed | File | Check |
|---|---|---|
| Delayed futures / index / FX quotes (Yahoo) | world.json | chg/pct identity, staleness never shown as LIVE, cross-panel price agreement |
| CBOT settlements (Yahoo daily bar, next morning) | data.json settle_official | 3 % curve check, never IBKR |
| Options chains, OI, IV | data.json near/far | totals, PCR, walls, ΔOI, IV band |
| CFTC disaggregated / TFF | data.json cftc, cftc_more.json | net = long − short, weekly cadence |
| UST par yields + BoC yields | data.json fx.fwd_inputs | rates in range; CIP forwards recomputed |
| SEC EDGAR filings | ai-debt*.json | FCF, debt service, maturity ladder, refinancing maths, accession present |
| Ranges / STD cone builds | ranges.json, stdcone.json | band formula, roll adjustment, EMA recursion |

## 3. Method

1. **Independent re-implementation.** Each financial formula is recomputed in the test from its definition, never by calling the app's own function, then compared within tight tolerances (§5 of the spec). The formulas covered: MA, EMA, z-score, sample σ, √T scaling, log-normal bands, CIP forwards, carry and roll, bu/t, C$/t, PCR, walls and FCF.
2. **Frozen fixtures.** `TEST_DATA/` holds real snapshots: corn contract settles, the continuous series with real roll artifacts, option chains, forward inputs, and the full site data for e2e. Results are deterministic and the tests run offline.
3. **Mocked integration.** Yahoo, yfinance and clock behaviour are replaced with mocks. These check the failure paths: timeouts, mismatched contracts, an evening run, and missing contracts.
4. **Browser e2e (Playwright).** The site is served from the frozen data with every external host blocked and a fixed clock. The suite opens every panel and sub-tab, injects 11 kinds of API failure into each data file, checks displayed numbers against independent maths, and tests at 390, 768 and 1440 px.
5. **Live data integrity.** The same checks run against the current repo data and the `world` branch. Freshness, consistency and duplicates are checked daily in CI.

## 4. Existing tests

- 43 pre-existing test files (`tests/test_*.py`, `tests/*.test.js`) covered parsers, workers and UI helpers. All still pass.
- New suites: 71 unit tests, 89 data-integrity tests and 50 browser tests (counts by test function; the parametrised case totals are in `QA_EXECUTION_REPORT.md`).

## 5. Findings summary

- **Calculations:**
  - Every core formula matches its independent reference.
  - Two defects were found and fixed: roll-gap volatility inflation (BUG-001) and a z-score divide-by-zero (BUG-004).
  - Unit conversions agree with the physical definitions to 1e-5. Corn is 39.3679 bu/t; wheat and soybeans are 36.7437.
- **Data:**
  - No fabricated values.
  - Unknown amounts stay null and are never 0.
  - Stale quotes are never labelled live.
  - Secondary feeds are stale and two refresh parts fail (BUG-007). Both are dated or hidden on screen.
- **Resilience:** every panel survived 400/401/403/404/429/500, timeout, malformed, partial, empty and renamed-key responses with no script errors and no NaN or undefined on screen.
- **UI:** layouts hold at all three widths. The desk prices use proportional digits (UX-01); this is passed to the UI audit.
- **Not implemented (gaps, not defects):** the crop-year FY Oct–Sep mapping and the HRSW contract from the spec.

## 6. Controls added

- **Deploy gate:** `deploy-pages.yml` runs the critical calculation tests before every build. A failing formula blocks publication.
- **QA workflow:** `.github/workflows/qa.yml` runs on push, on pull requests, daily at 11:17 UTC and on demand. Jobs: static checks (syntax, ruff, YAML, secret scan), unit, integration and e2e. It uploads JUnit and screenshots and writes a summary table.
- **Retest:** `python -m pytest` reproduces any run locally. `tests/tools/make_fixtures.py` refreshes the fixtures; `tests/tools/qa_matrix.py` rebuilds the matrix from the JUnit files.

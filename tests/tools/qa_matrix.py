#!/usr/bin/env python3
"""Build TEST_CASE_MATRIX.md from the JUnit reports of a QA run (reports/*.xml) and the test metadata below.
  python -m pytest tests/unit tests/integration tests/e2e --junitxml=reports/all.xml ; python tests/tools/qa_matrix.py
Each pytest function is one test case (parametrised cases are counted and reported together)."""
import glob, os, re, sys, xml.etree.ElementTree as ET
from collections import OrderedDict

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
# function -> (ID, module, objective, preconditions / data, expected, severity, priority, defect)
META = OrderedDict([
    ("test_json_files_parse_with_no_nan_or_infinity", ("TC-A-01", "A Market data", "Every data file parses as strict JSON", "repo JSON files", "No NaN / Infinity tokens, valid JSON", "High", "P1", "")),
    ("test_meta_timestamps_are_zoned_and_not_in_future", ("TC-A-02", "A Market data", "Timestamps carry a timezone and are not in the future", "data.json meta.asof", "All zoned, ≤ now", "High", "P1", "")),
    ("test_core_feeds_are_fresh", ("TC-A-03", "A Market data", "Core feeds (FX spot/closes, settles, quotes, options, yields, CFTC) within freshness limits", "data.json meta.asof", "Age ≤ limit per feed", "Critical", "P1", "")),
    ("test_report_secondary_feed_age", ("TC-A-04", "A Market data", "Report stale secondary feeds and failed refresh parts", "data.json meta", "Warnings listed (informational)", "Medium", "P3", "BUG-007")),
    ("test_history_is_continuous_and_emas_follow_the_recursion", ("TC-A-05", "A Market data", "Grain history has no duplicate / missing sessions; stored EMAs follow the recursion", "data.json grains.*.history", "Unique ascending dates, gaps ≤ 5 days, EMA identity holds", "High", "P1", "")),
    ("test_quotes_and_settles_agree", ("TC-A-06", "A Market data", "Quotes agree with settles; no IBKR prices in site data", "data.json quotes / settle_official", "|px/settle−1| < 6 %; src not IBKR", "Critical", "P1", "BUG-002")),
    ("test_world_quotes_internally_consistent_and_never_stale_as_live", ("TC-A-07", "A Market data", "Delayed quotes: chg/pct consistent; nothing marked open with an old quote", "world.json", "chg = last − prev; pct = chg/prev; open ⇒ age ≤ 45 min", "Critical", "P1", "")),
    ("test_cross_panel_corn_price_consistency", ("TC-A-08", "A Market data", "Same contract priced consistently across Desk tile and grains panel", "world.json + data.json", "Within 3 %", "High", "P2", "")),
    ("test_fx_closes_and_forward_inputs", ("TC-A-09", "A Market data", "USD/CAD closes continuous; forward yield inputs in range", "data.json fx", "Unique ascending; 1 < rate < 2; −1 % < yield < 15 %", "High", "P1", "")),
    ("test_chain_totals_pcr_and_walls", ("TC-B-01", "B Options & OI", "Totals, PCR, call/put walls recomputed independently (fixture)", "TEST_DATA/option_chains.json", "Σ OI, PCR = puts/calls, walls = max OI at/above & at/below underlying", "Critical", "P1", "")),
    ("test_option_chain_totals_pcr_walls", ("TC-B-02", "B Options & OI", "Same checks on the live chains", "data.json near/far chains", "As TC-B-01", "Critical", "P1", "")),
    ("test_delta_oi_against_previous_session", ("TC-B-03", "B Options & OI", "ΔOI computable per strike from an earlier session", "rows_prev", "Integer deltas, earlier OI date", "High", "P2", "")),
    ("test_iv_values_in_sane_band", ("TC-B-04", "B Options & OI", "Per-strike IV within 1–150 % or missing", "fixture chains", "No fabricated / absurd IV", "Medium", "P2", "")),
    ("test_cftc_series_weekly_and_net_equals_long_minus_short", ("TC-B-05", "B Options & OI", "CFTC grain series: weekly cadence, net = long − short", "data.json cftc", "Identity holds; gaps 1–14 d", "High", "P2", "BUG-008")),
    ("test_cftc_more_series", ("TC-B-06", "B Options & OI", "CFTC metals/WTI/Treasuries series integrity", "cftc_more.json", "Unique dates, net = long − short", "High", "P2", "")),
    ("test_fan_moving_averages_zscore_and_sigma", ("TC-C-01", "C Indicators", "MA20/50/100, z-score, σ of daily changes vs independent reference", "TEST_DATA/corn_contract_settles.json", "Match to stored precision", "Critical", "P1", "")),
    ("test_fan_emas_match_definition", ("TC-C-02", "C Indicators", "EMA20/50/100 + 25-session MA/EMA history vs definition", "fixture settles", "|Δ| ≤ 5e-5", "Critical", "P1", "")),
    ("test_fan_ranges_use_sqrt_time_and_stated_z", ("TC-C-03", "C Indicators", "σ fan bands: anchor ± z·σ·√h, z 1.96 / 2.576, symmetric", "fixture settles", "Exact to 2 dp", "Critical", "P1", "")),
    ("test_fan_insufficient_history_is_not_invented", ("TC-C-04", "C Indicators", "Too little history ⇒ MA100 / EMA100 absent, not estimated", "60 settles", "None", "High", "P2", "")),
    ("test_fan_zero_standard_deviation_does_not_crash", ("TC-C-05", "C Indicators", "Flat 20-day window (STD20 = 0) does not divide by zero", "synthetic flat series", "z = 0.00, no exception", "High", "P1", "BUG-004")),
    ("test_ma_core_series_matches_definition", ("TC-C-06", "C Indicators", "Chart MA standard (ma-core.js) EMA & SMA 20/50/100 vs definition", "fixture settles", "|Δ| ≤ 1e-9", "Critical", "P1", "")),
    ("test_ma_core_short_series_returns_nulls", ("TC-C-07", "C Indicators", "Insufficient observations return nulls", "3 closes, n = 20", "[null,null,null]", "Medium", "P3", "")),
    ("test_stdcone_ema_series_matches_definition", ("TC-C-08", "C Indicators", "STD-cone EMA 9/20/50/100/200 vs definition", "fixture settles", "|Δ| ≤ 1e-12", "Critical", "P1", "")),
    ("test_stored_stdcone_emas_obey_the_recursion", ("TC-C-09", "C Indicators", "Stored STD-cone EMAs follow E_t = E_t−1 + k(c_t − E_t−1)", "TEST_DATA/stdcone_corn.json", "Identity holds", "High", "P1", "")),
    ("test_fan_is_consistent_with_its_own_closes", ("TC-C-10", "C Indicators", "Live fan MA20/MA50/z/σ/r5 recomputed from tail50", "data.json fan + tail50", "Match", "Critical", "P1", "")),
    ("test_std_cone_sigma_matches_independent_reference", ("TC-D-01", "D Volatility & ranges", "STD cone 1-day σ (20 returns, N−1) and √252 annualisation", "fixture closes", "|Δ| ≤ 1e-12", "Critical", "P1", "")),
    ("test_std_cone_targets_scale_with_sqrt_t", ("TC-D-02", "D Volatility & ranges", "1σ/2σ targets scale with √T and are symmetric", "T = 1 / 5 / 21", "Symmetric, 2σ = 2 × 1σ", "Critical", "P1", "")),
    ("test_std_cone_needs_21_closes", ("TC-D-03", "D Volatility & ranges", "Fewer than 21 closes ⇒ no σ", "20 closes", "null", "High", "P2", "")),
    ("test_std_cone_constant_prices_give_zero_sigma_not_nan", ("TC-D-04", "D Volatility & ranges", "Zero variance gives σ = 0, not NaN", "flat prices", "0", "High", "P2", "")),
    ("test_trading_day_count_on_exchange_calendar", ("TC-D-05", "D Volatility & ranges", "Exact trading-day counts to expiry on CBOT / NYSE / NSE calendars", "holiday table", "41 / 4 / 6 / 18", "Critical", "P1", "")),
    ("test_default_options_expiry_rules", ("TC-D-06", "D Volatility & ranges", "Default expiry: 3rd Friday, NSE last Tuesday, BSE last Thursday", "base dates", "Exact dates", "High", "P2", "")),
    ("test_ranges_engine_realised_vol_and_bands", ("TC-D-07", "D Volatility & ranges", "Ranges engine RV10/20/60, σ, 68/95/99.92 % log-normal bands", "synthetic GBM series", "Match reference", "Critical", "P1", "")),
    ("test_ranges_z_values_match_stated_confidence", ("TC-D-08", "D Volatility & ranges", "z values correspond to 68.27 / 95 / 99.92 %", "normal CDF", "Within 2e-4", "High", "P2", "")),
    ("test_ranges_bands_follow_the_lognormal_formula", ("TC-D-09", "D Volatility & ranges", "Live ranges.json bands = last·exp(±zσ_h)", "ranges.json", "rel ≤ 5e-4", "Critical", "P1", "")),
    ("test_grain_ranges_are_roll_adjusted", ("TC-D-10", "D Volatility & ranges", "Grain/oilseed ranges built from roll-adjusted series", "ranges.json", "roll_adjusted present", "Critical", "P1", "BUG-001")),
    ("test_stdcone_series", ("TC-D-11", "D Volatility & ranges", "STD-cone data: dated, ≥ 21 closes, contract named, EMA identity", "stdcone.json", "All hold", "High", "P1", "")),
    ("test_roll_days_follow_cbot_last_trading_day", ("TC-E-01", "E Contracts & units", "Roll day = first session after CBOT LTD (business day before the 15th)", "Dec 2026 calendar", "Dec 15 2026; indices never roll", "Critical", "P1", "BUG-001")),
    ("test_roll_adjust_removes_artificial_gap_and_keeps_latest_prices", ("TC-E-02", "E Contracts & units", "Back-adjustment removes the roll gap only", "synthetic roll", "Roll-day return = new contract's own move; others unchanged", "Critical", "P1", "BUG-001")),
    ("test_roll_days_flag_the_real_corn_roll_artifacts", ("TC-E-03", "E Contracts & units", "Rule flags the real ZC=F roll artifacts (Jul-23 +16.8 %)", "TEST_DATA/corn_continuous_closes.json", "Flagged; roll-day |r| > 2.5× median", "Critical", "P1", "BUG-001")),
    ("test_history_back_adjust_removes_roll_gap_and_keeps_latest", ("TC-E-07", "E Contracts & units", "5-year history: continuous series back-adjusted at each roll before the splice", "synthetic roll Dec 15 2026", "Roll gap removed; latest closes unchanged; non-futures untouched", "High", "P1", "BUG-005")),
    ("test_bushels_per_tonne", ("TC-E-04", "E Contracts & units", "Bushels per tonne vs physical definition and spec figures", "lb/bu × 0.45359237", "rel ≤ 1e-5 (exact), ≤ 5e-5 (spec)", "Critical", "P1", "")),
    ("test_cad_per_tonne_formula", ("TC-E-05", "E Contracts & units", "C$/t = $/bu × bu/t × USD/CAD", "known inputs", "239.51", "High", "P2", "")),
    ("test_cbot_month_codes_and_option_months", ("TC-E-06", "E Contracts & units", "Contract month cycles for continuous symbols", "ROLL_CYCLE", "HKNUZ / FHKNQUX", "High", "P2", "")),
    ("test_cip_outright_points_independent", ("TC-F-01", "F FX forwards", "CIP outright / points for all tenors vs independent implementation", "TEST_DATA/fwd_inputs.json", "|ΔF| ≤ 1e-9, ACT day count", "Critical", "P1", "")),
    ("test_spot_date_is_next_ny_toronto_business_day", ("TC-F-02", "F FX forwards", "Spot date T+1 business day", "trade date", "Weekday, 1–4 days", "High", "P2", "")),
    ("test_forward_desk_carry_roll_dod_and_inverse", ("TC-F-03", "F FX forwards", "Desk carry, roll/mo, DoD and CAD/USD inverse vs definitions", "fixture inputs + previous close", "All identities hold", "Critical", "P1", "")),
    ("test_inverse_points_sign_flips", ("TC-F-04", "F FX forwards", "Inverse quote flips point signs", "fixture", "Opposite signs", "High", "P2", "")),
    ("test_close_basis_is_futures_minus_cash_at_4pm", ("TC-F-05", "F Indicative open", "Close basis = futures − cash at the 4:00 pm bar; indicative = futures − basis", "synthetic bars", "Exact", "Critical", "P1", "")),
    ("test_close_basis_refuses_incomplete_inputs", ("TC-F-06", "F Indicative open", "Open session / missing bar / wrong bar ⇒ previous record kept", "synthetic bars", "Unchanged, nothing estimated", "Critical", "P1", "")),
    ("test_close_basis_never_replaced_by_older_date", ("TC-F-07", "F Indicative open", "Basis never replaced by an older session", "prev newer", "Kept", "High", "P2", "")),
    ("test_us_session_in_eastern_time", ("TC-F-08", "F Market hours", "US session state in ET incl. DST changes and holidays", "pinned instants", "pre / regular / post / closed", "Critical", "P1", "")),
    ("test_tsx_session_and_holidays", ("TC-F-10", "F Market hours", "TSX session 9:30–4:00 ET with TMX holidays and the Dec 24 early close", "pinned instants", "Open / closed as TMX publishes", "High", "P2", "")),
    ("test_early_close_day_after_thanksgiving", ("TC-F-09", "F Market hours", "1:00 pm early close", "Nov 27 2026", "Open 12:59, closed 13:01", "High", "P2", "")),
    ("test_official_settles_from_yahoo_with_mocked_feed", ("TC-I-01", "Integration (mocked)", "Settlement ingestion: 3 % rule, missing contracts skipped", "mocked Yahoo", "Only valid contract written", "Critical", "P1", "BUG-002")),
    ("test_official_settles_not_rewritten_outside_morning_window", ("TC-I-02", "Integration (mocked)", "No settlement written while Yahoo's bar is still the last trade", "mocked clock 6 pm", "Nothing written", "High", "P1", "")),
    ("test_stdcone_uses_quoted_contract_and_handles_failures", ("TC-I-03", "Integration (mocked)", "Contract lookup, timeout fallback (flagged), total failure raises", "mocked yfinance", "As stated", "High", "P1", "")),
    ("test_world_contract_closes_skips_mismatched_contract", ("TC-I-04", "Integration (mocked)", "Contract closes rejected when > 3 % from the live price", "mocked yfinance", "Skipped / accepted", "High", "P2", "")),
    ("test_ai_debt_rows_are_complete_and_traceable", ("TC-G-01", "G AI debt", "Rows complete, sourced, USD conversion consistent, no double counting, unknown amounts never 0", "ai-debt.json", "All hold", "High", "P2", "")),
    ("test_ai_debt_free_cash_flow_and_traceability", ("TC-G-02", "G AI debt", "FCF = OCF − capex; 12M debt service = TTM interest + 12M principal; FCF after debt service; verdict agrees; EBITDA ≥ EBIT; SEC accession present", "ai-debt-enhancement.json", "All identities hold", "High", "P1", "")),
    ("test_ai_debt_maturity_ladder_sums", ("TC-G-03", "G AI debt", "Maturity ladder buckets sum to schedule total; 24M and % of debt recomputed", "ai-debt-enhancement.json", "Within $2.5M / 0.01 pp", "High", "P2", "")),
    ("test_ai_debt_refinancing_scenarios", ("TC-G-04", "G AI debt", "Refinancing shock: incremental interest = maturing principal × Δbps", "ai-debt-enhancement.json", "Within $1.1M", "High", "P2", "")),
    ("test_every_panel_and_subtab_renders_without_errors", ("TC-H-01", "H UI", "Every panel / sub-tab renders: no script errors, no NaN / undefined", "frozen data, blocked network", "0 errors", "Critical", "P1", "")),
    ("test_data_failures_degrade_gracefully", ("TC-H-02", "4 API failures", "world / stdcone / ranges answer 400, 401, 403, 404, 429, 500, timeout, malformed, partial, empty, renamed keys", "route overrides", "No errors, no NaN, nothing LIVE", "Critical", "P1", "")),
    ("test_data_json_failure_does_not_crash_the_shell", ("TC-H-03", "4 API failures", "data.json 500 / malformed", "route override", "Shell and navigation still work", "Critical", "P1", "")),
    ("test_stale_quotes_are_labelled_not_live", ("TC-H-04", "A Market data", "Quotes 3 days old marked 'open' are not shown LIVE", "modified world.json", "LAST / DELAYED badges only", "Critical", "P1", "")),
    ("test_std_cone_card_numbers", ("TC-H-05", "D Volatility & ranges", "STD cone card shows the independently computed 1σ range and 21-day targets", "frozen data", "Exact text match", "Critical", "P1", "")),
    ("test_forward_desk_ladder_inverse_and_broken_date", ("TC-H-06", "F FX forwards", "Ladder 27 rows, sort, CAD/USD = 1/spot, broken-date output", "frozen data", "As stated", "High", "P2", "")),
    ("test_index_tiles_label_indicative_open_after_hours", ("TC-H-07", "F Indicative open", "After hours the index tiles say INDICATIVE OPEN / FUTURES-IMPLIED LEVEL with previous close and reference", "clock 8:26 pm ET", "Labels present", "Critical", "P1", "")),
    ("test_no_horizontal_overflow", ("TC-H-08", "H UI", "Desk, FX forwards, corn overview at 390 / 768 / 1440 px", "viewports", "No sideways scroll", "Medium", "P2", "")),
    ("test_visual_consistency_metrics", ("TC-H-09", "H UI / 11 UX", "Equivalent tile labels / prices share one font size; prices never overflow or wrap", "Desk tiles", "≤ 2 sizes, 0 overflow, 0 wrap", "Medium", "P2", "UX-01")),
])


def main():
    res = {}
    for f in glob.glob(os.path.join(ROOT, "reports", "**", "*.xml"), recursive=True):
        for tc in ET.parse(f).getroot().iter("testcase"):
            fn = re.sub(r"\[.*", "", tc.get("name"))
            st = "Passed"
            if tc.find("failure") is not None or tc.find("error") is not None:
                st = "Failed"
            elif tc.find("skipped") is not None:
                st = "Skipped"
            r = res.setdefault(fn, {"Passed": 0, "Failed": 0, "Skipped": 0})
            r[st] += 1
    rows = ["| ID | Module | Objective | Preconditions / data | Expected | Actual | Status | Severity | Priority | Defect | Type | Test |",
            "|---|---|---|---|---|---|---|---|---|---|---|---|"]
    tot = {"Passed": 0, "Failed": 0, "Skipped": 0, "Not executed": 0}
    for fn, (i, mod, obj, pre, exp, sev, pri, bug) in META.items():
        r = res.get(fn)
        if not r:
            status, act = "Not executed", "—"; tot["Not executed"] += 1
        else:
            n = sum(r.values())
            status = "Failed" if r["Failed"] else ("Blocked" if r["Skipped"] == n else "Passed")
            act = f"{r['Passed']}/{n} cases passed" + (f", {r['Failed']} failed" if r["Failed"] else "") + (f", {r['Skipped']} skipped" if r["Skipped"] else "")
            for k in ("Passed", "Failed", "Skipped"):
                tot[k] += r[k]
        rows.append(f"| {i} | {mod} | {obj} | {pre} | {exp} | {act} | {status} | {sev} | {pri} | {bug} | Automated | `{fn}` |")
    print("\n".join(rows))
    print(f"\nCases (parametrised): passed {tot['Passed']}, failed {tot['Failed']}, skipped {tot['Skipped']}; functions not executed {tot['Not executed']}", file=sys.stderr)


if __name__ == "__main__":
    main()

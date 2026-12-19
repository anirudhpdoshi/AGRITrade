# AGRITrade — UI/UX Audit Report (Bloomberg-style feed presentation)

Audit date: 18 Dec 2026 (ET). Scope: **presentation only.**
- No API, feed, calculation, indicator or contract mapping was touched.
- The only logic-adjacent change is the colour intensity of the FX cross heat cells.

## Method

`tests/tools/ui_audit.py` opens every page and sub-tab (48 views) on frozen data with the network blocked and measures each one:
- figures not using tabular numerals;
- numeric table cells that are not right-aligned;
- the number of distinct numeric font sizes;
- market-status badge variants;
- small text under 4.5:1 contrast;
- figures that wrap onto two lines.

It also takes screenshots at 1440, 768 and 390 px. The "before" run used commit `6532cdb` in a separate worktree. The "after" run used this change.
- Screenshots: `docs/ui-audit/before/` and `docs/ui-audit/after/`.
- Side-by-side comparisons: `docs/ui-audit/compare_*.png`.

## Before → after

| Measure (48 views) | Before | After | Note |
|---|---|---|---|
| Figures with proportional (jittering) digits | 1,369 of 7,353 (18.6 %) | 6 (0.1 %) | the 6 are TOP 6 chart axis labels in SVG |
| Market-status badge shapes | 5 shapes, 3 type sizes, 4 greys, CLOSED once in red | 1 shape, 1 size, 3 state colours | green live · amber delayed/indicative · grey closed/settle |
| Small text below 4.5:1 contrast | 77 | 26 | red-on-red index cells fixed; the 26 left are muted captions |
| Events table columns visible at 1440 px with the feed open | Previous and Status scrolled off | Actual, Forecast and Previous visible and right-aligned | Status scrolls into view |
| Options wall caption | "( / +13.12% / )" broken over three lines | "(+13.12%) from spot" | |
| Figures wrapping to two lines | 30 | 24 | the rest are the 1M/3M/6M buttons (padding, not a wrap); no new wraps |
| Distinct numeric font sizes | 40 | 40 | not changed; see proposal B1 |
| Text under 11 px | 3,472 elements | 3,472 | not changed; see proposal B2 |

## Changes made (small, safe)

1. **Tabular figures everywhere.** `terminal.css` already asked for tabular digits on `body`. But every rule using the `font:` shorthand silently reset them, so prices, OI and P&L columns shifted on each tick. A global override now holds, including against the desk's ID-scoped `!important` price rules.
2. **One market-status badge.** LIVE / DELAYED / CLOSED / SETTLE / INDICATIVE now share one shape: 4 px corners, IBM Plex Mono 9.5 px bold, 0.06 em tracking.
   - Colour carries only the state.
   - A CLOSED badge on the volatility cone was red; it is now grey like the other closed states.
   - DELAYED on the yield-spread monitor was green, which reads as live; it is now amber, like every other delayed badge.
   - Estimated (EST) tags get a dashed border so they differ from a delayed quote.
3. **Numbers line up.**
   - The events table's Actual, Forecast and Previous columns are right-aligned. Each column was left-aligned in both header and cells.
   - The options ladder's moneyness column is right-aligned.
4. **Events table fits its card.** When the card is narrower than 1,040 px:
   - the country shows as a flag only;
   - cells are tighter;
   - the Status text wraps instead of pushing Previous and Status off-screen.
5. **Options wall caption.** The "(+13.12%)" part no longer breaks over three lines. A generic span rule had turned the coloured percentage into a block.
6. **Readable heat cells.**
   - FX cross-rate cells are capped at 55 % colour intensity, so white figures keep ≥ 4.5:1 contrast. Before, the strongest cells reached 2.6:1.
   - Index heat-table figures on strong moves were red text on a red cell (1.1:1). They are now white.
   - Seasonality greens are darkened from 3.5:1 to 5.1:1.
7. **Key-events rail.** The time column is slightly wider, so "11:00 AM" stays on one line with tabular digits.

### Files modified
- `terminal.css`: the appended block "UI audit, 18 Dec 2026". Every rule is commented with the reason.
- `events-ui.js`: the country name is wrapped in `<span class="evcn">` so it can collapse to a flag.
- `chain-ui.js`: the wall caption percentage is wrapped in a no-wrap span.
- `fx-cross-ui.js`: heat alpha changed from 0.18–0.90 to 0.14–0.55. This affects display only; the up/down state and its thresholds are unchanged.
- `index.html`: cache-version bumps.
- New: `tests/tools/ui_audit.py`, `docs/ui-audit/`.

### Confirmation
- No change to `scripts/`, data files, workflows, `fwd.js`, `sdrange.js`, `ma-core.js` or any formula.
- Unit, integration and browser suites pass after the change (see `QA_EXECUTION_REPORT.md`; rerun 18 Dec).

## Approved changes (19 Dec 2026)

You picked four: one-line feed rows, the session strip, monospace prices, and roll-adjusting the 5-year history. The fixed type scale (B1) and the 11 px minimum (B2) were not chosen and are unchanged.

- **B3 · One-line feed rows.** Each row is now one line: time (ET, said once in the Feed header) | source tag | headline | sector chip.
  - Source tags: ALERT amber · DATA blue · OPT violet · MACRO cyan · EARN green · PRICE orange. The full source name is in the tag's tooltip.
  - Headlines are cut to one line. They open in full, with any "why" line, on hover or keyboard focus.
  - Touch screens keep two lines and the "why" line, since they cannot hover.
  - The same rail height now shows 10 rows instead of 6.
  - Files: `feed-rail.js` (source tag, row time without the repeated "ET") and `terminal.css` (block B3).
- **B4 · Session strip in the header.** CBOT · NYSE · TSX · FX · NSE, each with a dot (green = open, grey = closed) and the time left in the session or until the next open.
  - The tooltip on each market gives the exact ET time and any holiday.
  - Sessions come only from `market-hours.js`. TSX hours (9:30–4:00 ET) were added there, with closures and the 24 Dec 1:00 PM early close taken from TMX's 2026 holiday calendar and 2027 settlement schedule. Unit test: `test_tsx_session_and_holidays`.
  - The header is 25 px taller. Per-tile CLOSED badges are kept.
  - Files: `session-strip.js` (new), `market-hours.js` (TSX only; other markets unchanged), `scripts/build_site.py` (file list).
- **B5 · Monospace prices and OI.** IBM Plex Mono for these figures; sizes and weights are unchanged:
  - desk tile prices and changes;
  - the grain strip;
  - the options ladder, futures-by-month, grain prices, OI, roll, ranges and STD-cone tables;
  - the FX cross, yield and index grids.

  No container overflows at 390 or 1440 px on the desk, corn, positioning, FX forwards, yield spreads, events or indices pages.
- **BUG-005 · 5-year history roll-adjusted.** See `BUG_REGISTER.md`.

Comparisons: `compare_desk_full.png`, `compare_feed_rows.png`, `compare_header_session_strip.png`, `compare_grain_strip_mono.png`.

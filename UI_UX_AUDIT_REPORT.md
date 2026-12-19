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

## Proposals that need your approval (larger visual changes)

- **B1 · Fixed type scale.** Numbers currently render in 40 sizes; about 15 of those are fractional sizes from scaled SVG charts. Collapse them to 7 steps: 10 · 11 · 12.5 · 14 · 17 · 22 · 26 px.
  - Touches every panel's look; no data change.
- **B2 · 11 px minimum for text.** 3,472 elements are under 11 px. These are mostly badge captions, axis ticks and the "Opens Sun 8:00 PM ET" lines.
  - Raising them improves eye comfort but makes tiles a little taller.
- **B3 · One-line Bloomberg feed rows.** Today each row is a source line plus a headline. The proposal is a fixed time column on the left, a source chip, the headline on the same line, and the sector chip on the right.
  - Rows get denser: about 2× more items visible in the rail.
- **B4 · Session strip in the header.** One row: CBOT · NYSE · TSX · FX · NSE, each with an open/closed dot and a countdown to the next open or close (ET).
  - It would replace scattered per-tile CLOSED badges as the main market-status signal.
- **B5 · Monospace prices.** Prices and OI in IBM Plex Mono instead of tabular Plex Sans.
  - A stronger terminal look, but wider columns.

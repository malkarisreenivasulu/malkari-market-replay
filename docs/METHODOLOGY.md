# Replay and analytics methodology

## One clock

`ReplayEngine.frame(cursor, intervalMs)` includes events at or before a bounded cursor. A binary search locates the prefix; aggregation recomputes that prefix deterministically. There is no interpolation of missing trades, synthetic queue reconstruction or live wall-clock dependency. Equal timestamps are indivisible groups.

The UI advances its virtual clock with animation frames, throttling full analytics/drawing to roughly 10 updates/second. Playback speeds are 1×/5×/20×/60× virtual elapsed time. A background tab may throttle playback; elapsed frame increments are capped at 250 ms to avoid sudden jumps. This is an educational recorder, not a wall-clock-faithful exchange simulator.

## Trade analytics

- OHLCV: actual recorded trades grouped by UTC-anchored fixed bar interval (1s, 5s or 10s in the UI). Only observed trades enter the active partial bar. Empty intervals have no manufactured bars.
- VWAP: cumulative `sum(price × size) / sum(size)` from the start of the recording, not necessarily exchange-session VWAP if the recording starts late.
- Delta: buy-aggressor quantity minus sell-aggressor quantity. Unknown quantity contributes to total volume but not delta. Classification coverage is `known aggressor volume / total volume`.
- Volume profile: all observed trade volume in nearest-tick price bins; buy, sell and unknown volumes remain distinct. Visible profile is cumulative through the cursor, not limited to the chart viewport.
- Footprint: price-bin buy/sell/unknown totals in the latest observed bar, computed from the complete event prefix rather than the abbreviated tape. Time & sales displays only the latest 12 trades (SDK retains 80).

## Depth and observations

A `book` is a complete recorded snapshot. A gap invalidates depth; a new full snapshot restores it. A book older than 2 seconds is unusable. The engine reports null spread/imbalance rather than presenting stale data as current.

Top-five imbalance = `(sum bid quantities − sum ask quantities) / (sum bid quantities + sum ask quantities)` across up to five supplied levels per side. Smaller supplied books use their available levels.

Threshold observations compare successive valid snapshots no more than 2s apart:

- Spread expansion: current spread >=2.5× previous spread and >=3 tick sizes.
- Bid-depth contraction: current top-five bid quantity <40% of previous top-five bid quantity.
- Gap: explicitly recorded capture discontinuity.

These are descriptive thresholds, not validated predictive signals. Price levels may change between snapshots, so a quantity comparison is of displayed top-five depth, not cancellation accounting at identical prices. They cannot prove spoofing, absorption, institutional activity, intent, or why a price moved. Each observation includes source event IDs and a recorded timestamp. The most recent 100 observations are retained; the inspector initially displays three.

## Studies

EMA20 uses `alpha=2/21`, seeded with the first observed close. RSI14 uses Wilder average gains/losses, first available after 14 close changes; a flat window is 50, no losses is 100. ADX14 uses Wilder directional movement; the first ADX averages 14 DX observations and appears at bar index 27. Supertrend uses Wilder ATR10, multiplier 3, midpoint bands, previous-close band carry, initially bullish at its first valid band. Warmup values are null, never backfilled. Studies use observed bars; the active bar may change with new trades. Their seed/empty-bar conventions may differ from other platforms.

## No-hindsight training

Training selects the first journal entry and freezes the cursor at `entryTs − 1 ms`, recordings without any pre-entry time cannot start training. Replay/seek controls are disabled until a choice and >=15-character reason are committed. A neutral session label replaces the outcome-revealing demo title. All panels, journal fields, visible bookmarks, exports and evidence packets use that cutoff.

Commit records the choice, reason, cutoff and wall-clock commit timestamp in memory, then reveals the latest recorded exit (or entry if no exit) across the journal. No trades are submitted. This is a UI/analytics discipline, **not an exam security boundary**: the entire imported recording is already on the device, and its owner can inspect developer tools or source files. No claim is made that a user has not previously seen the outcome.

## AI

The default observations are deterministic and not represented as model output. The optional Python service sends a whitelisted cursor-bounded evidence packet to a local Ollama model only after a click. Model output must have the structured summary/findings schema; every finding cites known observation IDs. The browser rejects responses from an earlier cursor/session request.

Reference validation proves an ID exists, not that the model correctly interpreted it. Hallucinations, misleading summaries and prompt injection remain possible. The model has no execution tools. Raw journal plans and bookmark notes are excluded from its input. See [AI setup](AI.md).

# Recording format v1

One instrument per recording, INR, prices/quantities as finite positive numbers. UTC epoch milliseconds for all timestamps; the demo displays Asia/Kolkata time. This format describes recorded observations, not an exchange-native feed or order placement interface.

```json
{
  "version": 1,
  "id": "my-session",
  "name": "A reviewed recording",
  "symbol": "DEMO",
  "venue": "Your data source",
  "currency": "INR",
  "tickSize": 0.05,
  "synthetic": false,
  "source": "State how this data was captured and its limitations",
  "events": [
    {"id":"B1","ts":1796010300000,"type":"book","bids":[[100,500]],"asks":[[100.05,600]]},
    {"id":"T1","ts":1796010300100,"type":"trade","price":100.05,"size":20,"side":"buy"},
    {"id":"G1","ts":1796010302000,"type":"gap","reason":"Known capture discontinuity"}
  ],
  "journal": []
}
```

## Events

Events must be sorted by `ts`; equal timestamps retain file order. IDs are unique within the recording. A frame includes **all** events with `ts <= cursor`, including ties; it cannot distinguish events sharing one timestamp. Stepping advances to the next distinct recorded timestamp.

- `book`: complete snapshot, not a delta. `bids` strictly descending and `asks` strictly ascending, each 1–50 unique `[price, quantity]` rows. Best bid must be below best ask. Do not fabricate levels or expand partial depth into a claimed full order book.
- `trade`: `price`, `size`, `side` = `buy`, `sell` or `unknown`. Side describes aggressor classification supplied by the recording. Unknown volume is not split or silently inferred. The engine cannot authenticate these classifications.
- `gap`: `reason`. Invalidates the book until the next complete snapshot. Trades after a gap do not repair depth. This format does not provide native sequence-number reconciliation; an adapter must identify known discontinuities upstream.

Snapshots expire after 2,000 ms. This is a configurable-in-source research convention, not a feed service guarantee. The heatmap samples snapshots at up to 500 cursor-bounded columns and holds depth for at most that interval. It cannot reconstruct changes between snapshots.

## Recorded trades

Optional `journal` rows describe imported fills and a contemporaneously recorded plan:

```json
{"id":"J1","label":"Recorded setup","side":"long","entryTs":1796010300100,"entryPrice":100.05,"quantity":20,"stop":99.5,"exitTs":1796010302000,"exitPrice":100.2,"plan":"My recorded reasoning"}
```

`side`: long/short; `stop` must be adverse to entry. `exitTs` and `exitPrice` must be supplied together; exit is at/after entry. All journal dates must fall within the recording. No historical fill simulation is performed. Positions need not close within a recording. Journal labels/plans are user-supplied and not independently verified.

Frame output excludes entries after the cursor and removes exit fields until their timestamp. Gross P&L uses supplied fill prices; fees, financing, taxes, slippage attribution and exchange execution verification are outside v1. Planned-stop R is gross P&L divided by initial stop distance × quantity; it is not risk-adjusted performance.

## Bounds and semantics

- Maximum JSON text length 30,000,000 characters; browser file limit 30,000,000 bytes.
- 1–200,000 events including at least one trade, spanning at most 24 hours.
- Maximum 500 journal rows. Event/journal IDs <=80 chars; names <=200; source <=500; plan <=2,000.
- Positive price <=1e12, quantity <=1e9, tick size 0.000001–100,000.
- Dates 2000–2099 inclusive boundary range to 2100-01-01. No NaN, Infinity, crossed books, duplicate levels, unsorted rows, empty depth, or negative quantities.
- `tickSize` defines profile bins using nearest tick. Inputs are not asserted to lie exactly on the tick grid; binning is explicit and floating-point.
- Prices/quantities are IEEE-754 research values, not exchange accounting decimals.
- Unknown object fields are discarded by validation. This is not a general-purpose PII scrubber: identifiers or secrets written into names, reasons or plans remain text.

Use the downloadable synthetic examples as templates. Imports validate completely before replacing the current session. No real recording or broker key belongs in a public pull request.

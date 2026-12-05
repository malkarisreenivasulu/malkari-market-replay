# Calculation SDK

Original dependency-free TypeScript engine, ESM/CommonJS/IIFE builds. Browser global: `MalkariReplay`.

```ts
import {ReplayEngine, parseSessionJSON, reviewPacket} from 'malkari-market-replay';
const session = parseSessionJSON(text);
const replay = new ReplayEngine(session);
const frame = replay.frame(replay.start + 30_000, 5_000);
const columns = replay.heatmap(frame.ts, Math.max(replay.start, frame.ts - 60_000), 160);
const evidence = reviewPacket(session, frame);
```

- `validateSession(unknown): Session` validates and returns a new whitelisted session. It does not verify source authenticity.
- `parseSessionJSON(string): Session` enforces text-size limit, parses JSON and validates.
- `new ReplayEngine(unknown)` validates once and retains its own session.
- `start`, `end`: first/last event timestamps.
- `frame(timestamp, intervalMs=5000): Frame`: clamps timestamp, returns OHLCV/studies, last price, profile, latest-bar footprint, up to 80 tape events, current valid book or null, age, spread, imbalance, delta, volumes, gap count, up to 100 observations, and cursor-filtered journal. `intervalMs` is integer 1000–3600000.
- `heatmap(timestamp, from, columns=160)`: 1–500 sampled columns, clamped to recording/cursor. Invalid or stale depth produces empty arrays.
- `exportSession()`: defensive copy of the **complete** recording, including future events. Do not forward this to a blind-training model.
- `studies(Candle[]): Candle[]`: nonmutating study calculation on supplied bars, with explicit null warmups. Callers must supply valid finite bars.
- `reviewPacket({symbol,synthetic}, frame)`: whitelisted cursor-bounded metrics/evidence. It excludes the full recording, raw trade plan and notes. Caller-created frames must be trusted and internally consistent.
- `parseReview(unknown, allowedObservationIds): Review`: bounded structured response and reference validation. Does not authenticate statements or establish semantic entailment.
- `version`: package version.

See `src/types.ts` for result contracts and [recording format](RECORDING_FORMAT.md) for inputs. The public `window.marketReplay` interface is diagnostic/test tooling, not an isolated security environment.

UI exports contain current metrics, observed evidence, observed journal fields, visible bookmarks, optional reference, training decision and current accepted AI explanation. The export deliberately omits the complete raw recording. Treat all exports and screenshots as potentially sensitive.

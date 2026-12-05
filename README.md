<div align="center">
<img src="demo/mark.svg" width="64" alt="Malkari Market Replay logo">

# Malkari Market Replay

**Every trade has a story. Rewind yours.**

An original, local-first market flight recorder, replay SDK and decision-training workspace.<br>
Liquidity heatmap · Footprint · Volume profile · Evidence inspector · No-hindsight training · Optional local AI

[**Open replay studio**](https://malkarisreenivasulu.github.io/malkari-market-replay/) · [**Step-by-step guide**](https://malkarisreenivasulu.github.io/malkari-market-replay/guide.html) · [**Download**](https://github.com/malkarisreenivasulu/malkari-market-replay/releases) · [Recording format](docs/RECORDING_FORMAT.md)

![Actual replay workspace with synthetic market data](demo/shots/workspace.png)
</div>

## Reconstruct the decision

A candle chart and a P&L number leave questions unanswered. Was the displayed spread widening? Was the book still current? What evidence was visible before entry? Market Replay aligns recorded market events, imported trade fills and your review on one virtual clock.

The focus is **observable evidence and decision practice**. It does not prove why the market moved, infer trader intent, predict returns or place orders. All public recordings and screenshots are synthetic. This v0.1.0 preview is one instrument per recording, INR, and supports full-depth snapshots rather than native order-book deltas.

## What you can do

| Workspace | Included behavior |
|---|---|
| Replay studio | Play/pause, event stepping, timestamp scrubbing, 1×/5×/20×/60× virtual speed, interval selection and chart zoom |
| Liquidity & trades | Sampled depth heatmap, candlesticks, cumulative VWAP, EMA20, RSI14, ADX14, Supertrend(10,3), volume bars and cumulative volume profile |
| Microstructure panels | Recorded order book, latest-bar footprint, time & sales, known-aggressor delta and classification coverage |
| Evidence inspector | Descriptive spread/depth thresholds and explicit recording gaps; each observation links to timestamped source event IDs |
| Trade review | Imported entry/exit markers, recorded plan, gross P&L and planned-stop R; future entries/exits remain hidden until observed |
| No-hindsight lab | Freeze before the first recorded entry, inspect evidence, commit a choice/reason, then reveal the recorded outcome |
| Replay notebook | Up to 100 timestamped personal bookmarks and a pinned reference to compare price/delta/spread; visible through the current cursor only |
| Optional local AI | Explicitly requested Ollama explanation of whitelisted evidence with checked citation IDs; unavailable models fail visibly |
| Local imports & exports | Validated version 1 session JSON, explicit evidence/review downloads and actual chart PNG capture |
| Reusable engine | ESM/CommonJS/browser bundle and TypeScript declarations, no runtime dependencies |

Three recordings illustrate **The failed breakout**, **The patient recovery**, and **The missing seconds**. They deliberately demonstrate different outcomes and incomplete-data behavior, not profitable strategies.

## Run in two minutes

```sh
git clone https://github.com/malkarisreenivasulu/malkari-market-replay.git
cd malkari-market-replay
npm ci
npm run site
python3 scripts/serve.py
```

Open **http://127.0.0.1:4173**. Node 22/24 and Python 3.10+ are supported development targets. Stop with Ctrl+C. The default workspace needs no model, key, broker login or external data service.

For a prebuilt static workspace, download the release ZIP, extract it, enter the `malkari-market-replay` folder, and run `python3 -m http.server 4173`. Open http://localhost:4173. That static server does not provide the optional AI endpoint; use the source checkout's `scripts/serve.py` for AI.

### Optional AI

Install and run [Ollama](https://ollama.com/download) separately, choose a local model suitable for your hardware, and configure the proxy. Example:

```sh
ollama pull qwen3:8b
python3 scripts/serve.py
```

Then click **Generate AI review**. Model installation can be a multi-GB download and is never automatic. Other installed models can be selected with `MALKARI_OLLAMA_MODEL`. The GitHub Pages demo is static; its AI button provides local setup guidance if the endpoint is unavailable. The normal evidence inspector is deterministic, not simulated AI. [Full setup, data path and limitations](docs/AI.md).

## No-hindsight, by design

![Actual no-hindsight workspace](demo/shots/training.png)

1. Load a session with a recorded journal entry.
2. Start training: the replay freezes just before entry, and outcome-revealing session labels are replaced.
3. Inspect only the visible candles, depth, studies and evidence. Playback controls are locked.
4. Record your decision and reasoning.
5. Reveal the recorded outcome, then review your process.

This controls the UI/analytics timeline; it is **not an anti-cheating security boundary**. The recording is already on the user's device and can be inspected outside the UI. It is not an order entry system or an AI profitability score.

## Build on the engine

```sh
npm install https://github.com/malkarisreenivasulu/malkari-market-replay/releases/download/v0.1.0/malkari-market-replay-0.1.0.tgz
```

GitHub release distribution; **not published to the npm registry**. Do not assume an identically named registry package belongs to this project.

```ts
import {ReplayEngine, parseSessionJSON, reviewPacket} from 'malkari-market-replay';

const recording = parseSessionJSON(yourJSON);
const engine = new ReplayEngine(recording);
const frame = engine.frame(engine.start + 60_000, 5_000);

console.log(frame.bars, frame.footprint, frame.profile);
console.log(frame.bookValid, frame.observations);
console.log(reviewPacket(recording, frame)); // no full future recording
```

[API reference](docs/API.md) · [Input contract](docs/RECORDING_FORMAT.md) · [Exact conventions](docs/METHODOLOGY.md) · [Synthetic fixtures](examples/).

## Real application captures

| Recorded trade review | Deliberately missing depth |
|---|---|
| ![Trade review](demo/shots/trade-review.png) | ![Recording discontinuity](demo/shots/integrity.png) |

[Mobile workspace](demo/shots/mobile.png) · [Import dialog](demo/shots/import.png). All captures come from the running app with synthetic data, not mockups or private feed recordings.

## Data honesty

- A recording gap invalidates the book. Trades do not repair it; a new full snapshot does. Snapshots older than 2 seconds are unavailable.
- Unknown trade aggressors remain unknown and contribute to volume, not delta. No invented bid/ask classification or hidden-order detection.
- Profile uses nearest-tick bins. Heatmap samples recorded snapshots; it does not reveal unrecorded order changes or queue position.
- Indicators have explicit warmups and use the partial active bar. Different seeds and empty-bar conventions can produce differences from other platforms.
- Journal P&L is gross, uses imported fill prices, and excludes fees/taxes/financing. There is no fill simulation or execution verification.
- AI citations validate reference membership, not factual entailment. A model can still misinterpret evidence; its output requires review.
- Replays describe what was recorded, not everything that happened at the exchange.

## Privacy and portability

Session imports, decisions and notebook notes live in browser memory and disappear on reload. No automatic localStorage persistence, analytics, cloud upload or model call. Explicit review/evidence/PNG exports may contain sensitive trading information. The optional AI proxy is loopback-only and forwards whitelisted evidence to your configured local Ollama runtime after a click. Review your runtime's processing behavior.

Do not commit real account labels, statements, broker tokens or licensed market recordings. MIT covers the software, not exchange data redistribution. [Security boundaries](SECURITY.md).

## Verify and contribute

```sh
npm run typecheck
npm test
npm run test:server
npm run site
npx playwright install chromium webkit
npm run test:browser
PLAYWRIGHT_BROWSER=webkit npm run test:browser
npm run test:package
npm run scan
npm run bench
```

CI checks engine/package consumers on Linux, macOS and Windows, and browser workflows in Chromium/WebKit with phone/tablet emulation. AI adapter tests use a controlled model response; they do not certify any model's reasoning. Physical device certification and exchange-latency claims are outside this preview.

[Contributing](CONTRIBUTING.md) · [Verification](docs/TESTING.md) · [Roadmap](docs/ROADMAP.md) · [Launch notes](docs/LAUNCH.md).

MIT © 2026 Sreenivasulu Malkari. Original code; independent of Bookmap, TradingView, broker vendors and exchanges.

# Roadmap

v0.1 is one focused research milestone: replay a normalized single-instrument recording, inspect evidence, review recorded fills and practice a blind decision. It does not claim feature parity or performance superiority over mature platforms.

Potential next milestones, each requiring its own tests and data rights review:

1. Independently tested normalized adapters for user-owned XTS/Jainam recordings, with native sequence-gap checks and explicit capabilities. Quote snapshots cannot substitute for missing exchange depth or executions.
2. Streaming ingestion, binary/columnar recordings and indexed checkpoints after profiling larger sessions. Current JSON import is capped at 200,000 events.
3. Synchronized multi-instrument/options-chain replay only where historical synchronized inputs exist; no invented IV/OI history.
4. Versioned training exercise packages, richer drawings and manual note comparison.
5. Configurable research thresholds and additional hand-computed indicator reference fixtures.
6. Browser workers and offscreen drawing if measurements justify the complexity.

No real broker execution, autonomous trades, cloud multi-user platform, spoofing accusations, hidden liquidity certainty or guaranteed-return model is planned for this release.

Original code, independent of Bookmap/TradingView and existing open-source replay terminals. Shared problem space does not imply novelty of heatmaps or replay; the product emphasis is evidence-linked recorded-trade review and decision practice.

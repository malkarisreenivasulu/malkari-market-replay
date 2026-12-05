# Verification

Run commands in README. Tests cover hand-computed volume/VWAP/delta, profile/footprint conservation, same-timestamp events, deterministic rewind, future journal suppression, stale/gap depth, observation source IDs, invalid inputs, study warmups, AI reference validation and cursor-bound packets.

Python tests cover evidence whitelisting, future-reference rejection, empty evidence, model-response validation and the local Ollama HTTP adapter using controlled responses. They do not run or evaluate downloaded model weights.

Browser tests cover stepping/playback, interval/study controls, bookmarks/reference, no-hindsight lock and commitment/reveal, future exits, rejected/valid local imports, text escaping, gap behavior, model UI contract, exports, guide access, and iPhone/Pixel/iPad emulation in portrait/landscape. Real-device certification is not claimed.

`npm run test:package` installs a freshly packed SDK in a temporary consumer, checks ESM/CommonJS and compiles strict NodeNext TS/CTS consumers. CI runs on Linux/macOS/Windows. `npm run scan` is a heuristic source secret scan, not proof of absence.

`npm run bench` measures deterministic frame + heatmap computation on generated recordings using the current Node runtime. It prints event counts and p50/p95 timings. It is not exchange latency, browser rendering FPS, a maximum-capacity guarantee or a platform comparison.

Screenshots are regenerated from the actual synthetic app by local browser checks. Public smoke checks (`DEMO_URL=... npm run test:browser`) do not modify captures. Generated example JSON is deterministic; CI verifies fixture regeneration produces no changes. No broker or private feed is accessed by the test suite.

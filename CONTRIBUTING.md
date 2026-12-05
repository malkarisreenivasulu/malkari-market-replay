# Contributing

Start with a small reproducible issue or synthetic fixture. Keep adapters separate from the deterministic engine, and document what a data source can actually support. Do not add automatic execution, inferred queue position or predictive claims to descriptive observations.

Run the checks in README. Nontrivial behavior needs regression/negative-path tests. Format edited JS/TS/CSS/HTML with the pinned Prettier. No credentials or real client recordings in tests, screenshots, issues or PRs.

For a feed adapter, state snapshot vs delta behavior, ordering, timestamps, sequence gaps, aggressor availability, licensing and verification limits. Do not publish exchange payloads without redistribution rights. Native Jainam/XTS feeds are not implemented in v0.1.0; normalized session JSON is the stable import boundary.

Model integrations must be optional, cursor-bounded and citation-checked. Never present deterministic demo text as a generated model result. Keep the no-hindsight regression tests green.

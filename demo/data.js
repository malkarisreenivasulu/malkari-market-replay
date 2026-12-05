// All sessions are deliberately synthetic. No exchange or client recordings.
export const cases = [
  {
    id: "breakout",
    label: "The failed breakout",
    tag: "SPREAD EXPANSION",
    description: "A breakout meets thinning bid liquidity.",
  },
  {
    id: "recovery",
    label: "The patient recovery",
    tag: "TWO-SIDED FLOW",
    description: "A planned entry after the initial volatility.",
  },
  {
    id: "discontinuity",
    label: "The missing seconds",
    tag: "DATA QUALITY",
    description: "A recording gap changes what can be concluded.",
  },
];
export function makeSession(kind = "breakout") {
  const start = Date.UTC(2026, 10, 30, 3, 45),
    tick = 0.05,
    events = [];
  let counter = 0;
  const round = (p) => Math.round(p / tick) * tick;
  const put = (e) =>
    events.push({ id: "E" + String(++counter).padStart(6, "0"), ...e });
  const base = (s) =>
    1000 +
    0.028 * s +
    1.45 * Math.sin(s / 19) +
    0.5 * Math.sin(s / 4.7) +
    (kind === "recovery"
      ? -3 * Math.exp(-(((s - 110) / 28) ** 2))
      : s > 140
        ? -Math.min(8, (s - 140) * 0.09)
        : 0);
  for (let s = 0; s <= 300; s++) {
    if (kind === "discontinuity" && s === 141)
      put({
        ts: start + s * 1000,
        type: "gap",
        reason:
          "Synthetic packet sequence discontinuity; events 141–153 seconds are unavailable",
      });
    if (kind === "discontinuity" && s >= 141 && s < 154) continue;
    const mid = round(base(s)),
      wide = s >= 134 && s <= 158 && kind !== "recovery",
      spread = wide ? 0.5 : 0.1;
    put({
      ts: start + s * 1000,
      type: "book",
      bids: Array.from({ length: 10 }, (_, i) => [
        round(mid - spread / 2 - i * tick),
        Math.round(
          (wide ? 0.12 : 1) * (520 + 260 * (1 + Math.sin(s / 7 + i * 1.8))),
        ),
      ]),
      asks: Array.from({ length: 10 }, (_, i) => [
        round(mid + spread / 2 + i * tick),
        Math.round(420 + 400 * (1 + Math.cos(s / 11 + i * 1.3))),
      ]),
    });
    for (let t = 0; t < 6; t++) {
      const side =
        (s * 7 + t * 13) % 19 === 0
          ? "unknown"
          : Math.sin(s / 12 + t * 0.8) +
                (s > 140 && kind !== "recovery" ? -0.45 : 0.15) >
              0
            ? "buy"
            : "sell";
      put({
        ts: start + s * 1000 + t * 130 + 50,
        type: "trade",
        price: round(
          mid +
            (side === "buy" ? spread / 2 : side === "sell" ? -spread / 2 : 0),
        ),
        size: 20 + ((s * 17 + t * 37) % 330),
        side,
      });
    }
  }
  const entry = kind === "recovery" ? 170 : 137,
    exit = kind === "recovery" ? 265 : 211,
    ep = round(base(entry) + 0.05),
    xp = round(base(exit) - 0.05);
  return {
    version: 1,
    id: "synthetic-" + kind,
    name: cases.find((c) => c.id === kind).label,
    symbol: "DEMO · NSE",
    venue: "Synthetic venue",
    currency: "INR",
    tickSize: tick,
    synthetic: true,
    source:
      "Deterministic generated market; prices, depth and trades are illustrative.",
    events,
    journal: [
      {
        id: "T-01",
        label: "Opening range setup",
        side: "long",
        entryTs: start + entry * 1000 + 50,
        entryPrice: ep,
        quantity: 100,
        stop: round(ep - 3),
        exitTs: start + exit * 1000 + 50,
        exitPrice: xp,
        plan: "Wait for confirmation. Review spread and displayed depth before entering. Risk reference: 3 INR per unit.",
      },
    ],
  };
}

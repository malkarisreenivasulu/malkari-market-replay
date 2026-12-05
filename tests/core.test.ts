import test from "node:test";
import assert from "node:assert/strict";
import {
  ReplayEngine,
  validateSession,
  parseSessionJSON,
  reviewPacket,
  parseReview,
  studies,
} from "../src/index.js";
import type { Session, MarketEvent, Candle } from "../src/types.js";
const start = Date.UTC(2026, 10, 30, 3, 45);
const events: MarketEvent[] = [
  {
    id: "b1",
    ts: start,
    type: "book",
    bids: [
      [100, 100],
      [99, 50],
    ],
    asks: [
      [101, 200],
      [102, 20],
    ],
  },
  {
    id: "t1",
    ts: start + 100,
    type: "trade",
    price: 101,
    size: 10,
    side: "buy",
  },
  {
    id: "t2",
    ts: start + 200,
    type: "trade",
    price: 100,
    size: 5,
    side: "sell",
  },
  {
    id: "t3",
    ts: start + 300,
    type: "trade",
    price: 100.5,
    size: 2,
    side: "unknown",
  },
  {
    id: "b2",
    ts: start + 1000,
    type: "book",
    bids: [
      [99, 10],
      [98, 5],
    ],
    asks: [
      [102, 200],
      [103, 10],
    ],
  },
  { id: "g1", ts: start + 2000, type: "gap", reason: "Missing packets" },
  {
    id: "t4",
    ts: start + 2100,
    type: "trade",
    price: 103,
    size: 4,
    side: "buy",
  },
  {
    id: "b3",
    ts: start + 4000,
    type: "book",
    bids: [[102, 50]],
    asks: [[103, 60]],
  },
  {
    id: "t5",
    ts: start + 5100,
    type: "trade",
    price: 102,
    size: 3,
    side: "sell",
  },
];
function fixture(): Session {
  return {
    version: 1,
    id: "fixture",
    name: "Fixture",
    symbol: "DEMO",
    venue: "Test",
    currency: "INR",
    tickSize: 0.5,
    synthetic: true,
    source: "Synthetic",
    events: structuredClone(events),
    journal: [
      {
        id: "j",
        label: "Plan",
        side: "long",
        entryTs: start + 1500,
        entryPrice: 101,
        quantity: 2,
        stop: 99,
        exitTs: start + 5000,
        exitPrice: 103,
        plan: "A recorded plan",
      },
    ],
  };
}
test("cursor uses all same-timestamp events and never includes future rows", () => {
  const s = fixture();
  s.events.splice(2, 0, {
    id: "same",
    ts: start + 100,
    type: "trade",
    price: 101,
    size: 1,
    side: "unknown",
  });
  const e = new ReplayEngine(s),
    f = e.frame(start + 100);
  assert.equal(f.processed, 3);
  assert.equal(f.volume, 11);
  assert.ok(f.tape.every((t) => t.ts <= f.ts));
  assert.equal(f.journal.length, 0);
});
test("aggregation, VWAP, delta, profile and footprint conserve hand-computed volumes", () => {
  const f = new ReplayEngine(fixture()).frame(start + 1100);
  assert.equal(f.volume, 17);
  assert.equal(f.delta, 5);
  assert.equal(f.classifiedVolume, 15);
  assert.equal(
    f.profile.reduce((s, p) => s + p.volume, 0),
    17,
  );
  assert.equal(
    f.footprint.reduce((s, p) => s + p.volume, 0),
    17,
  );
  assert.equal(f.bars[0].vwap, (101 * 10 + 100 * 5 + 100.5 * 2) / 17);
  assert.equal(f.bars[0].high, 101);
  assert.equal(f.bars[0].low, 100);
});
test("spread and top-five contraction observations cite actual source events", () => {
  const f = new ReplayEngine(fixture()).frame(start + 1100);
  assert.equal(f.observations.length, 2);
  assert.equal(new Set(f.observations.map((o) => o.id)).size, 2);
  assert.deepEqual(
    f.observations.map((o) => o.eventIds),
    [
      ["b1", "b2"],
      ["b1", "b2"],
    ],
  );
  assert.ok(f.observations.every((o) => o.ts <= f.ts));
});
test("gap invalidates depth and trades do not repair it; a full snapshot restores it", () => {
  const e = new ReplayEngine(fixture());
  assert.equal(e.frame(start + 2100).book, null);
  assert.equal(e.frame(start + 2100).spread, null);
  assert.equal(e.frame(start + 2100).gaps, 1);
  assert.equal(e.frame(start + 4000).bookValid, true);
});
test("stale book is unavailable after 2 seconds", () => {
  const s = fixture();
  s.events = s.events.filter((e) => e.type !== "gap");
  const e = new ReplayEngine(s);
  assert.equal(e.frame(start + 3500).bookValid, false);
  assert.equal(e.frame(start + 4000).bookValid, true);
});
test("future exit prices and P&L are not exposed by frame or review packet", () => {
  const e = new ReplayEngine(fixture()),
    f = e.frame(start + 1600);
  assert.equal(f.journal.length, 1);
  assert.equal(f.journal[0].exitTs, undefined);
  assert.equal(f.journal[0].exitPrice, undefined);
  const p = reviewPacket(fixture(), f);
  assert.ok(p.evidence.every((o) => o.ts <= p.cutoff));
  assert.equal("journal" in p, false);
  assert.equal("events" in p, false);
  assert.equal(e.frame(start + 5000).journal[0].exitPrice, 103);
});
test("heatmap never leaks future books, and gap and stale columns have no depth", () => {
  const e = new ReplayEngine(fixture());
  const cols = e.heatmap(start + 3000, start, 4);
  assert.equal(cols.length, 4);
  assert.equal(cols[1].bids[0][0], 99);
  assert.deepEqual(cols[2].bids, []);
  assert.deepEqual(cols[3].asks, []);
  assert.ok(cols.every((c) => c.ts <= start + 3000));
});
test("rewinding is deterministic and consumers cannot mutate engine state", () => {
  const e = new ReplayEngine(fixture()),
    a = e.frame(start + 1100);
  e.frame(e.end);
  const b = e.frame(start + 1100);
  assert.deepEqual(a, b);
  a.book!.bids[0][0] = 999;
  const s = e.exportSession();
  s.events.length = 0;
  assert.equal(e.frame(start + 1100).book!.bids[0][0], 99);
});
test("interval rollover resets footprint while session profile stays cumulative", () => {
  const f = new ReplayEngine(fixture()).frame(start + 5100);
  assert.equal(
    f.footprint.reduce((s, p) => s + p.volume, 0),
    3,
  );
  assert.equal(
    f.profile.reduce((s, p) => s + p.volume, 0),
    24,
  );
  assert.equal(f.bars.length, 2);
});
test("schema rejects unsorted, duplicate, crossed, nonfinite and unsupported records", () => {
  for (const mutate of [
    (s: Session) => s.events.reverse(),
    (s: Session) => s.events.push({ ...s.events.at(-1)! }),
    (s: Session) => ((s.events[0] as any).asks = [[99, 1]]),
    (s: Session) => ((s.events[1] as any).size = NaN),
    (s: Session) => ((s as any).currency = "USD"),
    (s: Session) =>
      ((s.events[0] as any).bids = [
        [100, 1],
        [100, 2],
      ]),
    (s: Session) => (s.journal[0].stop = 102),
  ]) {
    const s = fixture();
    mutate(s);
    assert.throws(() => validateSession(s));
  }
});
test("schema strips arbitrary extra fields and validates exit pairing", () => {
  const s = fixture() as any;
  s.api_secret = "unused";
  s.events[0].password = "unused";
  assert.equal("api_secret" in validateSession(s), false);
  assert.equal("password" in validateSession(s).events[0], false);
  delete s.journal[0].exitPrice;
  assert.throws(() => validateSession(s));
  assert.throws(() => parseSessionJSON("x".repeat(30000001)));
});
test("review accepts only cited structured explanations", () => {
  assert.deepEqual(
    parseReview(
      {
        summary: "Observed",
        findings: [{ text: "Spread widened", evidenceIds: ["obs:b2"] }],
      },
      ["obs:b2"],
    ).findings[0].evidenceIds,
    ["obs:b2"],
  );
  for (const value of [
    { summary: "x", findings: [{ text: "x", evidenceIds: ["future"] }] },
    { summary: "x", findings: [{ text: "x", evidenceIds: [] }] },
    { summary: "x", findings: [null] },
  ])
    assert.throws(() => parseReview(value, ["obs:b2"]));
});
test("study warmup is explicit; monotonic prices give RSI100 and ADX100", () => {
  const bars = Array.from(
    { length: 40 },
    (_, i): Candle => ({
      time: start + i * 5000,
      open: 100 + i,
      high: 101 + i,
      low: 99 + i,
      close: 100.5 + i,
      volume: 1,
      buy: 1,
      sell: 0,
      unknown: 0,
      vwap: 100,
      ema: 0,
      rsi: null,
      adx: null,
      supertrend: null,
    }),
  );
  const out = studies(bars);
  assert.equal(out[13].rsi, null);
  assert.equal(out[26].adx, null);
  assert.equal(out[8].supertrend, null);
  assert.equal(out[39].rsi, 100);
  assert.equal(out[39].adx, 100);
  assert.ok(out[39].ema < out[39].close);
  assert.equal(bars[39].ema, 0);
  assert.ok(
    out.every((b) =>
      Object.values(b).every((v) => v === null || Number.isFinite(v)),
    ),
  );
});
test("cursor and heatmap arguments reject invalid inputs", () => {
  const e = new ReplayEngine(fixture());
  assert.throws(() => e.frame(NaN));
  assert.throws(() => e.frame(start, 0));
  assert.throws(() => e.heatmap(start, start, 501));
  assert.equal(e.frame(start - 1).ts, start);
  assert.equal(e.frame(start + 999999).ts, e.end);
});

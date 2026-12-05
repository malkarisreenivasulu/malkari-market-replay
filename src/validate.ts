import type { Session, MarketEvent, RecordedTrade, Level } from "./types.js";
const fail = (s: string): never => {
  throw new Error(s);
};
const obj = (v: unknown): Record<string, unknown> =>
  v !== null && typeof v === "object" && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : fail("Expected an object");
const text = (v: unknown, label: string, max = 200): string =>
  typeof v === "string" && v.trim().length > 0 && v.length <= max
    ? v
    : fail(`Invalid ${label}`);
const num = (v: unknown, label: string, min = 0, max = 1e12): number =>
  typeof v === "number" && Number.isFinite(v) && v >= min && v <= max
    ? v
    : fail(`Invalid ${label}`);
const time = (v: unknown) =>
  num(v, "UTC epoch milliseconds", 946684800000, 4102444800000);
const list = (v: unknown, max: number): unknown[] =>
  Array.isArray(v) && v.length <= max
    ? v
    : fail(`Expected array with at most ${max} rows`);
export function validateSession(input: unknown): Session {
  const x = obj(input);
  if (
    x.version !== 1 ||
    x.currency !== "INR" ||
    typeof x.synthetic !== "boolean"
  )
    fail("Expected version 1, INR and explicit synthetic boolean");
  const ids = new Set<string>();
  let prev = 0;
  const events = list(x.events, 200000).map((v): MarketEvent => {
    const e = obj(v),
      id = text(e.id, "event ID", 80),
      ts = time(e.ts);
    if (ids.has(id)) fail("Duplicate event ID");
    ids.add(id);
    if (ts < prev) fail("Events must be sorted by timestamp");
    prev = ts;
    if (e.type === "gap")
      return { id, ts, type: "gap", reason: text(e.reason, "gap reason", 500) };
    if (e.type === "trade") {
      if (!["buy", "sell", "unknown"].includes(String(e.side)))
        fail("Invalid aggressor side");
      return {
        id,
        ts,
        type: "trade",
        price: num(e.price, "trade price", 0.000001),
        size: num(e.size, "trade size", 0.000001, 1e9),
        side: e.side as "buy" | "sell" | "unknown",
      };
    }
    if (e.type !== "book") fail("Unknown event type");
    const levels = (raw: unknown, bid: boolean): Level[] => {
      let last = bid ? Infinity : -Infinity;
      return list(raw, 50).map((v) => {
        if (!Array.isArray(v) || v.length !== 2)
          fail("Expected [price,quantity]");
        const p = num((v as unknown[])[0], "level price", 0.000001),
          q = num((v as unknown[])[1], "level quantity", 0.000001, 1e9);
        if (bid ? p >= last : p <= last)
          fail("Book levels must be unique and ordered best first");
        last = p;
        return [p, q];
      });
    };
    const bids = levels(e.bids, true),
      asks = levels(e.asks, false);
    if (!bids.length || !asks.length || bids[0][0] >= asks[0][0])
      fail("Book must have uncrossed bids and asks");
    return { id, ts, type: "book", bids, asks };
  });
  if (!events.length || !events.some((e) => e.type === "trade"))
    fail("Session requires trade events");
  if (events.at(-1)!.ts - events[0].ts > 86400000)
    fail("Session must span at most 24 hours");
  const journalIds = new Set<string>();
  const journal = list(x.journal, 500).map((v): RecordedTrade => {
    const j = obj(v),
      id = text(j.id, "journal ID", 80);
    if (journalIds.has(id)) fail("Duplicate journal ID");
    journalIds.add(id);
    if (j.side !== "long" && j.side !== "short") fail("Invalid journal side");
    const entryTs = time(j.entryTs),
      entryPrice = num(j.entryPrice, "entry price", 0.000001),
      stop = num(j.stop, "stop", 0.000001);
    if (entryTs < events[0].ts || entryTs > events.at(-1)!.ts)
      fail("Entry outside session");
    if (j.side === "long" ? stop >= entryPrice : stop <= entryPrice)
      fail("Stop must be adverse to entry");
    if ((j.exitTs === undefined) !== (j.exitPrice === undefined))
      fail("Exit needs both timestamp and price");
    const out: RecordedTrade = {
      id,
      label: text(j.label, "trade label"),
      side: j.side as "long" | "short",
      entryTs,
      entryPrice,
      stop,
      quantity: num(j.quantity, "quantity", 0.000001, 1e9),
      plan: text(j.plan, "plan", 2000),
    };
    if (j.exitTs !== undefined) {
      out.exitTs = time(j.exitTs);
      out.exitPrice = num(j.exitPrice, "exit price", 0.000001);
      if (out.exitTs < entryTs || out.exitTs > events.at(-1)!.ts)
        fail("Invalid exit time");
    }
    return out;
  });
  return {
    version: 1,
    id: text(x.id, "session ID", 80),
    name: text(x.name, "name"),
    symbol: text(x.symbol, "symbol", 80),
    venue: text(x.venue, "venue", 80),
    currency: "INR",
    tickSize: num(x.tickSize, "tick size", 0.000001, 100000),
    synthetic: x.synthetic as boolean,
    source: text(x.source, "source", 500),
    events,
    journal,
  };
}
export function parseSessionJSON(text: string): Session {
  if (text.length > 30000000) fail("Session exceeds 30 MB text limit");
  return validateSession(JSON.parse(text));
}

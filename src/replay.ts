import type {
  Session,
  Frame,
  MarketEvent,
  Candle,
  ProfileLevel,
  Evidence,
} from "./types.js";
import { validateSession } from "./validate.js";
import { studies } from "./studies.js";
export const version = "0.1.0";
export class ReplayEngine {
  private session: Session;
  constructor(input: unknown) {
    this.session = validateSession(input);
  }
  get start() {
    return this.session.events[0].ts;
  }
  get end() {
    return this.session.events.at(-1)!.ts;
  }
  /** Defensive copy; contains the complete imported recording. Do not expose to a training model. */
  exportSession() {
    return structuredClone(this.session);
  }
  frame(timestamp: number, intervalMs = 5000): Frame {
    if (
      !Number.isFinite(timestamp) ||
      !Number.isInteger(intervalMs) ||
      intervalMs < 1000 ||
      intervalMs > 3600000
    )
      throw new Error("Invalid cursor or bar interval");
    const ts = Math.max(this.start, Math.min(this.end, timestamp));
    const events = this.session.events;
    let lo = 0,
      hi = events.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (events[mid].ts <= ts) lo = mid + 1;
      else hi = mid;
    }
    let book: Frame["book"] = null,
      valid = false,
      delta = 0,
      volume = 0,
      classifiedVolume = 0,
      gaps = 0,
      pv = 0,
      lastPrice: number | null = null;
    const tape: Frame["tape"] = [],
      bars: Candle[] = [],
      profile = new Map<number, ProfileLevel>(),
      footprint = new Map<number, ProfileLevel>(),
      observations: Evidence[] = [];
    const note = (
      e: MarketEvent,
      kind: Evidence["kind"],
      title: string,
      detail: string,
      refs: string[],
    ) => {
      observations.push({
        id: "obs:" + kind + ":" + e.id,
        kind,
        ts: e.ts,
        title,
        detail,
        eventIds: refs,
      });
    };
    for (let i = 0; i < lo; i++) {
      const e = events[i];
      if (e.type === "gap") {
        gaps++;
        valid = false;
        note(
          e,
          "gap",
          "Recording discontinuity",
          e.reason +
            ". Depth remains unavailable until the next full snapshot.",
          [e.id],
        );
        continue;
      }
      if (e.type === "book") {
        const old = valid ? book : null;
        book = e;
        valid = true;
        const spread = e.asks[0][0] - e.bids[0][0];
        if (old && e.ts - old.ts <= 2000) {
          const before = old.asks[0][0] - old.bids[0][0];
          if (spread >= before * 2.5 && spread >= this.session.tickSize * 3)
            note(
              e,
              "spread",
              "Spread widened",
              `Displayed spread increased from ${before.toFixed(2)} to ${spread.toFixed(2)} INR.`,
              [old.id, e.id],
            );
          const qty = (a: [number, number][]) =>
              a.slice(0, 5).reduce((s, l) => s + l[1], 0),
            beforeQ = qty(old.bids),
            afterQ = qty(e.bids);
          if (afterQ < beforeQ * 0.4)
            note(
              e,
              "liquidity",
              "Bid depth contracted",
              `Top-five displayed bid quantity changed from ${beforeQ} to ${afterQ}. This does not establish cancellation intent or causation.`,
              [old.id, e.id],
            );
        }
        continue;
      }
      lastPrice = e.price;
      tape.push(e);
      volume += e.size;
      pv += e.price * e.size;
      if (e.side !== "unknown") {
        classifiedVolume += e.size;
        delta += e.side === "buy" ? e.size : -e.size;
      }
      const key = Math.round(e.price / this.session.tickSize),
        row = profile.get(key) ?? {
          price: key * this.session.tickSize,
          buy: 0,
          sell: 0,
          unknown: 0,
          volume: 0,
        };
      row[e.side] += e.size;
      row.volume += e.size;
      profile.set(key, row);
      const time = Math.floor(e.ts / intervalMs) * intervalMs;
      let b = bars.at(-1);
      if (!b || b.time !== time) {
        b = {
          time,
          open: e.price,
          high: e.price,
          low: e.price,
          close: e.price,
          volume: 0,
          buy: 0,
          sell: 0,
          unknown: 0,
          vwap: 0,
          ema: 0,
          rsi: null,
          adx: null,
          supertrend: null,
        };
        bars.push(b);
        footprint.clear();
      }
      const fp = footprint.get(key) ?? {
        price: key * this.session.tickSize,
        buy: 0,
        sell: 0,
        unknown: 0,
        volume: 0,
      };
      fp[e.side] += e.size;
      fp.volume += e.size;
      footprint.set(key, fp);
      b.high = Math.max(b.high, e.price);
      b.low = Math.min(b.low, e.price);
      b.close = e.price;
      b.volume += e.size;
      b[e.side] += e.size;
      b.vwap = pv / volume;
    }
    const bookAgeMs = book ? ts - book.ts : null;
    valid = valid && bookAgeMs !== null && bookAgeMs <= 2000;
    const bid = book?.bids.slice(0, 5).reduce((s, l) => s + l[1], 0) ?? 0,
      ask = book?.asks.slice(0, 5).reduce((s, l) => s + l[1], 0) ?? 0;
    const journal = this.session.journal
      .filter((j) => j.entryTs <= ts)
      .map((j) => {
        const copy = { ...j };
        if (copy.exitTs !== undefined && copy.exitTs > ts) {
          delete copy.exitTs;
          delete copy.exitPrice;
        }
        return copy;
      });
    return {
      ts,
      processed: lo,
      lastPrice,
      book: valid ? structuredClone(book) : null,
      bookValid: valid,
      bookAgeMs,
      bars: studies(bars),
      tape: tape.slice(-80),
      profile: [...profile.values()].sort((a, b) => a.price - b.price),
      footprint: [...footprint.values()].sort((a, b) => b.price - a.price),
      delta,
      volume,
      classifiedVolume,
      spread: valid ? book!.asks[0][0] - book!.bids[0][0] : null,
      imbalance: valid ? (bid - ask) / (bid + ask) : null,
      gaps,
      observations: observations.slice(-100),
      journal,
    };
  }
  /** Heatmap columns expose only books up to cursor; gaps/stale snapshots have no liquidity. */
  heatmap(timestamp: number, from: number, columns = 160) {
    if (
      !Number.isFinite(timestamp) ||
      !Number.isFinite(from) ||
      !Number.isInteger(columns) ||
      columns < 1 ||
      columns > 500
    )
      throw new Error("Invalid heatmap range");
    const to = Math.max(this.start, Math.min(this.end, timestamp)),
      start = Math.max(this.start, Math.min(from, to));
    const out: {
      ts: number;
      bids: [number, number][];
      asks: [number, number][];
    }[] = [];
    let index = 0,
      book: Frame["book"] = null,
      valid = false;
    for (let c = 0; c < columns; c++) {
      const ts = start + ((to - start) * c) / Math.max(1, columns - 1);
      while (
        index < this.session.events.length &&
        this.session.events[index].ts <= ts
      ) {
        const e = this.session.events[index++];
        if (e.type === "gap") valid = false;
        if (e.type === "book") {
          book = e;
          valid = true;
        }
      }
      out.push({
        ts,
        bids:
          valid && book && ts - book.ts <= 2000
            ? book.bids.map((l) => [...l] as [number, number])
            : [],
        asks:
          valid && book && ts - book.ts <= 2000
            ? book.asks.map((l) => [...l] as [number, number])
            : [],
      });
    }
    return out;
  }
}

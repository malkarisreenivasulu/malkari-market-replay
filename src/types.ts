export type Level = [price: number, quantity: number];
export type MarketEvent = { id: string; ts: number } & (
  | { type: "book"; bids: Level[]; asks: Level[] }
  | {
      type: "trade";
      price: number;
      size: number;
      side: "buy" | "sell" | "unknown";
    }
  | { type: "gap"; reason: string }
);
export interface RecordedTrade {
  id: string;
  label: string;
  side: "long" | "short";
  entryTs: number;
  entryPrice: number;
  quantity: number;
  stop: number;
  exitTs?: number;
  exitPrice?: number;
  plan: string;
}
export interface Session {
  version: 1;
  id: string;
  name: string;
  symbol: string;
  venue: string;
  currency: "INR";
  tickSize: number;
  synthetic: boolean;
  source: string;
  events: MarketEvent[];
  journal: RecordedTrade[];
}
export interface Candle {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  buy: number;
  sell: number;
  unknown: number;
  vwap: number;
  ema: number;
  rsi: number | null;
  adx: number | null;
  supertrend: number | null;
}
export interface ProfileLevel {
  price: number;
  buy: number;
  sell: number;
  unknown: number;
  volume: number;
}
export interface Evidence {
  id: string;
  kind: "spread" | "liquidity" | "flow" | "gap";
  ts: number;
  title: string;
  detail: string;
  eventIds: string[];
}
export interface ReviewFinding {
  text: string;
  evidenceIds: string[];
}
export interface Review {
  summary: string;
  findings: ReviewFinding[];
}
export interface Frame {
  ts: number;
  processed: number;
  lastPrice: number | null;
  book: Extract<MarketEvent, { type: "book" }> | null;
  bookValid: boolean;
  bookAgeMs: number | null;
  bars: Candle[];
  tape: Extract<MarketEvent, { type: "trade" }>[];
  profile: ProfileLevel[];
  footprint: ProfileLevel[];
  delta: number;
  volume: number;
  classifiedVolume: number;
  spread: number | null;
  imbalance: number | null;
  gaps: number;
  observations: Evidence[];
  journal: RecordedTrade[];
}

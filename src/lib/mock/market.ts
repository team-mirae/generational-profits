/**
 * The mock market: prices are a pure function of time, so every serverless
 * instance agrees on quotes, books and candles without shared storage.
 * Instruments are chosen to exercise zero and negative prices.
 */
import type { Candle, Instrument, OrderBook, Quote } from "../contract";
import { INTERVAL_SECONDS } from "../contract";

interface Model {
  base: number;
  amp: number;
  /** Slow and fast periods in seconds. */
  p1: number;
  p2: number;
  phase: number;
  /** Clamp below (options can't trade under 0). */
  floor?: number;
  volume: number;
}

export const INSTRUMENTS: (Instrument & { model: Model })[] = [
  {
    id: "GPX-USD", name: "GPX token (sample)", currency: "USD", quoteKind: "price",
    tickSize: 0.1, lotSize: 0.001, minPrice: 0.1, makerFee: 0.0002, takerFee: 0.0005,
    model: { base: 1842.5, amp: 60, p1: 86400 * 3, p2: 3600 * 5, phase: 0.4, volume: 900 },
  },
  {
    id: "HANR-KRW", name: "Han River Shipping (fictional)", currency: "KRW", quoteKind: "price",
    tickSize: 10, lotSize: 1, minPrice: 10, makerFee: 0.00015, takerFee: 0.00015,
    model: { base: 71420, amp: 2400, p1: 86400 * 5, p2: 3600 * 7, phase: 1.3, volume: 120_000 },
  },
  {
    id: "CL-F", name: "Crude oil front month (sample, trades below zero)", currency: "USD", quoteKind: "price",
    tickSize: 0.01, lotSize: 1, minPrice: null, makerFee: 0.0001, takerFee: 0.0002,
    model: { base: 4, amp: 28, p1: 86400 * 2, p2: 3600 * 3, phase: 2.1, volume: 40_000 },
  },
  {
    id: "CAL-SPR", name: "Calendar spread (sample, crosses zero)", currency: "USD", quoteKind: "price",
    tickSize: 0.01, lotSize: 1, minPrice: null, makerFee: 0.0001, takerFee: 0.0002,
    model: { base: 0, amp: 1.6, p1: 3600 * 9, p2: 3600 * 2, phase: 0.2, volume: 8_000 },
  },
  {
    id: "OTM-CALL", name: "Deep out-of-the-money call (sample, often 0.00)", currency: "USD", quoteKind: "price",
    tickSize: 0.01, lotSize: 1, minPrice: 0, makerFee: 0, takerFee: 0.0005,
    model: { base: -0.02, amp: 0.05, p1: 3600 * 6, p2: 3600, phase: 0.9, floor: 0, volume: 2_000 },
  },
  {
    id: "KTB-3Y", name: "Korea 3-year treasury yield (sample)", currency: "KRW", quoteKind: "yield",
    tickSize: 0.001, lotSize: 1, minPrice: null, makerFee: 0, takerFee: 0,
    model: { base: 2.9, amp: 0.18, p1: 86400 * 4, p2: 3600 * 6, phase: 2.7, volume: 500 },
  },
];

export function publicInstrument(i: (typeof INSTRUMENTS)[number]): Instrument {
  const { model: _model, ...rest } = i;
  void _model;
  return rest;
}

export function findInstrument(id: string) {
  return INSTRUMENTS.find((i) => i.id === id) ?? null;
}

/** Deterministic hash in [0, 1). */
function hash(n: number, salt: number): number {
  let x = Math.imul((n | 0) ^ Math.imul(salt, 0x9e3779b1), 0x85ebca6b);
  x ^= x >>> 13;
  x = Math.imul(x, 0xc2b2ae35);
  x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}

function salt(id: string): number {
  let h = 7;
  for (const c of id) h = Math.imul(h, 31) + c.charCodeAt(0);
  return h;
}

/** Smooth noise in [-1, 1], one knot every 20 seconds. */
function noise(t: number, s: number): number {
  const k = Math.floor(t / 20);
  const f = t / 20 - k;
  const a = hash(k, s) * 2 - 1;
  const b = hash(k + 1, s) * 2 - 1;
  return a + (b - a) * (f * f * (3 - 2 * f));
}

export function roundToTick(price: number, tick: number): number {
  const r = Math.round(price / tick) * tick;
  const d = Math.max(0, -Math.floor(Math.log10(tick)) + 1);
  const v = Number(r.toFixed(d));
  return v === 0 ? 0 : v; // never -0
}

/** Price at a unix-seconds instant. */
export function priceAt(inst: (typeof INSTRUMENTS)[number], t: number): number {
  const m = inst.model;
  const s = salt(inst.id);
  const raw = m.base + m.amp * (
    0.6 * Math.sin((2 * Math.PI * t) / m.p1 + m.phase) +
    0.3 * Math.sin((2 * Math.PI * t) / m.p2 + m.phase * 2) +
    0.1 * noise(t, s)
  );
  const v = m.floor !== undefined ? Math.max(m.floor, raw) : raw;
  return roundToTick(v, inst.tickSize);
}

function startOfUtcDay(t: number) {
  return Math.floor(t / 86400) * 86400;
}

export function quoteAt(inst: (typeof INSTRUMENTS)[number], nowMs: number): Quote {
  const t = nowMs / 1000;
  const last = priceAt(inst, t);
  const half = inst.tickSize * (1 + Math.floor(hash(Math.floor(t / 5), salt(inst.id)) * 3));
  let bid = roundToTick(last - half, inst.tickSize);
  const ask = roundToTick(last + half, inst.tickSize);
  if (inst.minPrice !== null && bid < inst.minPrice) bid = inst.minPrice;
  const dayStart = startOfUtcDay(t);
  const elapsed = Math.max(1, t - dayStart);
  return {
    instrumentId: inst.id,
    last,
    bid: inst.minPrice !== null && bid > ask ? null : bid,
    ask,
    prevClose: priceAt(inst, dayStart - 1),
    volume: Math.round(inst.model.volume * (elapsed / 86400) * (0.8 + 0.4 * hash(dayStart, salt(inst.id)))),
    time: nowMs,
  };
}

export function bookAt(inst: (typeof INSTRUMENTS)[number], nowMs: number, depth = 10): OrderBook {
  const q = quoteAt(inst, nowMs);
  const s = salt(inst.id);
  const t = Math.floor(nowMs / 2000);
  const size = (i: number, side: number) =>
    roundToTick(inst.lotSize * (1 + Math.floor(hash(t * 31 + i * 7 + side, s) * 40)) * (inst.lotSize < 1 ? 50 : 3), inst.lotSize);
  const bids = [];
  const asks = [];
  for (let i = 0; i < depth; i++) {
    if (q.ask !== null) asks.push({ price: roundToTick(q.ask + i * inst.tickSize, inst.tickSize), size: size(i, 1) });
    if (q.bid !== null) {
      const p = roundToTick(q.bid - i * inst.tickSize, inst.tickSize);
      if (inst.minPrice === null || p >= inst.minPrice) bids.push({ price: p, size: size(i, 2) });
    }
  }
  return { instrumentId: inst.id, bids, asks, time: nowMs };
}

export function candlesAt(inst: (typeof INSTRUMENTS)[number], interval: keyof typeof INTERVAL_SECONDS, nowMs: number, limit = 300): Candle[] {
  const step = INTERVAL_SECONDS[interval];
  const now = nowMs / 1000;
  const last = Math.floor(now / step) * step;
  const out: Candle[] = [];
  const s = salt(inst.id);
  for (let k = limit - 1; k >= 0; k--) {
    const start = last - k * step;
    const end = Math.min(start + step, now);
    const n = 12;
    const pts: number[] = [];
    for (let j = 0; j <= n; j++) pts.push(priceAt(inst, start + ((end - start) * j) / n));
    out.push({
      time: start,
      open: pts[0],
      high: Math.max(...pts),
      low: Math.min(...pts),
      close: pts[pts.length - 1],
      volume: Math.round(inst.model.volume * (step / 86400) * (0.5 + hash(start, s))),
    });
  }
  return out;
}

/**
 * The Generational Profits Venue Contract (GPVC) v1.
 *
 * One JSON-over-HTTP shape for every venue. The built-in mock speaks it at
 * /api/mock/v1, the app's own JSON API speaks it at /api/v1, and the `gpvc`
 * adapter talks to any server that implements it. Prices are plain JSON
 * numbers and may be zero or negative.
 */
import { z } from "zod";

export const Side = z.enum(["buy", "sell"]);
export const OrderType = z.enum(["market", "limit"]);
export const OrderStatus = z.enum(["open", "filled", "cancelled", "rejected"]);
export const Interval = z.enum(["1m", "5m", "15m", "1h", "1d"]);
export const QuoteKind = z.enum(["price", "yield"]);

export const Instrument = z.object({
  id: z.string(),
  name: z.string(),
  currency: z.string(),
  /** `price`: changes in % (N/A from a base ≤ 0). `yield`: the price is a percent; changes in pp. */
  quoteKind: QuoteKind,
  tickSize: z.number().positive(),
  lotSize: z.number().positive(),
  /**
   * Lowest accepted limit price. null: no floor, so zero and negative prices trade
   * (spreads, some futures). 0: zero is a valid price (options). Positive: a floor.
   */
  minPrice: z.number().nullable(),
  /** Maker/taker fees as fractions; shown in bp. */
  makerFee: z.number(),
  takerFee: z.number(),
});
export type Instrument = z.infer<typeof Instrument>;

export const Quote = z.object({
  instrumentId: z.string(),
  last: z.number().nullable(),
  bid: z.number().nullable(),
  ask: z.number().nullable(),
  /** Reference price for the day's change (previous close). May be zero or negative. */
  prevClose: z.number().nullable(),
  volume: z.number(),
  time: z.number().describe("Unix ms"),
});
export type Quote = z.infer<typeof Quote>;

export const BookLevel = z.object({ price: z.number(), size: z.number() });
export const OrderBook = z.object({
  instrumentId: z.string(),
  bids: z.array(BookLevel),
  asks: z.array(BookLevel),
  time: z.number(),
});
export type OrderBook = z.infer<typeof OrderBook>;

export const Candle = z.object({
  time: z.number().describe("Unix seconds, start of the bar"),
  open: z.number(),
  high: z.number(),
  low: z.number(),
  close: z.number(),
  volume: z.number(),
});
export type Candle = z.infer<typeof Candle>;

export const NewOrder = z
  .object({
    instrumentId: z.string(),
    side: Side,
    type: OrderType,
    quantity: z.number().positive(),
    /** Required for limit orders. Zero and negative prices are valid where the instrument allows them. */
    price: z.number().optional(),
    clientOrderId: z.string().max(64).optional(),
  })
  .refine((o) => o.type === "market" || typeof o.price === "number", { message: "price is required for limit orders", path: ["price"] });
export type NewOrder = z.infer<typeof NewOrder>;

export const Order = z.object({
  id: z.string(),
  clientOrderId: z.string().nullable(),
  instrumentId: z.string(),
  side: Side,
  type: OrderType,
  quantity: z.number(),
  filledQuantity: z.number(),
  price: z.number().nullable(),
  averageFillPrice: z.number().nullable(),
  fee: z.number(),
  status: OrderStatus,
  rejectReason: z.string().nullable(),
  createdAt: z.number(),
  updatedAt: z.number(),
});
export type Order = z.infer<typeof Order>;

export const Position = z.object({
  instrumentId: z.string(),
  quantity: z.number().describe("Signed: negative is short"),
  /** Average entry price; may be zero or negative. null when flat. */
  averagePrice: z.number().nullable(),
  markPrice: z.number().nullable(),
  unrealizedPnl: z.number().nullable(),
  realizedPnl: z.number(),
});
export type Position = z.infer<typeof Position>;

export const Balance = z.object({ currency: z.string(), total: z.number(), available: z.number() });
export type Balance = z.infer<typeof Balance>;

export const ApiError = z.object({ error: z.object({ code: z.string(), message: z.string() }) });

/** What every venue adapter implements. */
export interface Venue {
  readonly id: string;
  readonly name: string;
  listInstruments(): Promise<Instrument[]>;
  getQuote(instrumentId: string): Promise<Quote>;
  getOrderBook(instrumentId: string, depth?: number): Promise<OrderBook>;
  getCandles(instrumentId: string, interval: z.infer<typeof Interval>, limit?: number): Promise<Candle[]>;
  listOrders(filter?: { status?: z.infer<typeof OrderStatus>; instrumentId?: string }): Promise<Order[]>;
  placeOrder(order: NewOrder): Promise<Order>;
  cancelOrder(orderId: string): Promise<Order>;
  listPositions(): Promise<Position[]>;
  listBalances(): Promise<Balance[]>;
}

export class VenueError extends Error {
  constructor(public code: "not_found" | "invalid" | "rejected" | "unauthorized" | "upstream" | "unsupported", message: string, public status = 400) {
    super(message);
  }
}

export const INTERVAL_SECONDS: Record<z.infer<typeof Interval>, number> = { "1m": 60, "5m": 300, "15m": 900, "1h": 3600, "1d": 86400 };

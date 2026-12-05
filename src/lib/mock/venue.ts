/**
 * The mock venue: market data from ./market, orders and positions in memory.
 * Memory is per server instance, so on Vercel a fresh instance starts from the
 * seeded demo account again. That's fine for a demo; real venues keep state.
 */
import { randomUUID } from "node:crypto";
import type { Balance, NewOrder, Order, Position, Venue } from "../contract";
import { VenueError } from "../contract";
import { INSTRUMENTS, bookAt, candlesAt, findInstrument, publicInstrument, quoteAt } from "./market";

interface PosState { quantity: number; averagePrice: number | null; realizedPnl: number }

interface Account {
  orders: Order[];
  positions: Map<string, PosState>;
  cash: Map<string, number>;
}

/** Floating-point cleanup for money and quantities. */
const clean = (n: number) => {
  const v = Number(n.toFixed(10));
  return v === 0 ? 0 : v;
};

function newAccount(): Account {
  return { orders: [], positions: new Map(), cash: new Map([["USD", 100_000], ["KRW", 100_000_000]]) };
}

/**
 * Applies a fill to a position. Works for any sign of price: the average and
 * realised P&L are plain arithmetic, with no division by price.
 */
export function applyFill(p: PosState, side: "buy" | "sell", qty: number, price: number): PosState {
  const signed = side === "buy" ? qty : -qty;
  const q0 = p.quantity;
  const q1 = clean(q0 + signed);
  let avg = p.averagePrice;
  let realized = p.realizedPnl;
  if (q0 === 0 || Math.sign(q0) === Math.sign(signed)) {
    avg = q0 === 0 || avg === null ? price : clean((avg * Math.abs(q0) + price * qty) / (Math.abs(q0) + qty));
  } else {
    const closing = Math.min(Math.abs(q0), qty);
    realized = clean(realized + (price - (avg ?? price)) * closing * Math.sign(q0));
    if (q1 === 0) avg = null;
    else if (Math.sign(q1) !== Math.sign(q0)) avg = price; // flipped: the rest opened at this price
  }
  return { quantity: q1, averagePrice: q1 === 0 ? null : avg, realizedPnl: realized };
}

export class MockVenue implements Venue {
  readonly id = "mock";
  readonly name = "Mock venue";
  private acct: Account;

  constructor(private now: () => number = Date.now, seed = true) {
    this.acct = newAccount();
    if (seed) this.seed();
  }

  private seed() {
    // A long crude position, a zero-priced option and a resting order, so every screen has content.
    this.placeOrderSync({ instrumentId: "CL-F", side: "buy", type: "market", quantity: 10 });
    this.placeOrderSync({ instrumentId: "OTM-CALL", side: "buy", type: "market", quantity: 500 });
    this.placeOrderSync({ instrumentId: "GPX-USD", side: "buy", type: "market", quantity: 2.5 });
    const cal = quoteAt(findInstrument("CAL-SPR")!, this.now());
    this.placeOrderSync({ instrumentId: "CAL-SPR", side: "buy", type: "limit", quantity: 20, price: (cal.bid ?? 0) - 0.5 });
  }

  async listInstruments() {
    return INSTRUMENTS.map(publicInstrument);
  }

  private inst(id: string) {
    const i = findInstrument(id);
    if (!i) throw new VenueError("not_found", `Unknown instrument ${id}`, 404);
    return i;
  }

  async getQuote(id: string) {
    return quoteAt(this.inst(id), this.now());
  }

  async getOrderBook(id: string, depth = 10) {
    return bookAt(this.inst(id), this.now(), Math.min(Math.max(depth, 1), 50));
  }

  async getCandles(id: string, interval: "1m" | "5m" | "15m" | "1h" | "1d", limit = 300) {
    return candlesAt(this.inst(id), interval, this.now(), Math.min(Math.max(limit, 1), 1000));
  }

  /** Fills resting limit orders the market has crossed. */
  private sweep() {
    for (const o of this.acct.orders) {
      if (o.status !== "open" || o.price === null) continue;
      const q = quoteAt(this.inst(o.instrumentId), this.now());
      if (o.side === "buy" && q.ask !== null && q.ask <= o.price) this.fill(o, q.ask);
      else if (o.side === "sell" && q.bid !== null && q.bid >= o.price) this.fill(o, q.bid);
    }
  }

  private fill(o: Order, price: number) {
    const inst = this.inst(o.instrumentId);
    const rate = o.type === "market" ? inst.takerFee : inst.makerFee;
    const notional = price * o.quantity;
    const fee = clean(Math.abs(notional) * rate); // fees on absolute notional: a negative price is still a trade
    const pos = this.acct.positions.get(o.instrumentId) ?? { quantity: 0, averagePrice: null, realizedPnl: 0 };
    this.acct.positions.set(o.instrumentId, applyFill(pos, o.side, o.quantity, price));
    const cash = this.acct.cash.get(inst.currency) ?? 0;
    // Buying at a negative price pays you; selling at one costs you.
    this.acct.cash.set(inst.currency, clean(cash - (o.side === "buy" ? notional : -notional) - fee));
    Object.assign(o, { filledQuantity: o.quantity, averageFillPrice: price, fee, status: "filled", updatedAt: this.now() });
  }

  async listOrders(filter: { status?: Order["status"]; instrumentId?: string } = {}) {
    this.sweep();
    return this.acct.orders
      .filter((o) => (!filter.status || o.status === filter.status) && (!filter.instrumentId || o.instrumentId === filter.instrumentId))
      .slice()
      .sort((a, b) => b.createdAt - a.createdAt);
  }

  private placeOrderSync(n: NewOrder): Order {
    const inst = this.inst(n.instrumentId);
    const t = this.now();
    const order: Order = {
      id: randomUUID(), clientOrderId: n.clientOrderId ?? null, instrumentId: n.instrumentId, side: n.side, type: n.type,
      quantity: n.quantity, filledQuantity: 0, price: n.type === "limit" ? n.price! : null, averageFillPrice: null,
      fee: 0, status: "open", rejectReason: null, createdAt: t, updatedAt: t,
    };
    const reject = (why: string) => Object.assign(order, { status: "rejected", rejectReason: why });
    const steps = n.quantity / inst.lotSize;
    if (Math.abs(steps - Math.round(steps)) > 1e-9) reject(`Quantity must be a multiple of ${inst.lotSize}`);
    else if (n.type === "limit") {
      const p = n.price!;
      const ticks = p / inst.tickSize;
      if (!Number.isFinite(p)) reject("Price must be a number");
      else if (Math.abs(ticks - Math.round(ticks)) > 1e-6) reject(`Price must be a multiple of ${inst.tickSize}`);
      else if (inst.minPrice !== null && p < inst.minPrice) reject(`Price must be at least ${inst.minPrice}`);
    }
    this.acct.orders.push(order);
    if (order.status === "rejected") return order;
    const q = quoteAt(inst, t);
    if (n.type === "market") {
      const px = n.side === "buy" ? q.ask : q.bid;
      if (px === null) reject("No liquidity on the other side");
      else this.fill(order, px);
    } else {
      this.sweep();
    }
    return order;
  }

  async placeOrder(n: NewOrder) {
    return this.placeOrderSync(n);
  }

  async cancelOrder(id: string) {
    this.sweep();
    const o = this.acct.orders.find((x) => x.id === id);
    if (!o) throw new VenueError("not_found", `Unknown order ${id}`, 404);
    if (o.status !== "open") throw new VenueError("rejected", `Order is ${o.status}`, 409);
    Object.assign(o, { status: "cancelled", updatedAt: this.now() });
    return o;
  }

  async listPositions(): Promise<Position[]> {
    this.sweep();
    const out: Position[] = [];
    for (const [id, p] of this.acct.positions) {
      const q = quoteAt(this.inst(id), this.now());
      const mark = q.last;
      out.push({
        instrumentId: id, quantity: p.quantity, averagePrice: p.averagePrice, markPrice: mark,
        unrealizedPnl: p.averagePrice === null || mark === null ? (p.quantity === 0 ? 0 : null) : clean((mark - p.averagePrice) * p.quantity),
        realizedPnl: p.realizedPnl,
      });
    }
    return out;
  }

  async listBalances(): Promise<Balance[]> {
    this.sweep();
    const locked = new Map<string, number>();
    for (const o of this.acct.orders) {
      if (o.status !== "open" || o.side !== "buy" || o.price === null) continue;
      const c = this.inst(o.instrumentId).currency;
      locked.set(c, (locked.get(c) ?? 0) + Math.max(0, o.price * o.quantity)); // a negative-price bid locks nothing
    }
    return [...this.acct.cash].map(([currency, total]) => ({ currency, total, available: clean(total - (locked.get(currency) ?? 0)) }));
  }
}

const g = globalThis as unknown as { __gpMock?: MockVenue };
export function mockVenue(): MockVenue {
  return (g.__gpMock ??= new MockVenue());
}

/**
 * Adapter for the open-source ccxt library (100+ exchanges' order APIs).
 * Order ids are returned as "<symbol>|<exchange id>" because most exchanges
 * need the symbol to cancel.
 */
import type { Balance, Candle, Instrument, NewOrder, Order, OrderBook, Position, Quote, Venue } from "../contract";
import { VenueError } from "../contract";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Ex = any;

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

function mapStatus(s: string | undefined): Order["status"] {
  if (s === "closed") return "filled";
  if (s === "canceled" || s === "cancelled" || s === "expired") return "cancelled";
  if (s === "rejected") return "rejected";
  return "open";
}

export class CcxtVenue implements Venue {
  readonly id = "ccxt";
  readonly name: string;
  private ex: Promise<Ex>;

  constructor(exchangeId: string, creds: { apiKey?: string; secret?: string; password?: string; sandbox?: boolean } = {}) {
    this.name = `ccxt: ${exchangeId}`;
    this.ex = (async () => {
      const ccxt: any = (await import("ccxt")).default ?? (await import("ccxt"));
      const Cls = ccxt[exchangeId];
      if (typeof Cls !== "function") throw new VenueError("invalid", `ccxt has no exchange "${exchangeId}"`, 500);
      const ex = new Cls({ apiKey: creds.apiKey, secret: creds.secret, password: creds.password, enableRateLimit: true });
      if (creds.sandbox) ex.setSandboxMode(true);
      await ex.loadMarkets();
      return ex;
    })();
  }

  private async wrap<T>(f: (ex: Ex) => Promise<T>): Promise<T> {
    try {
      return await f(await this.ex);
    } catch (e: any) {
      if (e instanceof VenueError) throw e;
      const name = e?.constructor?.name ?? "";
      if (name === "BadSymbol") throw new VenueError("not_found", e.message, 404);
      if (name === "AuthenticationError" || name === "PermissionDenied") throw new VenueError("unauthorized", e.message, 401);
      if (name === "NotSupported") throw new VenueError("unsupported", e.message, 501);
      if (name === "InvalidOrder" || name === "InsufficientFunds") throw new VenueError("rejected", e.message, 422);
      throw new VenueError("upstream", e?.message ?? String(e), 502);
    }
  }

  listInstruments(): Promise<Instrument[]> {
    return this.wrap(async (ex) =>
      Object.values(ex.markets as Record<string, any>)
        .filter((m) => m.active !== false)
        .slice(0, 500)
        .map((m) => {
          const tick = num(m.precision?.price);
          const tickSize = tick === null ? 0.01 : ex.precisionMode === 0 || ex.precisionMode === 2 ? 10 ** -tick : tick;
          const lot = num(m.precision?.amount);
          const lotSize = lot === null ? 1e-8 : ex.precisionMode === 0 || ex.precisionMode === 2 ? 10 ** -lot : lot;
          return {
            id: m.symbol, name: m.symbol, currency: m.quote ?? "", quoteKind: "price" as const,
            tickSize: tickSize > 0 ? tickSize : 0.01, lotSize: lotSize > 0 ? lotSize : 1e-8,
            minPrice: num(m.limits?.price?.min),
            makerFee: num(m.maker) ?? 0, takerFee: num(m.taker) ?? 0,
          };
        }),
    );
  }

  getQuote(id: string): Promise<Quote> {
    return this.wrap(async (ex) => {
      const t = await ex.fetchTicker(id);
      return { instrumentId: id, last: num(t.last), bid: num(t.bid), ask: num(t.ask), prevClose: num(t.previousClose) ?? num(t.open), volume: num(t.baseVolume) ?? 0, time: t.timestamp ?? Date.now() };
    });
  }

  getOrderBook(id: string, depth = 10): Promise<OrderBook> {
    return this.wrap(async (ex) => {
      const b = await ex.fetchOrderBook(id, depth);
      const lv = (rows: any[]) => rows.slice(0, depth).map(([price, size]) => ({ price, size }));
      return { instrumentId: id, bids: lv(b.bids), asks: lv(b.asks), time: b.timestamp ?? Date.now() };
    });
  }

  getCandles(id: string, interval: string, limit = 300): Promise<Candle[]> {
    return this.wrap(async (ex) => {
      const rows: number[][] = await ex.fetchOHLCV(id, interval, undefined, limit);
      return rows.map(([t, o, h, l, c, v]) => ({ time: Math.floor(t / 1000), open: o, high: h, low: l, close: c, volume: v ?? 0 }));
    });
  }

  private toOrder(o: any): Order {
    return {
      id: `${o.symbol}|${o.id}`, clientOrderId: o.clientOrderId ?? null, instrumentId: o.symbol, side: o.side, type: o.type === "market" ? "market" : "limit",
      quantity: num(o.amount) ?? 0, filledQuantity: num(o.filled) ?? 0, price: num(o.price), averageFillPrice: num(o.average),
      fee: num(o.fee?.cost) ?? 0, status: mapStatus(o.status), rejectReason: null, createdAt: o.timestamp ?? Date.now(), updatedAt: o.lastUpdateTimestamp ?? o.timestamp ?? Date.now(),
    };
  }

  listOrders(f: { status?: Order["status"]; instrumentId?: string } = {}): Promise<Order[]> {
    return this.wrap(async (ex) => {
      const rows = f.status === "open" ? await ex.fetchOpenOrders(f.instrumentId) : await ex.fetchOrders(f.instrumentId);
      return rows.map((o: any) => this.toOrder(o)).filter((o: Order) => !f.status || o.status === f.status);
    });
  }

  placeOrder(n: NewOrder): Promise<Order> {
    return this.wrap(async (ex) => this.toOrder(await ex.createOrder(n.instrumentId, n.type, n.side, n.quantity, n.type === "limit" ? n.price : undefined, n.clientOrderId ? { clientOrderId: n.clientOrderId } : {})));
  }

  cancelOrder(id: string): Promise<Order> {
    const i = id.lastIndexOf("|");
    if (i < 0) return Promise.reject(new VenueError("invalid", "Order id must be <symbol>|<id>", 400));
    return this.wrap(async (ex) => this.toOrder(await ex.cancelOrder(id.slice(i + 1), id.slice(0, i))));
  }

  listPositions(): Promise<Position[]> {
    return this.wrap(async (ex) => {
      if (!ex.has?.fetchPositions) return [];
      const rows = await ex.fetchPositions();
      return rows.map((p: any) => {
        const size = num(p.contracts) ?? 0;
        return {
          instrumentId: p.symbol, quantity: p.side === "short" ? -size : size, averagePrice: num(p.entryPrice), markPrice: num(p.markPrice),
          unrealizedPnl: num(p.unrealizedPnl), realizedPnl: num(p.realizedPnl) ?? 0,
        };
      });
    });
  }

  listBalances(): Promise<Balance[]> {
    return this.wrap(async (ex) => {
      const b = await ex.fetchBalance();
      return Object.keys(b.total ?? {})
        .filter((c) => num(b.total[c]) !== null)
        .map((c) => ({ currency: c, total: b.total[c], available: num(b.free?.[c]) ?? b.total[c] }));
    });
  }
}

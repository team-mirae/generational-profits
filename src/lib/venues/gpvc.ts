/** Adapter for any server that speaks the GP Venue Contract (see ../contract.ts and /api/v1/openapi.json). */
import { z } from "zod";
import { Balance, Candle, Instrument, NewOrder, Order, OrderBook, Position, Quote, VenueError, type Venue } from "../contract";

export class GpvcVenue implements Venue {
  readonly id = "gpvc";
  readonly name: string;

  constructor(private baseUrl: string, private token?: string, name = "GPVC venue") {
    this.baseUrl = baseUrl.replace(/\/+$/, "");
    this.name = name;
  }

  private async call<T>(schema: z.ZodType<T>, path: string, init: RequestInit = {}): Promise<T> {
    const res = await fetch(this.baseUrl + path, {
      ...init,
      headers: {
        accept: "application/json",
        ...(init.body ? { "content-type": "application/json" } : {}),
        ...(this.token ? { authorization: `Bearer ${this.token}` } : {}),
      },
      cache: "no-store",
    });
    const body = await res.json().catch(() => null);
    if (!res.ok) {
      const msg = body?.error?.message ?? `${res.status} ${res.statusText}`;
      const code = res.status === 404 ? "not_found" : res.status === 401 || res.status === 403 ? "unauthorized" : "upstream";
      throw new VenueError(code, msg, res.status === 404 ? 404 : 502);
    }
    const parsed = schema.safeParse(body);
    if (!parsed.success) throw new VenueError("upstream", `Venue answered outside the contract: ${parsed.error.issues[0]?.message}`, 502);
    return parsed.data;
  }

  listInstruments() { return this.call(z.array(Instrument), "/v1/instruments"); }
  getQuote(id: string) { return this.call(Quote, `/v1/instruments/${encodeURIComponent(id)}/quote`); }
  getOrderBook(id: string, depth = 10) { return this.call(OrderBook, `/v1/instruments/${encodeURIComponent(id)}/book?depth=${depth}`); }
  getCandles(id: string, interval: string, limit = 300) {
    return this.call(z.array(Candle), `/v1/instruments/${encodeURIComponent(id)}/candles?interval=${interval}&limit=${limit}`);
  }
  listOrders(f: { status?: string; instrumentId?: string } = {}) {
    const q = new URLSearchParams();
    if (f.status) q.set("status", f.status);
    if (f.instrumentId) q.set("instrumentId", f.instrumentId);
    return this.call(z.array(Order), `/v1/orders${q.size ? "?" + q : ""}`);
  }
  placeOrder(o: NewOrder) { return this.call(Order, "/v1/orders", { method: "POST", body: JSON.stringify(o) }); }
  cancelOrder(id: string) { return this.call(Order, `/v1/orders/${encodeURIComponent(id)}`, { method: "DELETE" }); }
  listPositions() { return this.call(z.array(Position), "/v1/positions"); }
  listBalances() { return this.call(z.array(Balance), "/v1/balances"); }
}

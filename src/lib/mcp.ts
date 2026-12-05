/** The Generational Profits MCP server: the venue's tools, with the app's number rules applied to display fields. */
import { createMcpHandler } from "mcp-handler";
import { z } from "zod";
import { Interval, NewOrder, OrderStatus, VenueError, type Instrument, type Quote } from "./contract";
import { decimalsOf, formatBp, formatPct, formatPercentLevel, formatPp, formatPrice, formatSigned, relativeChange, relativeSpread, yieldSpread } from "./format";
import { getVenue, venueKind } from "./venues";

const text = (data: unknown) => ({ content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }] });

async function guard<T>(f: () => Promise<T>) {
  try {
    return text(await f());
  } catch (e) {
    const msg = e instanceof VenueError ? `${e.code}: ${e.message}` : e instanceof Error ? e.message : String(e);
    return { content: [{ type: "text" as const, text: msg }], isError: true };
  }
}

/** Human-readable fields next to the raw numbers, so agents quote them the way the UI shows them. */
export function displayQuote(q: Quote, inst: Instrument | undefined) {
  const d = inst ? decimalsOf(inst.tickSize) : 2;
  const yieldQuote = inst?.quoteKind === "yield";
  const change = q.last !== null && q.prevClose !== null ? q.last - q.prevClose : null;
  return {
    last: yieldQuote ? formatPercentLevel(q.last) : formatPrice(q.last, { decimals: d }),
    change: yieldQuote ? formatPp(q.prevClose, q.last) : formatSigned(change, { decimals: d }),
    changePercent: yieldQuote ? "N/A (yield: see change in pp)" : formatPct(relativeChange(q.prevClose, q.last)),
    spread: q.bid !== null && q.ask !== null ? formatPrice(q.ask - q.bid, { decimals: d }) : "N/A",
    spreadBp: formatBp(yieldQuote ? yieldSpread(q.bid, q.ask) : relativeSpread(q.bid, q.ask)),
  };
}

const id = z.string().describe("Instrument id, e.g. CL-F");

export const mcpHandler = createMcpHandler(
  (server) => {
    const v = () => getVenue();
    const inst = async (i: string) => (await v().listInstruments()).find((x) => x.id === i);

    server.registerTool("list_instruments", {
      title: "List instruments",
      description: "Instruments on the connected venue. minPrice null means zero and negative prices trade.",
      inputSchema: z.object({}),
    }, () => guard(() => v().listInstruments()));

    server.registerTool("get_quote", {
      title: "Get quote",
      description: "Latest quote with display strings. Percent change is N/A when the previous close is zero or negative; yields change in pp; spreads are in bp.",
      inputSchema: z.object({ instrumentId: id }),
    }, ({ instrumentId }) => guard(async () => {
      const q = await v().getQuote(instrumentId);
      return { ...q, display: displayQuote(q, await inst(instrumentId)) };
    }));

    server.registerTool("get_order_book", {
      title: "Get order book",
      description: "Bids (best first) and asks (best first).",
      inputSchema: z.object({ instrumentId: id, depth: z.number().int().min(1).max(50).default(10) }),
    }, ({ instrumentId, depth }) => guard(() => v().getOrderBook(instrumentId, depth)));

    server.registerTool("get_candles", {
      title: "Get candles",
      description: "OHLCV candles, oldest first. Times are unix seconds.",
      inputSchema: z.object({ instrumentId: id, interval: Interval.default("5m"), limit: z.number().int().min(1).max(1000).default(100) }),
    }, ({ instrumentId, interval, limit }) => guard(() => v().getCandles(instrumentId, interval, limit)));

    server.registerTool("list_orders", {
      title: "List orders",
      description: "Orders, newest first.",
      inputSchema: z.object({ status: OrderStatus.optional(), instrumentId: z.string().optional() }),
    }, (f) => guard(() => v().listOrders(f)));

    server.registerTool("place_order", {
      title: "Place order",
      description: `Place a market or limit order${venueKind() === "mock" ? " on the mock venue (no real money)" : ". THIS TRADES A REAL VENUE"}. Limit prices may be zero or negative where the instrument's minPrice allows.`,
      inputSchema: NewOrder,
      annotations: { destructiveHint: true, idempotentHint: false },
    }, (o) => guard(() => v().placeOrder(o)));

    server.registerTool("cancel_order", {
      title: "Cancel order",
      description: "Cancel an open order by id.",
      inputSchema: z.object({ orderId: z.string() }),
      annotations: { destructiveHint: true },
    }, ({ orderId }) => guard(() => v().cancelOrder(orderId)));

    server.registerTool("list_positions", {
      title: "List positions",
      description: "Positions with signed quantity (negative is short). Average price may be zero or negative.",
      inputSchema: z.object({}),
    }, () => guard(() => v().listPositions()));

    server.registerTool("list_balances", {
      title: "List balances",
      description: "Cash balances by currency.",
      inputSchema: z.object({}),
    }, () => guard(() => v().listBalances()));
  },
  { serverInfo: { name: "generational-profits", version: "0.1.0" } },
);

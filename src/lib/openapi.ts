import { z } from "zod";
import { ApiError, Balance, Candle, Instrument, Interval, NewOrder, Order, OrderBook, OrderStatus, Position, Quote } from "./contract";

const s = (t: z.ZodType) => z.toJSONSchema(t, { io: "input", unrepresentable: "any" });
const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });
const ok = (schema: object, description = "OK") => ({ description, content: { "application/json": { schema } } });
const err = { description: "Error", content: { "application/json": { schema: ref("Error") } } };
const idParam = { name: "id", in: "path", required: true, schema: { type: "string" } };

/** OpenAPI 3.1 description of the GP Venue Contract, generated from the zod schemas. */
export function openapi(serverUrl: string) {
  return {
    openapi: "3.1.0",
    info: {
      title: "Generational Profits Venue Contract",
      version: "1",
      description:
        "One JSON shape for every venue. Prices are JSON numbers and may be zero or negative. " +
        "Relative changes are undefined from a base of zero or below; clients show N/A. Differences between percentages are in pp; spreads and fees in bp.",
      license: { name: "MIT" },
    },
    servers: [{ url: serverUrl }],
    components: {
      securitySchemes: { bearer: { type: "http", scheme: "bearer", description: "Required when the server trades a real venue." } },
      schemas: {
        Instrument: s(Instrument), Quote: s(Quote), OrderBook: s(OrderBook), Candle: s(Candle), NewOrder: s(NewOrder),
        Order: s(Order), Position: s(Position), Balance: s(Balance), Error: s(ApiError),
      },
    },
    security: [{ bearer: [] }, {}],
    paths: {
      "/v1/instruments": { get: { summary: "List instruments", responses: { 200: ok({ type: "array", items: ref("Instrument") }), default: err } } },
      "/v1/instruments/{id}/quote": { get: { summary: "Latest quote", parameters: [idParam], responses: { 200: ok(ref("Quote")), default: err } } },
      "/v1/instruments/{id}/book": {
        get: { summary: "Order book", parameters: [idParam, { name: "depth", in: "query", schema: { type: "integer", minimum: 1, maximum: 50, default: 10 } }], responses: { 200: ok(ref("OrderBook")), default: err } },
      },
      "/v1/instruments/{id}/candles": {
        get: {
          summary: "OHLCV candles, oldest first",
          parameters: [idParam, { name: "interval", in: "query", schema: s(Interval) }, { name: "limit", in: "query", schema: { type: "integer", minimum: 1, maximum: 1000, default: 300 } }],
          responses: { 200: ok({ type: "array", items: ref("Candle") }), default: err },
        },
      },
      "/v1/orders": {
        get: {
          summary: "List orders, newest first",
          parameters: [{ name: "status", in: "query", schema: s(OrderStatus) }, { name: "instrumentId", in: "query", schema: { type: "string" } }],
          responses: { 200: ok({ type: "array", items: ref("Order") }), default: err },
        },
        post: {
          summary: "Place an order",
          requestBody: { required: true, content: { "application/json": { schema: ref("NewOrder") } } },
          responses: { 201: ok(ref("Order"), "Accepted"), 422: ok(ref("Order"), "Rejected by the venue; see rejectReason"), default: err },
        },
      },
      "/v1/orders/{id}": { delete: { summary: "Cancel an open order", parameters: [idParam], responses: { 200: ok(ref("Order")), default: err } } },
      "/v1/positions": { get: { summary: "Positions", responses: { 200: ok({ type: "array", items: ref("Position") }), default: err } } },
      "/v1/balances": { get: { summary: "Balances", responses: { 200: ok({ type: "array", items: ref("Balance") }), default: err } } },
    },
  };
}

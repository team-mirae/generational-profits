/** Serves the GP Venue Contract over HTTP for any Venue. Shared by /api/v1 and /api/mock/v1. */
import { timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { Interval, NewOrder, OrderStatus, VenueError, type Venue } from "./contract";

const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "cache-control": "no-store", "access-control-allow-origin": "*" } });

export const fail = (code: string, message: string, status: number) => json({ error: { code, message } }, status);

/** Bearer check. Returns null when allowed, or the error response. */
export function checkToken(req: Request, required: boolean): Response | null {
  if (!required) return null;
  const want = process.env.GP_API_TOKEN;
  if (!want) return fail("unauthorized", "This server trades a real venue: set GP_API_TOKEN to enable its API.", 503);
  const got = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  const a = Buffer.from(got);
  const b = Buffer.from(want);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return fail("unauthorized", "Missing or wrong bearer token.", 401);
  return null;
}

export async function serveContract(req: Request, path: string[], venue: () => Venue): Promise<Response> {
  try {
    const v = venue();
    const url = new URL(req.url);
    const [head, id, sub, ...rest] = path;
    const m = req.method;
    if (rest.length) return fail("not_found", "No such route", 404);

    if (head === "instruments" && m === "GET") {
      if (!id) return json(await v.listInstruments());
      if (sub === "quote") return json(await v.getQuote(id));
      if (sub === "book") {
        const depth = z.coerce.number().int().min(1).max(50).catch(10).parse(url.searchParams.get("depth") ?? 10);
        return json(await v.getOrderBook(id, depth));
      }
      if (sub === "candles") {
        const interval = Interval.safeParse(url.searchParams.get("interval") ?? "5m");
        if (!interval.success) return fail("invalid", `interval must be one of ${Interval.options.join(", ")}`, 400);
        const limit = z.coerce.number().int().min(1).max(1000).catch(300).parse(url.searchParams.get("limit") ?? 300);
        return json(await v.getCandles(id, interval.data, limit));
      }
    }
    if (head === "orders") {
      if (!id && m === "GET") {
        const status = OrderStatus.optional().safeParse(url.searchParams.get("status") ?? undefined);
        if (!status.success) return fail("invalid", `status must be one of ${OrderStatus.options.join(", ")}`, 400);
        return json(await v.listOrders({ status: status.data, instrumentId: url.searchParams.get("instrumentId") ?? undefined }));
      }
      if (!id && m === "POST") {
        const body = await req.json().catch(() => undefined);
        const parsed = NewOrder.safeParse(body);
        if (!parsed.success) return fail("invalid", parsed.error.issues.map((i) => `${i.path.join(".") || "body"}: ${i.message}`).join("; "), 400);
        const order = await v.placeOrder(parsed.data);
        return json(order, order.status === "rejected" ? 422 : 201);
      }
      if (id && !sub && m === "DELETE") return json(await v.cancelOrder(id));
    }
    if (head === "positions" && !id && m === "GET") return json(await v.listPositions());
    if (head === "balances" && !id && m === "GET") return json(await v.listBalances());
    return fail("not_found", "No such route", 404);
  } catch (e) {
    if (e instanceof VenueError) return fail(e.code, e.message, e.status);
    return fail("internal", e instanceof Error ? e.message : "Unexpected error", 500);
  }
}

export function preflight() {
  return new Response(null, {
    status: 204,
    headers: {
      "access-control-allow-origin": "*",
      "access-control-allow-methods": "GET, POST, DELETE, OPTIONS",
      "access-control-allow-headers": "authorization, content-type",
    },
  });
}

/**
 * Venue selection. Set GP_VENUE to choose what the app trades against:
 *
 *   mock  (default) the built-in mock market
 *   gpvc  any GP Venue Contract server: GP_GPVC_URL, GP_GPVC_TOKEN
 *   ccxt  an exchange through ccxt: GP_CCXT_EXCHANGE, GP_CCXT_API_KEY,
 *         GP_CCXT_SECRET, GP_CCXT_PASSWORD, GP_CCXT_SANDBOX=1
 */
import type { Venue } from "../contract";
import { mockVenue } from "../mock/venue";
import { CcxtVenue } from "./ccxt";
import { GpvcVenue } from "./gpvc";

let cached: Venue | null = null;

export function venueKind(): "mock" | "gpvc" | "ccxt" {
  const v = process.env.GP_VENUE ?? "mock";
  return v === "gpvc" || v === "ccxt" ? v : "mock";
}

export function getVenue(): Venue {
  if (cached) return cached;
  const kind = venueKind();
  if (kind === "gpvc") {
    const url = process.env.GP_GPVC_URL;
    if (!url) throw new Error("GP_VENUE=gpvc needs GP_GPVC_URL");
    cached = new GpvcVenue(url, process.env.GP_GPVC_TOKEN);
  } else if (kind === "ccxt") {
    const ex = process.env.GP_CCXT_EXCHANGE;
    if (!ex) throw new Error("GP_VENUE=ccxt needs GP_CCXT_EXCHANGE");
    cached = new CcxtVenue(ex, {
      apiKey: process.env.GP_CCXT_API_KEY, secret: process.env.GP_CCXT_SECRET,
      password: process.env.GP_CCXT_PASSWORD, sandbox: process.env.GP_CCXT_SANDBOX === "1",
    });
  } else {
    return mockVenue();
  }
  return cached;
}

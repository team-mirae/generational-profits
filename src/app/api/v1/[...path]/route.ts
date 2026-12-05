import { checkToken, preflight, serveContract } from "@/lib/http";
import { getVenue, venueKind } from "@/lib/venues";

/** The app's own JSON API: the GP Venue Contract over whichever venue GP_VENUE selects. */
async function handle(req: Request, ctx: RouteContext<"/api/v1/[...path]">) {
  const { path } = await ctx.params;
  if (path.length === 1 && path[0] === "meta" && req.method === "GET") {
    return Response.json({ venue: venueKind(), name: safeName(), contract: "gpvc/1", openapi: "/api/v1/openapi.json", mcp: "/api/mcp" });
  }
  const denied = checkToken(req, venueKind() !== "mock");
  if (denied) return denied;
  return serveContract(req, path, getVenue);
}

function safeName() {
  try { return getVenue().name; } catch { return "Misconfigured venue"; }
}

export { handle as GET, handle as POST, handle as DELETE };
export const OPTIONS = preflight;

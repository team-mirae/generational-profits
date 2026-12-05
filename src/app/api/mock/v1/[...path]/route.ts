import { preflight, serveContract } from "@/lib/http";
import { mockVenue } from "@/lib/mock/venue";

/** The built-in mock venue, speaking the GP Venue Contract. Always the mock, whatever GP_VENUE says. */
async function handle(req: Request, ctx: RouteContext<"/api/mock/v1/[...path]">) {
  const { path } = await ctx.params;
  return serveContract(req, path, mockVenue);
}

export { handle as GET, handle as POST, handle as DELETE };
export const OPTIONS = preflight;

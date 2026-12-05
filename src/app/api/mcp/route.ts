import { checkToken } from "@/lib/http";
import { mcpHandler } from "@/lib/mcp";
import { venueKind } from "@/lib/venues";

/** MCP over Streamable HTTP. Open on the mock venue; bearer GP_API_TOKEN on a real one. */
async function handle(req: Request) {
  const denied = checkToken(req, venueKind() !== "mock");
  if (denied) return denied;
  return mcpHandler(req);
}

export { handle as GET, handle as POST, handle as DELETE };

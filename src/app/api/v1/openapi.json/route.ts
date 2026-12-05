import { openapi } from "@/lib/openapi";

export function GET(req: Request) {
  const u = new URL(req.url);
  return Response.json(openapi(`${u.origin}/api`), { headers: { "access-control-allow-origin": "*" } });
}

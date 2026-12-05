import { PageHeader } from "@team-mirae/superpos";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Developers" };

const ORIGIN = "https://generational-profits.teammirae.com";

export default function Page() {
  return (
    <div className="gp-page">
      <PageHeader title="Developers" />
      <div className="gp-doc">
        <p>
          Generational Profits speaks one JSON contract, the <strong>GP Venue Contract</strong>, in three places: its own API at <code>/api/v1</code>,
          the built-in mock venue at <code>/api/mock/v1</code>, and any outside server you point it at. Its MCP server at <code>/api/mcp</code> offers the
          same operations as tools. This demo trades the mock venue, so the API and MCP need no token.
        </p>

        <h2>JSON API</h2>
        <p>OpenAPI 3.1: <a href="/api/v1/openapi.json">/api/v1/openapi.json</a></p>
        <div className="gp-scroll">
          <table>
            <thead><tr><th>Method</th><th>Path</th><th>Returns</th></tr></thead>
            <tbody>
              <tr><td>GET</td><td><code>/api/v1/instruments</code></td><td>Instruments, with tick, lot, price floor and fees</td></tr>
              <tr><td>GET</td><td><code>/api/v1/instruments/:id/quote</code></td><td>Last, bid, ask, previous close</td></tr>
              <tr><td>GET</td><td><code>/api/v1/instruments/:id/book?depth=10</code></td><td>Order book</td></tr>
              <tr><td>GET</td><td><code>/api/v1/instruments/:id/candles?interval=5m&amp;limit=300</code></td><td>OHLCV, oldest first</td></tr>
              <tr><td>GET</td><td><code>/api/v1/orders?status=open</code></td><td>Orders, newest first</td></tr>
              <tr><td>POST</td><td><code>/api/v1/orders</code></td><td>201 with the order, or 422 with <code>rejectReason</code></td></tr>
              <tr><td>DELETE</td><td><code>/api/v1/orders/:id</code></td><td>The cancelled order</td></tr>
              <tr><td>GET</td><td><code>/api/v1/positions</code>, <code>/api/v1/balances</code></td><td>Positions and cash</td></tr>
            </tbody>
          </table>
        </div>
        <pre>{`curl ${ORIGIN}/api/v1/instruments/CL-F/quote

curl -X POST ${ORIGIN}/api/v1/orders \\
  -H 'content-type: application/json' \\
  -d '{"instrumentId":"CL-F","side":"buy","type":"limit","quantity":1,"price":-12.5}'`}</pre>

        <h2>MCP</h2>
        <p>Streamable HTTP at <code>{ORIGIN}/api/mcp</code>. Tools: list_instruments, get_quote, get_order_book, get_candles, list_orders, place_order, cancel_order, list_positions, list_balances.</p>
        <pre>{`claude mcp add --transport http generational-profits ${ORIGIN}/api/mcp`}</pre>

        <h2>Numbers</h2>
        <div className="gp-scroll">
          <table>
            <tbody>
              <tr><td>Zero and negative prices</td><td>Ordinary prices. Instruments say their floor in <code>minPrice</code>; <code>null</code> means none.</td></tr>
              <tr><td>Percent change</td><td>Only from a positive base. From zero or below it is <strong>N/A</strong>, never 0%.</td></tr>
              <tr><td>Yields and other percentages</td><td>Changes in <strong>pp</strong> (percentage points).</td></tr>
              <tr><td>Spreads and fees</td><td>In <strong>bp</strong>. A relative spread with a mid of zero or below is N/A.</td></tr>
              <tr><td>Negative numbers</td><td>Displayed with the minus sign U+2212. The API sends plain JSON numbers.</td></tr>
            </tbody>
          </table>
        </div>

        <h2>Connect a venue</h2>
        <p>Self-hosted, set <code>GP_VENUE</code>:</p>
        <pre>{`# Built-in mock (default)
GP_VENUE=mock

# Any server that speaks the GP Venue Contract
GP_VENUE=gpvc
GP_GPVC_URL=https://venue.example.com
GP_GPVC_TOKEN=...

# An exchange through the open-source ccxt library
GP_VENUE=ccxt
GP_CCXT_EXCHANGE=binance
GP_CCXT_API_KEY=...
GP_CCXT_SECRET=...
GP_CCXT_SANDBOX=1

# Required whenever GP_VENUE is not mock: guards /api/v1 and /api/mcp
GP_API_TOKEN=...`}</pre>
      </div>
    </div>
  );
}

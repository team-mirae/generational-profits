# Generational Profits

A web trading client with its own JSON API and MCP server. Built on [superpos](https://www.npmjs.com/package/@team-mirae/superpos), Mirae Research's UI framework, with charts by [TradingView Lightweight Charts](https://github.com/tradingview/lightweight-charts).

Demo: **https://generational-profits.teammirae.com**. It trades a built-in mock market, so no money moves.

## What it does

- **Trade**: candles, order book, quote stats and an order ticket for market and limit orders.
- **Orders** and **Positions**: open, filled, cancelled and rejected orders; positions, P&L and balances.
- **JSON API** at `/api/v1`, described in OpenAPI 3.1 at `/api/v1/openapi.json`.
- **MCP server** at `/api/mcp` (Streamable HTTP): list_instruments, get_quote, get_order_book, get_candles, list_orders, place_order, cancel_order, list_positions, list_balances.

```sh
claude mcp add --transport http generational-profits https://generational-profits.teammirae.com/api/mcp
```

## Venues

Everything speaks one shape, the **GP Venue Contract** (`src/lib/contract.ts`). The app's API serves it over whichever venue `GP_VENUE` selects:

| `GP_VENUE` | Trades against | Settings |
| --- | --- | --- |
| `mock` (default) | The built-in mock market, also served at `/api/mock/v1` | none |
| `gpvc` | Any server that implements the contract | `GP_GPVC_URL`, `GP_GPVC_TOKEN` |
| `ccxt` | 100+ exchanges through the open-source [ccxt](https://github.com/ccxt/ccxt) library | `GP_CCXT_EXCHANGE`, `GP_CCXT_API_KEY`, `GP_CCXT_SECRET`, `GP_CCXT_PASSWORD`, `GP_CCXT_SANDBOX=1` |

When `GP_VENUE` is not `mock`, `GP_API_TOKEN` is required: `/api/v1` and `/api/mcp` refuse every request without it as a bearer token. In the UI, enter it under Settings › Connection; it stays in that browser.

The mock market's prices are a function of time, so every server instance agrees on quotes and candles. Orders and positions live in memory per instance.

## Numbers

| | |
| --- | --- |
| Zero and negative prices | Ordinary prices. The mock lists a crude contract that trades below zero, a calendar spread that crosses zero and an option that sits at 0.00. Each instrument states its floor in `minPrice` (`null` = none). |
| Percent change | Only from a positive base. From zero or below it shows **N/A**, never 0%. The same goes for return on an entry price of zero or below. |
| Percentages of percentages | Yield changes are in **pp**. |
| Spreads and fees | In **bp**. A relative spread with a mid of zero or below is N/A; yield spreads are a difference and always defined. |
| Minus sign | Displayed as U+2212. The API sends plain JSON numbers. |

All of it lives in `src/lib/format.ts`, with tests beside it.

## Confirmations

There are no modal dialogs. Buy, Sell and Cancel confirm in place (`Buy 1 CL-F at −6.77? [Yes] [No]`). **⌘+click or Ctrl+click skips the confirmation**, and Ctrl works on macOS too. Account and security actions, such as removing the API token, always confirm.

## Develop

```sh
npm install
npm run dev        # http://localhost:3000
npm test           # vitest
npm run typecheck
npm run lint       # includes superpos's rules
```

Requires Node 22 or later.

## Licence

MIT © Mirae Research. The superpos package and the Mirae Research marks are covered by their own terms.

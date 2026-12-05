"use client";
import { InlineNotice, PageHeader, ScrollRow, Segmented, UrlSegmented, codecs, useUrlParam, Field, type Rule } from "@team-mirae/superpos";
import { useMemo, useState } from "react";
import { ConfirmTrade } from "@/components/ConfirmTrade";
import { Change, FeeBp, Px, SpreadBp } from "@/components/Figures";
import { PriceChart } from "@/components/PriceChart";
import { api, usePoll } from "@/lib/client";
import type { Candle, Instrument, Order, OrderBook, Quote } from "@/lib/contract";
import { NA, decimalsOf, formatBp, formatPercentLevel, formatPrice, parseNumber } from "@/lib/format";

const INTERVALS = ["1m", "5m", "15m", "1h", "1d"] as const;

function InstrumentTile({ inst, active, onPick }: { inst: Instrument; active: boolean; onPick: () => void }) {
  const { data: q } = usePoll<Quote>(`/instruments/${encodeURIComponent(inst.id)}/quote`, 3000);
  return (
    <button type="button" className="gp-inst" aria-current={active ? "true" : undefined} onClick={onPick}>
      <span className="gp-inst-id">{inst.id}</span>
      <span className="gp-inst-px"><Px value={q?.last} inst={inst} /></span>
      <span style={{ fontSize: 12 }}><Change q={q} inst={inst} /></span>
    </button>
  );
}

function Book({ book, inst, q, onPrice }: { book: OrderBook | null; inst: Instrument; q: Quote | null; onPrice: (p: number) => void }) {
  const asks = (book?.asks ?? []).slice(0, 8).reverse();
  const bids = (book?.bids ?? []).slice(0, 8);
  const max = Math.max(1, ...asks.map((l) => l.size), ...bids.map((l) => l.size));
  const d = decimalsOf(inst.tickSize);
  const row = (l: { price: number; size: number }, side: "ask" | "bid") => (
    <tr key={side + l.price}>
      <td>
        <button type="button" className={side === "ask" ? "down" : "up"} onClick={() => onPrice(l.price)} title="Use this price">
          <Px value={l.price} inst={inst} />
        </button>
      </td>
      <td>
        <span className="bar" style={{ width: `${(l.size / max) * 100}%`, background: side === "ask" ? "var(--gp-down)" : "var(--gp-up)" }} />
        {l.size.toLocaleString("en-US", { maximumFractionDigits: 8 })}
      </td>
    </tr>
  );
  const spread = q && q.bid !== null && q.ask !== null ? q.ask - q.bid : null;
  return (
    <table className="gp-book" aria-label={`${inst.id} order book`}>
      <thead>
        <tr><th className="label" style={{ textAlign: "left" }}>Price</th><th className="label" style={{ textAlign: "right" }}>Size</th></tr>
      </thead>
      <tbody>
        {asks.map((l) => row(l, "ask"))}
        <tr className="mid">
          <td><strong><Px value={q?.last} inst={inst} /></strong></td>
          <td className="subtle">Spread {formatPrice(spread, { decimals: d })}</td>
        </tr>
        {bids.map((l) => row(l, "bid"))}
        {!bids.length && <tr><td colSpan={2} className="subtle">No bids</td></tr>}
      </tbody>
    </table>
  );
}

function Ticket({ inst, q, price, setPrice }: { inst: Instrument; q: Quote | null; price: string; setPrice: (s: string) => void }) {
  const [type, setType] = useState<"limit" | "market">("limit");
  const [qty, setQty] = useState(String(inst.lotSize >= 1 ? 1 : inst.lotSize * 1000));
  const [result, setResult] = useState<{ tone: "success" | "error" | "info"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const d = decimalsOf(inst.tickSize);

  const onGrid = (v: number, step: number) => Math.abs(v / step - Math.round(v / step)) < 1e-6;
  const priceRules: Rule[] = [
    { label: "a number", test: (s) => parseNumber(s) !== null },
    { label: `a multiple of ${inst.tickSize}`, test: (s) => { const n = parseNumber(s); return n !== null && onGrid(n, inst.tickSize); } },
    ...(inst.minPrice !== null
      ? [{
          // Name the floor exactly: "0 or more" where zero trades, "at least 10" where it doesn't.
          label: inst.minPrice === 0 ? "0 or more" : `at least ${formatPrice(inst.minPrice, { decimals: d })}`,
          test: (s: string) => { const n = parseNumber(s); return n !== null && n >= inst.minPrice!; },
        }]
      : []),
  ];
  const qtyRules: Rule[] = [
    { label: "more than 0", test: (s) => { const n = parseNumber(s); return n !== null && n > 0; } },
    { label: `a multiple of ${inst.lotSize}`, test: (s) => { const n = parseNumber(s); return n !== null && onGrid(n, inst.lotSize); } },
  ];
  const p = parseNumber(price);
  const n = parseNumber(qty);
  const valid = qtyRules.every((r) => r.test(qty)) && (type === "market" || priceRules.every((r) => r.test(price)));

  const estPx = (side: "buy" | "sell") => (type === "limit" ? p : side === "buy" ? q?.ask ?? null : q?.bid ?? null);
  const notional = (side: "buy" | "sell") => { const e = estPx(side); return e !== null && n !== null ? e * n : null; };
  const rate = type === "market" ? inst.takerFee : inst.makerFee;
  const pxText = (v: number | null) => (inst.quoteKind === "yield" ? formatPercentLevel(v) : formatPrice(v, { decimals: d }));

  const submit = async (side: "buy" | "sell") => {
    if (!valid || n === null) return;
    setBusy(true);
    try {
      const o = await api<Order>("/orders", { method: "POST", body: JSON.stringify({ instrumentId: inst.id, side, type, quantity: n, ...(type === "limit" ? { price: p } : {}) }) });
      if (o.status === "rejected") setResult({ tone: "error", text: `Rejected: ${o.rejectReason}` });
      else if (o.status === "filled") setResult({ tone: "success", text: `${side === "buy" ? "Bought" : "Sold"} ${o.quantity} ${inst.id} at ${pxText(o.averageFillPrice)}. Fee ${formatPrice(o.fee, { decimals: 2 })} ${inst.currency}.` });
      else setResult({ tone: "info", text: `${side === "buy" ? "Buy" : "Sell"} ${o.quantity} ${inst.id} at ${pxText(o.price)} is open.` });
    } catch (e) {
      setResult({ tone: "error", text: `Couldn't place the order: ${e instanceof Error ? e.message : e}` });
    } finally {
      setBusy(false);
    }
  };

  const question = (side: "buy" | "sell") =>
    `${side === "buy" ? "Buy" : "Sell"} ${qty} ${inst.id} ${type === "market" ? "at market" : `at ${pxText(p)}`}?`;

  return (
    <div className="gp-panel gp-ticket-panel">
      <h2>Order</h2>
      <Segmented label="Type" options={[{ value: "limit", label: "Limit" }, { value: "market", label: "Market" }]} value={type} onChange={setType} />
      {type === "limit" && (
        <Field
          label={`Price (${inst.quoteKind === "yield" ? "%" : inst.currency})`}
          value={price}
          onChange={setPrice}
          rules={priceRules}
          inputMode="decimal"
          hint={inst.minPrice === null ? "Zero and negative prices trade on this instrument." : undefined}
        />
      )}
      <Field label="Quantity" value={qty} onChange={setQty} rules={qtyRules} inputMode="decimal" />
      <dl className="gp-kv">
        <dt>Est. notional (buy)</dt><dd className="num">{formatPrice(notional("buy"), { decimals: 2 })}</dd>
        <dt>Est. notional (sell)</dt><dd className="num">{formatPrice(notional("sell"), { decimals: 2 })}</dd>
        <dt>{type === "market" ? "Taker" : "Maker"} fee</dt><dd className="num">{formatBp(rate)}</dd>
      </dl>
      <div className="gp-sides">
        <ConfirmTrade label="Buy" side="buy" question={question("buy")} onConfirm={() => submit("buy")} disabled={!valid || busy} />
        <ConfirmTrade label="Sell" side="sell" question={question("sell")} onConfirm={() => submit("sell")} disabled={!valid || busy} />
      </div>
      <p className="gp-hint"><kbd>⌘</kbd> or <kbd>Ctrl</kbd>+click places the order without the confirmation step.</p>
      {result && <InlineNotice tone={result.tone} onDismiss={() => setResult(null)}>{result.text}</InlineNotice>}
    </div>
  );
}

export function TradeView() {
  const { data: instruments, error: instErr } = usePoll<Instrument[]>("/instruments", 0);
  const [sel, setSel] = useUrlParam("i", codecs.string, "CL-F");
  const [interval] = useUrlParam("iv", codecs.oneOf(INTERVALS), "5m");
  const inst = useMemo(() => instruments?.find((i) => i.id === sel) ?? instruments?.[0], [instruments, sel]);
  const enc = inst ? encodeURIComponent(inst.id) : null;
  const { data: q } = usePoll<Quote>(enc && `/instruments/${enc}/quote`, 2000);
  const { data: book } = usePoll<OrderBook>(enc && `/instruments/${enc}/book?depth=10`, 2000);
  const { data: candles } = usePoll<Candle[]>(enc && `/instruments/${enc}/candles?interval=${interval}&limit=300`, 5000);
  const [prices, setPrices] = useState<Record<string, string>>({});
  // Seed the limit price once per instrument from the first quote, then leave it alone:
  // a price that drifts under the trader would change what they are confirming.
  if (inst && q && q.instrumentId === inst.id && prices[inst.id] === undefined && q.last !== null) {
    setPrices((m) => ({ ...m, [inst.id]: String(q.last) }));
  }
  const price = inst ? prices[inst.id] ?? "" : "";
  const setPrice = (s: string) => inst && setPrices((m) => ({ ...m, [inst.id]: s }));
  const d = inst ? decimalsOf(inst.tickSize) : 2;

  return (
    <div className="gp-page">
      <PageHeader title="Trade" />
      {instErr && <InlineNotice tone="error">Couldn&apos;t load instruments: {instErr}</InlineNotice>}
      <ScrollRow label="Instruments">
        <div className="gp-instruments">
          {(instruments ?? []).map((i) => <InstrumentTile key={i.id} inst={i} active={i.id === inst?.id} onPick={() => setSel(i.id)} />)}
        </div>
      </ScrollRow>
      {inst && (
        <div className="gp-grid">
          <div className="gp-panel">
            <div className="gp-head">
              <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                <span className="label">{inst.name}</span>
                <span className="gp-last"><Px value={q?.last} inst={inst} /></span>
              </div>
              <div style={{ fontSize: 16 }}><Change q={q} inst={inst} /></div>
            </div>
            <div className="gp-stats">
              <div className="gp-stat"><span className="label">Bid</span><span className="v"><Px value={q?.bid} inst={inst} /></span></div>
              <div className="gp-stat"><span className="label">Ask</span><span className="v"><Px value={q?.ask} inst={inst} /></span></div>
              <div className="gp-stat"><span className="label">Spread</span><span className="v"><SpreadBp q={q} inst={inst} /></span></div>
              <div className="gp-stat"><span className="label">Prev. close</span><span className="v"><Px value={q?.prevClose} inst={inst} /></span></div>
              <div className="gp-stat"><span className="label">Volume</span><span className="v num">{q ? q.volume.toLocaleString("en-US") : NA}</span></div>
              <div className="gp-stat"><span className="label">Maker / taker</span><span className="v"><FeeBp rate={inst.makerFee} /> / <FeeBp rate={inst.takerFee} /></span></div>
              <div className="gp-stat"><span className="label">Price floor</span><span className="v num">{inst.minPrice === null ? "None" : formatPrice(inst.minPrice, { decimals: d })}</span></div>
            </div>
            <UrlSegmented label="Interval" param="iv" defaultValue="5m" options={INTERVALS.map((v) => ({ value: v, label: v })) as never} />
            <PriceChart candles={candles} inst={inst} />
          </div>
          <div className="gp-panel gp-book-panel">
            <h2>Order book</h2>
            <Book book={book} inst={inst} q={q} onPrice={(p) => setPrice(String(p))} />
          </div>
          <Ticket key={inst.id} inst={inst} q={q} price={price} setPrice={setPrice} />
        </div>
      )}
    </div>
  );
}

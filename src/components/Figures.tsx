"use client";
/** Coloured figures. Every value goes through lib/format, so zero, negatives and N/A are handled in one place. */
import type { Instrument, Quote } from "@/lib/contract";
import {
  NA, decimalsOf, direction, formatBp, formatPct, formatPercentLevel, formatPp, formatPrice, formatSigned, relativeChange, relativeSpread, yieldSpread,
} from "@/lib/format";

export function Px({ value, inst }: { value: number | null | undefined; inst?: Instrument }) {
  const text = inst?.quoteKind === "yield" ? formatPercentLevel(value) : formatPrice(value, { decimals: inst ? decimalsOf(inst.tickSize) : 2 });
  return <span className={`num${text === NA ? " na" : ""}`}>{text}</span>;
}

export function Signed({ value, decimals = 2, suffix = "" }: { value: number | null | undefined; decimals?: number; suffix?: string }) {
  const text = formatSigned(value, { decimals });
  return <span className={`num ${text === NA ? "na" : direction(value, decimals)}`}>{text === NA ? NA : text + suffix}</span>;
}

/** The day's change: price units plus %, or pp for yields. Percent is N/A from a base ≤ 0. */
export function quoteChange(q: Quote | null, inst: Instrument | undefined) {
  const d = inst ? decimalsOf(inst.tickSize) : 2;
  const change = q && q.last !== null && q.prevClose !== null ? q.last - q.prevClose : null;
  const dir = direction(change, d);
  if (inst?.quoteKind === "yield") {
    return { dir, abs: formatPp(q?.prevClose, q?.last, { decimals: 3 }), rel: null as string | null };
  }
  return { dir, abs: formatSigned(change, { decimals: d }), rel: formatPct(relativeChange(q?.prevClose, q?.last)) };
}

export function Change({ q, inst }: { q: Quote | null; inst?: Instrument }) {
  const c = quoteChange(q, inst);
  const cls = (t: string) => `num ${t === NA ? "na" : c.dir}`;
  return (
    <span style={{ display: "inline-flex", gap: 8 }}>
      <span className={cls(c.abs)}>{c.abs}</span>
      {c.rel !== null && <span className={cls(c.rel)} title={c.rel === NA ? "No percent change from a previous close of zero or below" : undefined}>({c.rel})</span>}
    </span>
  );
}

export function SpreadBp({ q, inst }: { q: Quote | null; inst?: Instrument }) {
  const text = formatBp(inst?.quoteKind === "yield" ? yieldSpread(q?.bid, q?.ask) : relativeSpread(q?.bid, q?.ask));
  return <span className={`num${text === NA ? " na" : ""}`} title={text === NA ? "No relative spread when the mid is zero or below" : undefined}>{text}</span>;
}

export function FeeBp({ rate }: { rate: number }) {
  return <span className="num">{formatBp(rate, { decimals: 1 })}</span>;
}

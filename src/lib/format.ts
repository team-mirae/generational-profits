/**
 * Number display rules for Generational Profits.
 *
 * - Zero and negative prices are ordinary prices. Nothing here treats 0 as
 *   "missing": only `null`, `undefined` and non-finite numbers are missing.
 * - A ratio that has no meaning is shown as "N/A", never as "0%" or "0 bp".
 *   A relative change needs a positive base: from 0 it divides by zero, and
 *   from a negative base the sign of the result no longer says up or down.
 * - Differences between two percentages are percentage points: "pp".
 * - Spreads, fees and slippage are basis points: "bp", never "0.01%".
 * - Negative numbers use the true minus sign (U+2212) so columns line up.
 */

export const NA = "N/A";
export const MINUS = "−";

export type Maybe = number | null | undefined;

export function isNum(v: Maybe): v is number {
  return typeof v === "number" && Number.isFinite(v);
}

function fixed(abs: number, decimals: number, locale: string): string {
  return abs.toLocaleString(locale, { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}

/** Rounds first, so -0.001 at 2 decimals is "0.00", not "−0.00". */
function signOf(value: number, decimals: number): -1 | 0 | 1 {
  const r = Math.round(Math.abs(value) * 10 ** decimals);
  if (r === 0) return 0;
  return value < 0 ? -1 : 1;
}

export interface NumOpts {
  decimals?: number;
  locale?: string;
}

/** A price or amount. 0 → "0.00", −37.63 → "−37.63", null → "N/A". */
export function formatPrice(value: Maybe, { decimals = 2, locale = "en-US" }: NumOpts = {}): string {
  if (!isNum(value)) return NA;
  const s = signOf(value, decimals);
  const body = fixed(Math.abs(value), decimals, locale);
  return s < 0 ? MINUS + body : body;
}

/** A change, always signed: "+1.20", "−0.50", and "0.00" for no change. */
export function formatSigned(value: Maybe, { decimals = 2, locale = "en-US" }: NumOpts = {}): string {
  if (!isNum(value)) return NA;
  const s = signOf(value, decimals);
  const body = fixed(Math.abs(value), decimals, locale);
  return s === 0 ? body : (s < 0 ? MINUS : "+") + body;
}

/**
 * Relative change from `from` to `to` as a fraction (0.0168 = +1.68%).
 * null when it has no meaning: a missing value, or a base that is zero or negative.
 */
export function relativeChange(from: Maybe, to: Maybe): number | null {
  if (!isNum(from) || !isNum(to) || from <= 0) return null;
  return (to - from) / from;
}

/** A fraction as a signed percentage: 0.0168 → "+1.68%", null → "N/A". */
export function formatPct(ratio: Maybe, { decimals = 2, locale = "en-US" }: NumOpts = {}): string {
  if (!isNum(ratio)) return NA;
  return formatSigned(ratio * 100, { decimals, locale }) + "%";
}

/** A level that is itself a percentage (a yield, a margin ratio): 3.215 → "3.215%". */
export function formatPercentLevel(percent: Maybe, opts: NumOpts = {}): string {
  if (!isNum(percent)) return NA;
  return formatPrice(percent, { decimals: 3, ...opts }) + "%";
}

/** The difference between two percentages, in percentage points: 3.25 − 3.00 → "+0.25 pp". */
export function formatPp(fromPercent: Maybe, toPercent: Maybe, { decimals = 2, locale = "en-US" }: NumOpts = {}): string {
  if (!isNum(fromPercent) || !isNum(toPercent)) return NA;
  return formatSigned(toPercent - fromPercent, { decimals, locale }) + " pp";
}

/** A fraction in basis points: 0.00125 → "12.5 bp", null → "N/A". */
export function formatBp(ratio: Maybe, { decimals = 1, locale = "en-US" }: NumOpts = {}): string {
  if (!isNum(ratio)) return NA;
  return formatPrice(ratio * 10_000, { decimals, locale }) + " bp";
}

/**
 * Bid/ask spread relative to the mid, as a fraction for `formatBp`.
 * null when the mid is zero or negative: a relative spread has no meaning there.
 * The absolute spread (`ask − bid`) is always meaningful; show it beside this.
 */
export function relativeSpread(bid: Maybe, ask: Maybe): number | null {
  if (!isNum(bid) || !isNum(ask)) return null;
  const mid = (bid + ask) / 2;
  if (mid <= 0) return null;
  return (ask - bid) / mid;
}

/**
 * Bid/ask spread of a quote that is itself a percentage (a yield), as a fraction
 * for `formatBp`: 2.740% / 2.742% → 0.00002 → "0.2 bp". Defined at any level,
 * zero and negative yields included, because it is a difference, not a ratio.
 */
export function yieldSpread(bidPercent: Maybe, askPercent: Maybe): number | null {
  if (!isNum(bidPercent) || !isNum(askPercent)) return null;
  return (askPercent - bidPercent) / 100;
}

/** Up, down or flat, for colouring. Exactly-equal (after rounding) is flat. */
export function direction(change: Maybe, decimals = 8): "up" | "down" | "flat" {
  if (!isNum(change)) return "flat";
  const s = signOf(change, decimals);
  return s > 0 ? "up" : s < 0 ? "down" : "flat";
}

/**
 * Parses a typed number. Accepts "-", "−" (U+2212), thousands commas and a
 * leading "+". "0", "0.00" and "-0" are valid (0). Empty or junk → null.
 */
export function parseNumber(text: string): number | null {
  const t = text.trim().replace(/−/g, "-").replace(/,/g, "");
  if (!/^[+-]?(\d+\.?\d*|\.\d+)$/.test(t)) return null;
  const n = Number(t);
  if (!Number.isFinite(n)) return null;
  return n === 0 ? 0 : n; // normalise -0
}

/** Decimal places of a tick size: 0.01 → 2, 1 → 0, 0.0005 → 4. */
export function decimalsOf(tick: number): number {
  if (!(tick > 0)) return 2;
  const s = tick.toString();
  if (s.includes("e-")) return Number(s.split("e-")[1]);
  const i = s.indexOf(".");
  return i < 0 ? 0 : s.length - i - 1;
}

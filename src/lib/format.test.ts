import { describe, expect, it } from "vitest";
import {
  NA, decimalsOf, direction, formatBp, formatPct, formatPp, formatPercentLevel, formatPrice, formatSigned,
  parseNumber, relativeChange, relativeSpread, yieldSpread,
} from "./format";

const M = "−";

describe("formatPrice", () => {
  it("shows zero as a price, not as missing", () => {
    expect(formatPrice(0)).toBe("0.00");
    expect(formatPrice(-0)).toBe("0.00");
    expect(formatPrice(0, { decimals: 0 })).toBe("0");
  });
  it("shows negative prices with a true minus", () => {
    expect(formatPrice(-37.63)).toBe(`${M}37.63`);
    expect(formatPrice(-1234.5)).toBe(`${M}1,234.50`);
  });
  it("does not print a minus on values that round to zero", () => {
    expect(formatPrice(-0.001)).toBe("0.00");
  });
  it("shows missing values as N/A", () => {
    expect(formatPrice(null)).toBe(NA);
    expect(formatPrice(undefined)).toBe(NA);
    expect(formatPrice(NaN)).toBe(NA);
    expect(formatPrice(Infinity)).toBe(NA);
  });
});

describe("formatSigned", () => {
  it("signs changes and leaves zero unsigned", () => {
    expect(formatSigned(1.2)).toBe("+1.20");
    expect(formatSigned(-0.5)).toBe(`${M}0.50`);
    expect(formatSigned(0)).toBe("0.00");
    expect(formatSigned(-0.004)).toBe("0.00");
  });
});

describe("relativeChange and formatPct", () => {
  it("works from a positive base", () => {
    expect(formatPct(relativeChange(100, 101.68))).toBe("+1.68%");
    expect(formatPct(relativeChange(100, 0))).toBe(`${M}100.00%`);
    expect(formatPct(relativeChange(100, -20))).toBe(`${M}120.00%`);
    expect(formatPct(relativeChange(50, 50))).toBe("0.00%");
  });
  it("is N/A from a zero base, never 0% or Infinity", () => {
    expect(relativeChange(0, 5)).toBeNull();
    expect(relativeChange(0, 0)).toBeNull();
    expect(formatPct(relativeChange(0, 5))).toBe(NA);
    expect(formatPct(relativeChange(0, 0))).toBe(NA);
  });
  it("is N/A from a negative base", () => {
    expect(formatPct(relativeChange(-37.63, 10))).toBe(NA);
    expect(formatPct(relativeChange(-10, -5))).toBe(NA);
  });
  it("is N/A when either side is missing", () => {
    expect(formatPct(relativeChange(null, 5))).toBe(NA);
    expect(formatPct(relativeChange(5, undefined))).toBe(NA);
  });
});

describe("formatPp", () => {
  it("uses pp for differences between percentages", () => {
    expect(formatPp(3.0, 3.25)).toBe("+0.25 pp");
    expect(formatPp(3.25, 3.0)).toBe(`${M}0.25 pp`);
    expect(formatPp(0, 0)).toBe("0.00 pp");
    expect(formatPp(-0.1, 0.1)).toBe("+0.20 pp");
    expect(formatPp(null, 1)).toBe(NA);
  });
  it("never writes %p", () => {
    expect(formatPp(1, 2)).not.toContain("%p");
  });
});

describe("formatBp", () => {
  it("uses bp, not %", () => {
    expect(formatBp(0.00125)).toBe("12.5 bp");
    expect(formatBp(0)).toBe("0.0 bp");
    expect(formatBp(0.0001)).not.toContain("%");
    expect(formatBp(null)).toBe(NA);
  });
});

describe("relativeSpread", () => {
  it("is defined for a positive mid", () => {
    expect(formatBp(relativeSpread(99.95, 100.05))).toBe("10.0 bp");
  });
  it("is N/A for a zero or negative mid", () => {
    expect(relativeSpread(-0.01, 0.01)).toBeNull();
    expect(relativeSpread(0, 0)).toBeNull();
    expect(relativeSpread(-38, -37)).toBeNull();
  });
});

describe("yieldSpread", () => {
  it("is a difference in bp at any yield level", () => {
    expect(formatBp(yieldSpread(2.74, 2.742))).toBe("0.2\u00a0bp");
    expect(formatBp(yieldSpread(-0.01, 0.01))).toBe("2.0\u00a0bp");
    expect(formatBp(yieldSpread(null, 1))).toBe(NA);
  });
});

describe("formatPercentLevel", () => {
  it("formats yields, including zero and negative yields", () => {
    expect(formatPercentLevel(3.215)).toBe("3.215%");
    expect(formatPercentLevel(0)).toBe("0.000%");
    expect(formatPercentLevel(-0.25)).toBe(`${M}0.250%`);
  });
});

describe("direction", () => {
  it("treats zero as flat and negatives as down", () => {
    expect(direction(0)).toBe("flat");
    expect(direction(-0)).toBe("flat");
    expect(direction(-0.01)).toBe("down");
    expect(direction(0.01)).toBe("up");
    expect(direction(null)).toBe("flat");
  });
});

describe("parseNumber", () => {
  it("accepts zero and negatives in every common spelling", () => {
    expect(parseNumber("0")).toBe(0);
    expect(parseNumber("0.00")).toBe(0);
    expect(Object.is(parseNumber("-0"), 0)).toBe(true);
    expect(parseNumber("-37.63")).toBe(-37.63);
    expect(parseNumber(`${M}37.63`)).toBe(-37.63);
    expect(parseNumber("+1,234.5")).toBe(1234.5);
    expect(parseNumber(".5")).toBe(0.5);
  });
  it("rejects empty and junk input", () => {
    expect(parseNumber("")).toBeNull();
    expect(parseNumber("-")).toBeNull();
    expect(parseNumber("1e5")).toBeNull();
    expect(parseNumber("abc")).toBeNull();
  });
});

describe("decimalsOf", () => {
  it("reads tick sizes", () => {
    expect(decimalsOf(0.01)).toBe(2);
    expect(decimalsOf(1)).toBe(0);
    expect(decimalsOf(0.0005)).toBe(4);
    expect(decimalsOf(1e-7)).toBe(7);
  });
});

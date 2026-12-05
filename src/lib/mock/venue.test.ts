import { describe, expect, it } from "vitest";
import { INSTRUMENTS, bookAt, candlesAt, priceAt, quoteAt, roundToTick } from "./market";
import { MockVenue, applyFill } from "./venue";

const at = (iso: string) => () => Date.parse(iso);

describe("mock market", () => {
  it("is deterministic in time", () => {
    const i = INSTRUMENTS[0];
    expect(priceAt(i, 1_800_000_000)).toBe(priceAt(i, 1_800_000_000));
  });
  it("produces negative prices for CL-F and zero for OTM-CALL somewhere in a week", () => {
    const cl = INSTRUMENTS.find((x) => x.id === "CL-F")!;
    const opt = INSTRUMENTS.find((x) => x.id === "OTM-CALL")!;
    const t0 = 1_800_000_000;
    const week = Array.from({ length: 7 * 24 * 12 }, (_, k) => t0 + k * 300);
    expect(week.some((t) => priceAt(cl, t) < 0)).toBe(true);
    expect(week.some((t) => priceAt(opt, t) === 0)).toBe(true);
    expect(week.every((t) => priceAt(opt, t) >= 0)).toBe(true);
    expect(week.every((t) => !Object.is(priceAt(opt, t), -0))).toBe(true);
  });
  it("keeps books ordered and inside the instrument's floor", () => {
    for (const i of INSTRUMENTS) {
      const b = bookAt(i, 1_800_000_000_000);
      for (let k = 1; k < b.asks.length; k++) expect(b.asks[k].price).toBeGreaterThan(b.asks[k - 1].price);
      for (let k = 1; k < b.bids.length; k++) expect(b.bids[k].price).toBeLessThan(b.bids[k - 1].price);
      if (i.minPrice !== null) for (const l of b.bids) expect(l.price).toBeGreaterThanOrEqual(i.minPrice);
      const q = quoteAt(i, 1_800_000_000_000);
      if (q.bid !== null && q.ask !== null) expect(q.bid).toBeLessThanOrEqual(q.ask);
    }
  });
  it("candles have high ≥ open, close ≥ low", () => {
    for (const c of candlesAt(INSTRUMENTS[2], "5m", 1_800_000_000_000, 200)) {
      expect(c.high).toBeGreaterThanOrEqual(Math.max(c.open, c.close));
      expect(c.low).toBeLessThanOrEqual(Math.min(c.open, c.close));
    }
  });
  it("rounds to tick without -0", () => {
    expect(Object.is(roundToTick(-0.001, 0.01), 0)).toBe(true);
    expect(roundToTick(-37.634, 0.01)).toBe(-37.63);
  });
});

describe("applyFill", () => {
  const flat = { quantity: 0, averagePrice: null, realizedPnl: 0 };
  it("averages negative entry prices", () => {
    const a = applyFill(flat, "buy", 10, -20);
    const b = applyFill(a, "buy", 10, -10);
    expect(b).toEqual({ quantity: 20, averagePrice: -15, realizedPnl: 0 });
  });
  it("realises P&L across zero", () => {
    const a = applyFill(flat, "buy", 10, -20);
    const b = applyFill(a, "sell", 10, 5);
    expect(b).toEqual({ quantity: 0, averagePrice: null, realizedPnl: 250 });
  });
  it("handles a zero entry price", () => {
    const a = applyFill(flat, "buy", 100, 0);
    expect(a.averagePrice).toBe(0);
    const b = applyFill(a, "sell", 100, 0.05);
    expect(b.realizedPnl).toBe(5);
  });
  it("flips a position and resets the average", () => {
    const a = applyFill(flat, "buy", 5, 10);
    const b = applyFill(a, "sell", 8, 12);
    expect(b).toEqual({ quantity: -3, averagePrice: 12, realizedPnl: 10 });
  });
});

describe("MockVenue orders", () => {
  it("accepts zero and negative limit prices where the instrument allows them", async () => {
    const v = new MockVenue(at("2027-01-04T03:00:00Z"), false);
    const neg = await v.placeOrder({ instrumentId: "CL-F", side: "buy", type: "limit", quantity: 1, price: -40 });
    expect(neg.status).not.toBe("rejected");
    const zero = await v.placeOrder({ instrumentId: "OTM-CALL", side: "buy", type: "limit", quantity: 1, price: 0 });
    expect(zero.status).not.toBe("rejected");
    const zeroSpread = await v.placeOrder({ instrumentId: "CAL-SPR", side: "sell", type: "limit", quantity: 1, price: 0 });
    expect(zeroSpread.status).not.toBe("rejected");
  });
  it("rejects prices under the floor", async () => {
    const v = new MockVenue(at("2027-01-04T03:00:00Z"), false);
    const o = await v.placeOrder({ instrumentId: "OTM-CALL", side: "buy", type: "limit", quantity: 1, price: -0.01 });
    expect(o.status).toBe("rejected");
    const h = await v.placeOrder({ instrumentId: "HANR-KRW", side: "buy", type: "limit", quantity: 1, price: 0 });
    expect(h.status).toBe("rejected");
  });
  it("pays the buyer at a negative price", async () => {
    const v = new MockVenue(() => 1_800_000_000_000, false);
    const cl = INSTRUMENTS.find((x) => x.id === "CL-F")!;
    const q = quoteAt(cl, 1_800_000_000_000);
    const before = (await v.listBalances()).find((b) => b.currency === "USD")!.total;
    const o = await v.placeOrder({ instrumentId: "CL-F", side: "buy", type: "market", quantity: 10 });
    expect(o.status).toBe("filled");
    const after = (await v.listBalances()).find((b) => b.currency === "USD")!.total;
    expect(after).toBeCloseTo(before - q.ask! * 10 - o.fee, 6);
    expect(o.fee).toBeGreaterThanOrEqual(0);
  });
});

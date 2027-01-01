import { describe, expect, it } from "vitest";
import { chitCheck, emiCheck } from "../src/lib/borrow.js";
import { loan } from "../src/lib/calculators.js";
import { grows, plan } from "../src/lib/debts.js";
import { inHand } from "../src/lib/salary.js";

describe("in-hand salary", () => {
  it("takes PF, gratuity and tax from the package", () => {
    const r = inHand({ ctc: 1200000, basic: 50, pf: "full", professional: 2400 });
    // Basic 50,000 a month: PF 6,000 twice, gratuity 50,000 × 15/26.
    expect(r).toMatchObject({ employer: 72000, pf: 72000, gratuity: 28846, gross: 1099154, tax: 0 });
    expect(r.month).toBe(Math.round((1099154 - 2400) / 12 - 6000));
  });
  it("counts PF on at most ₹25,000 when the employer does", () => {
    expect(inHand({ ctc: 1200000, pf: "limit" }).pf).toBe(36000);
    expect(inHand({ ctc: 480000, pf: "limit" }).pf).toBe(28800); // basic 20,000 is below it
    expect(inHand({ ctc: 1200000, pf: "none" })).toMatchObject({ pf: 0, employer: 0 });
  });
  it("adds up: every rupee of the package is somewhere", () => {
    for (const ctc of [300000, 777777, 1500000, 4200000]) {
      const r = inHand({ ctc, basic: 45, variable: ctc / 10, pf: "limit", professional: 2500, other: 500 });
      expect(Math.abs(r.year + r.variable + r.employer + r.gratuity + r.pf + r.professional + r.other + r.tax - ctc)).toBeLessThanOrEqual(6);
    }
  });
  it("refuses what makes no sense", () => {
    for (const bad of [{ ctc: 0 }, { ctc: 1e6, basic: 0 }, { ctc: 1e6, basic: 101 }, { ctc: 1e6, variable: 1e6 }, { ctc: 1e5, other: 9000 }]) expect(inHand(bad)).toBeNull();
  });
});

describe("what an EMI really costs", () => {
  it("finds the rate of an ordinary loan", () => {
    for (const [rate, years] of [[14, 1], [24, 0.5], [9, 3]]) expect(emiCheck({ price: 60000, emi: loan(60000, rate, years).emi, months: years * 12 }).yearly).toBeCloseTo(rate, 1);
  });
  it("sees the discount and the fee behind a no-cost EMI", () => {
    const r = emiCheck({ price: 28000, emi: 5000, months: 6, fees: 235 });
    expect(r).toMatchObject({ paid: 30235, extra: 2235 });
    expect(r.yearly).toBeGreaterThan(25);
  });
  it("says zero when nothing is added, and below zero in rupees when it is cheaper", () => {
    expect(emiCheck({ price: 30000, emi: 5000, months: 6 })).toEqual({ paid: 30000, extra: 0, yearly: 0 });
    expect(emiCheck({ price: 31000, emi: 5000, months: 6 })).toMatchObject({ extra: -1000, yearly: 0 });
  });
  it("refuses what makes no sense", () => { for (const bad of [{ price: 0, emi: 1, months: 1 }, { price: 9, emi: 1, months: 1.5 }, { price: 100, emi: 50, months: 2, fees: 100 }]) expect(emiCheck(bad)).toBeNull(); });
});

describe("chit fund", () => {
  it("is a deposit for the last one", () => {
    const r = chitCheck({ each: 4600, months: 20, take: 20, get: 95000, rate: 0 });
    expect(r).toMatchObject({ paid: 92000, gain: 3000, better: 3000, kind: "save" });
    // The rate that was found brings the payments to exactly the prize.
    expect(Math.abs(chitCheck({ each: 4600, months: 20, take: 20, get: 95000, rate: r.yearly }).better)).toBeLessThan(5); // the rate is rounded to 0.01
  });
  it("is a loan for the first one", () => {
    const r = chitCheck({ each: 4600, months: 20, take: 1, get: 70000, rate: 12 });
    expect(r).toMatchObject({ gain: -22000, kind: "borrow" });
    expect(Math.abs(chitCheck({ each: 4600, months: 20, take: 1, get: 70000, rate: r.yearly }).better)).toBeLessThan(5);
    expect(r.better).toBeLessThan(0);
  });
  it("gives no yearly rate in between, and none for a loss of a saver", () => {
    expect(chitCheck({ each: 4600, months: 20, take: 10, get: 80000, rate: 6 })).toMatchObject({ yearly: null, kind: "both" });
    expect(chitCheck({ each: 5000, months: 20, take: 20, get: 95000, rate: 6 }).yearly).toBeNull();
    for (const bad of [{ take: 21 }, { take: 0 }, { months: 1, take: 1 }, { get: 0 }]) expect(chitCheck({ each: 1, months: 20, take: 2, get: 9, rate: 6, ...bad })).toBeNull();
  });
});

describe("debt plan", () => {
  const debts = [{ id: "card", left: 40000, rate: 42, pay: 2000 }, { id: "phone", left: 9000, rate: 0, pay: 1500 }, { id: "loan", left: 100000, rate: 12, pay: 5000 }];
  it("agrees with the loan calculator for one debt", () => {
    const { emi, interest } = loan(100000, 12, 2);
    const r = plan([{ id: "a", left: 100000, rate: 12, pay: emi + 0.01 }]);
    expect(r.months).toBe(24);
    expect(Math.abs(r.interest - interest)).toBeLessThan(2);
  });
  it("costs least when the dearest goes first, and ends a small one sooner the other way", () => {
    const [rate, small] = ["rate", "small"].map((way) => plan(debts, { extra: 3000, way }));
    expect(rate.interest).toBeLessThan(small.interest);
    expect(small.ends.phone).toBeLessThan(rate.ends.phone);
    expect(Object.keys(rate.ends).sort()).toEqual(["card", "loan", "phone"]);
    expect(Math.max(...Object.values(rate.ends))).toBe(rate.months);
  });
  it("is slower when nothing moves on to the next debt", () => { expect(plan(debts, { move: false }).interest).toBeGreaterThan(plan(debts).interest); });
  it("says when a debt never ends", () => {
    const bad = { id: "x", left: 100000, rate: 42, pay: 3000 };
    expect(grows(bad)).toBe(true);
    expect(grows(debts[0])).toBe(false);
    expect(plan([bad])).toBeNull();
    expect(plan([bad], { extra: 2000 })).not.toBeNull();
    expect(plan([])).toBeNull();
    expect(plan([{ id: "x", left: 0, rate: 10, pay: 100 }])).toBeNull();
  });
});

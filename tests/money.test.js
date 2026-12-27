import { describe, expect, it } from "vitest";
import { add, parseAmount, percent, rupees, shortRupees, total } from "../src/lib/money.js";
import { gst, loan, payMore, sip } from "../src/lib/calculators.js";
import { incomeTax } from "../src/lib/tax.js";

describe("sums", () => {
  it("adds in paise, without drift", () => {
    expect(add(0.1, 0.2)).toBe(0.3);
    expect(total(Array.from({ length: 1000 }, () => ({ amount: 0.1 })))).toBe(100);
    expect(total([{ amount: "10.55" }, { amount: null }, { amount: 5 }])).toBe(15.55);
  });
  it.each([["1,23,456.50", 123456.5], ["₹ 500", 500], ["Rs. 20", 20], [".5", 0.5], ["0", null], ["-5", null], ["abc", null], ["", null], ["1e5", null], ["1.2.3", null], ["999999999999", null], ["0.001", null]])(
    "reads %s as %s", (text, value) => expect(parseAmount(text)).toBe(value));
  it("accepts zero only when asked", () => expect(parseAmount("0", { zero: true })).toBe(0));
  it("writes rupees the Indian way", () => {
    expect(rupees(12345678)).toBe("₹1,23,45,678");
    expect(rupees(-1250.5)).toBe("−₹1,250.50");
    expect(rupees(-0.001)).toBe("₹0");
    expect([950, 12000, 150000, 2e7].map(shortRupees)).toEqual(["₹950", "₹12k", "₹1.5L", "₹2Cr"]);
  });
  it("has no percentage of nothing", () => expect(percent(5, 0)).toBe(0));
});

describe("loan", () => {
  it("matches the bank formula", () => expect(loan(1000000, 8.5, 20)).toMatchObject({ emi: 8678.23, months: 240 }));
  it("works at 0%", () => expect(loan(120000, 0, 1)).toMatchObject({ emi: 10000, interest: 0 }));
  it("is paid off at the end, and the parts add up", () => {
    const { schedule, interest } = loan(500000, 9, 2.5);
    expect(schedule).toHaveLength(3);
    expect(schedule.at(-1).balance).toBeCloseTo(0, 1);
    expect(schedule.reduce((s, y) => s + y.principal, 0)).toBeCloseTo(500000, 0);
    expect(schedule.reduce((s, y) => s + y.interest, 0)).toBeCloseTo(interest, 0);
  });
  it.each([[0, 8, 5], [-5, 8, 5], [1000, -1, 5], [1000, 8, 0], [NaN, 8, 5]])("refuses %s, %s, %s", (...v) => expect(loan(...v)).toBeNull());
});

describe("SIP and GST", () => {
  it("matches the usual formula", () => expect(sip(5000, 12, 10)).toMatchObject({ invested: 600000, value: 1161695.38 }));
  it("works at 0% and refuses negative money", () => {
    expect(sip(5000, 0, 1)).toMatchObject({ value: 60000, returns: 0 });
    expect(sip(-5000, 12, 10)).toBeNull();
  });
  it("adds GST or takes it out", () => {
    expect(gst(1000, 18, false)).toEqual({ net: 1000, tax: 180, cgst: 90, sgst: 90, gross: 1180 });
    expect(gst(1180, 18, true)).toEqual({ net: 1000, tax: 180, cgst: 90, sgst: 90, gross: 1180 });
    const odd = gst(99.99, 5, true);
    expect(add(odd.net, odd.cgst, odd.sgst)).toBe(99.99);
  });
});

// Worked out by hand from the official slabs for 2025-26 and 2026-27.
describe("income tax", () => {
  it.each([
    [800000, 0], [1200000, 0], [1275000, 0], [1285000, 10400], [1500000, 97500], [2500000, 319800], [6000000, 1552980],
  ])("new regime, salary %i → %i", (income, tax) => expect(incomeTax({ income }).total).toBe(tax));
  it.each([[500000, 0], [550000, 0], [560000, 15080], [1050000, 117000], [1500000, 257400]])(
    "old regime, salary %i → %i", (income, tax) => expect(incomeTax({ income, regime: "old" }).total).toBe(tax));
  it("caps old regime deductions and ignores them in the new one", () => {
    expect(incomeTax({ income: 1500000, regime: "old", deductions: { section80C: 900000 } }).deductions).toBe(150000);
    expect(incomeTax({ income: 1500000, deductions: { section80C: 150000 } }).total).toBe(97500);
  });
  it("never takes more than the extra rupee earned near a limit", () => {
    for (const regime of ["new", "old"]) {
      let last = 0;
      for (let income = 1200000; income < 60000000; income += 25000) {
        const { afterTax } = incomeTax({ income, regime });
        expect(afterTax).toBeGreaterThanOrEqual(last - 1100); // the cess is not part of the relief
        last = afterTax;
      }
    }
  });
  it("has no tax without income", () => expect(incomeTax({ income: 0 })).toBeNull());
});

describe("paying more on a loan", () => {
  it("agrees with the formula for the number of instalments", () => {
    const [p, rate, years, extra] = [1000000, 8.5, 20, 2000];
    const plan = loan(p, rate, years);
    const i = rate / 1200;
    const each = (p * i) / (1 - (1 + i) ** -240) + extra;
    const months = Math.ceil(-Math.log(1 - (p * i) / each) / Math.log(1 + i));
    const more = payMore(p, rate, years, extra);
    expect([more.months, more.sooner]).toEqual([months, 240 - months]);
    expect(more.saved).toBeGreaterThan(0);
    expect(more.saved).toBeLessThan(plan.interest);
  });
  it("works without interest, for a large extra, and gives nothing for no extra", () => {
    expect(payMore(12000, 0, 1, 1000)).toEqual({ months: 6, sooner: 6, saved: 0 });
    expect(payMore(12000, 12, 1, 999999)).toMatchObject({ months: 1, sooner: 11 });
    expect(payMore(12000, 12, 1, 0)).toBeNull();
    expect(payMore(0, 12, 1, 50)).toBeNull();
  });
});

import { describe, expect, it } from "vitest";
import { addDays, addMonths } from "../src/lib/dates.js";
import { afford, forecast, regular, usualMonth } from "../src/lib/forecast.js";
import { score } from "../dev/forecast-score.js";

const today = "2026-12-15";
const none = { expenses: [], income: [], bills: [], subscriptions: [] };
/** ₹100 every day, rent on the 5th, a salary on the 1st. */
const steady = ({ from = "2026-08-01", rentThisMonth = true, salary = 30000, rent = 10000 } = {}) => {
  const rows = { ...none, expenses: [], income: [] };
  for (let d = from; d <= today; d = addDays(d, 1)) {
    rows.expenses.push({ date: d, amount: 100, category: "Food", description: "Lunch" });
    if (d.endsWith("-05") && (rentThisMonth || d < "2026-12")) rows.expenses.push({ date: d, amount: rent, category: "Rent", description: "Rent" });
    if (d.endsWith("-01")) rows.income.push({ date: d, amount: salary, type: "Salary", description: "Salary" });
  }
  return rows;
};

describe("payments that come back each month", () => {
  it("finds rent and salary, not lunch", () => {
    const rows = steady();
    expect(regular(rows.expenses, today).map((r) => [r.name, r.amount, r.day, r.done])).toEqual([["Rent", 10000, 5, true]]);
    expect(regular(rows.income, today).map((r) => [r.name, r.amount, r.day])).toEqual([["Salary", 30000, 1]]);
  });
  it("forgets what has stopped, changes a lot or moves around", () => {
    const at = (list) => regular(list.map(([date, amount]) => ({ date, amount, category: "Other", description: "Thing" })), today);
    expect(at([["2026-08-05", 100], ["2026-09-05", 100], ["2026-10-05", 100]])).toEqual([]);
    expect(at([["2026-10-05", 100], ["2026-11-05", 900]])).toEqual([]);
    expect(at([["2026-10-02", 100], ["2026-11-25", 100]])).toEqual([]);
    expect(at([["2026-10-05", 100], ["2026-11-05", 110]])).toHaveLength(1);
  });
});

describe("will the money last", () => {
  it("is exact when every day is the same", () => {
    const f = forecast({ rows: steady(), budget: 14000, today });
    expect([f.spent, f.perDay, f.expected, f.low, f.high, f.verdict, f.left]).toEqual([11500, 100, 13100, 13100, 13100, "lasts", 900]);
    expect(f.path).toHaveLength(31);
    expect(f.path.at(-1).date).toBe("2026-12-31");
  });
  it("names the day the budget is used up, and what to spend less", () => {
    const f = forecast({ rows: steady(), budget: 12500, today });
    expect([f.verdict, f.runsOut, f.lessPerDay]).toEqual(["short", "2026-12-26", 38]);
    expect(forecast({ rows: steady(), budget: 11000, today }).verdict).toBe("over");
  });
  it("expects bills, subscriptions and rent that are still to come, each once", () => {
    const rows = { ...steady({ rentThisMonth: false }), bills: [{ name: "Water", amount: 400, due_date: "2026-12-10", is_paid: false }, { name: "Paid", amount: 999, due_date: "2026-12-20", is_paid: true }], subscriptions: [{ name: "Music", amount: 119, next_date: "2026-12-20" }, { name: "Later", amount: 5, next_date: "2027-01-02" }] };
    const f = (day, more = {}) => forecast({ rows: { ...rows, ...more, expenses: rows.expenses.filter((r) => r.date <= day) }, budget: 20000, today: day });
    expect(f(today).coming.map((x) => x.name)).toEqual(["Water", "Music"]); // rent is ten days late, so it is not guessed
    expect(f("2026-12-03", { subscriptions: [] }).coming.map((x) => [x.name, x.date])).toEqual([["Rent", "2026-12-05"], ["Water", "2026-12-10"]]);
    expect(f("2026-12-03", { bills: [{ name: "Rent", amount: 10500, due_date: "2026-12-05", is_paid: false }], subscriptions: [] }).coming.map((x) => x.amount)).toEqual([10500]);
  });
  it("uses this month's income when there is no budget, and says nothing without either", () => {
    expect(forecast({ rows: steady(), today }).limit).toEqual({ kind: "income", amount: 30000 });
    expect(forecast({ rows: { ...steady(), income: [] }, today })).toMatchObject({ limit: null, verdict: null, expected: 13100 });
  });
  it("does not guess from a few days", () => {
    expect(forecast({ rows: none, budget: 100, today })).toBeNull();
    expect(forecast({ rows: steady({ from: "2026-12-05" }), budget: 100, today })).toBeNull();
  });
  it("works on the last day of a month and ignores entries of later days", () => {
    const rows = steady();
    rows.expenses.push({ date: "2027-01-05", amount: 99999, category: "Other", description: "" });
    expect(forecast({ rows, budget: 20000, today: "2026-12-31" }).daysLeft).toBe(0);
    expect(forecast({ rows, budget: 20000, today }).expected).toBe(13100);
  });
  it("comes closer than last month's total on simulated people, and its range holds", () => {
    for (const [day, s] of Object.entries(score(200, [8, 15, 22], 9000))) {
      expect(s.forecast, day).toBeLessThan(s.lastMonth);
      expect(s.inside, day).toBeGreaterThan(72);
    }
  });
});

describe("can I afford it", () => {
  const ask = (price, more = {}) => afford({ price, rows: steady(), budget: 14000, today, ...more });
  it("knows what is usually left", () => {
    expect(usualMonth(steady(), today)).toEqual({ income: 30000, spending: 13000, free: 17000, months: 3 });
    expect(usualMonth(none, today)).toBeNull();
  });
  it("says yes only when the month has room for it", () => {
    expect(ask(800).verdict).toBe("now");
    expect(ask(900).verdict).toBe("now");
    expect(ask(901).verdict).not.toBe("now");
  });
  it("allows savings only when three months of spending stay", () => {
    const { balance } = ask(1);
    expect(balance).toBe(5 * 30000 - 137 * 100 - 5 * 10000);
    expect(ask(balance - 3 * 13000).verdict).toBe("savings");
    expect(ask(balance - 3 * 13000 + 100).verdict).toBe("later");
  });
  it("says in which month it fits, and what to put aside", () => {
    const poor = { ...steady({ salary: 14500, rent: 10000 }) };
    const a = afford({ price: 9000, rows: poor, budget: 13100, today });
    expect([a.verdict, a.usual.free, a.wait, a.month]).toEqual(["later", 1500, 6, addMonths("2026-12", 6)]);
    expect(a.each).toBe(1500);
    expect(afford({ price: 900000, rows: poor, budget: 13100, today }).verdict).toBe("far");
  });
  it("never asks to put aside more than is usually left", () => {
    for (let price = 1000; price < 2e6; price = Math.round(price * 1.37)) {
      const a = ask(price);
      if (a.wait) expect(a.each, String(price)).toBeLessThanOrEqual(a.usual.free);
    }
  });
  it("says no when as much goes out as comes in, and does not guess without entries", () => {
    expect(afford({ price: 9000, rows: steady({ salary: 12000 }), budget: 13000, today }).verdict).toBe("no");
    expect(afford({ price: 9000, rows: none, today })).toEqual({ verdict: "unknown" });
    for (const price of [0, -5, null, NaN]) expect(ask(price)).toBeNull();
  });
  it("compares instalments with what is usually left", () => {
    expect(ask(60000, { months: 12 }).emi).toMatchObject({ emi: 5000, interest: 0, fits: "yes" });
    expect(ask(60000, { months: 4 }).emi.fits).toBe("tight");
    expect(ask(60000, { months: 3 }).emi.fits).toBe("no");
    expect(ask(60000, { months: 12, rate: 15 }).emi.interest).toBeGreaterThan(4900);
  });
});

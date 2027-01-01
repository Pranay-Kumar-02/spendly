import { describe, expect, it } from "vitest";
import { alerts } from "../src/lib/summary.js";
import { rises } from "../src/lib/rises.js";

const today = "2026-12-14";
const pay = (description, amount, date, category = "Utilities", more = {}) => ({ id: `${description}${date}${amount}`, description, amount, date, category, ...more });
const bill = (name, amount, due_date, more = {}) => ({ id: `${name}${due_date}`, name, amount, due_date, category: "Utilities", is_paid: true, ...more });
const months = (amounts, make) => amounts.map((amount, i) => { const at = 11 - (amounts.length - 1 - i); return make(amount, at < 0 ? `2025-${13 + at}-08` : `2026-${String(at + 1).padStart(2, "0")}-08`); });
const find = (rows) => rises(rows, today).map(({ name, more, kind, to }) => ({ name, more, kind, to }));

describe("a bill that went up", () => {
  it("is found among the bills and among the expenses", () => {
    expect(find({ bills: months([900, 1000, 1100, 950, 1450], (a, d) => bill("Electricity", a, d)) })).toEqual([{ name: "Electricity", more: 475, kind: "usual", to: "/bills" }]);
    expect(find({ expenses: months([900, 1000, 1100, 950, 1450], (a, d) => pay("Electricity", a, d)) })).toEqual([{ name: "Electricity", more: 475, kind: "usual", to: "/expenses" }]);
  });
  it("is a price when it was always the same before", () => {
    expect(find({ expenses: months([499, 499, 499, 649], (a, d) => pay("Netflix", a, d, "Entertainment")) })).toEqual([{ name: "Netflix", more: 150, kind: "price", to: "/expenses" }]);
    expect(find({ expenses: months([20000, 20000, 20000, 21000], (a, d) => pay("", a, d, "Rent")) })).toEqual([{ name: "Rent", more: 1000, kind: "price", to: "/expenses" }]);
  });
  it("counts a bill and its expense once", () => {
    const amounts = [900, 1000, 1100, 950, 1450];
    const rows = { bills: months(amounts, (a, d) => bill("Electricity", a, d)), expenses: months(amounts, (a, d) => pay("electricity", a, d.replace(/-08$/, "-05"))) };
    expect(find(rows)).toEqual([{ name: "Electricity", more: 475, kind: "usual", to: "/bills" }]);
  });
  it("is known before it is paid", () => {
    expect(find({ bills: [...months([900, 1000, 1100, 950], (a, d) => bill("Water", a, d)).map((b) => ({ ...b, due_date: b.due_date.replace(/-08$/, "-02") })), bill("Water", 1500, "2027-01-05", { is_paid: false })] })).toMatchObject([{ name: "Water", kind: "usual" }]);
  });
});

describe("nothing is said", () => {
  const quiet = (rows) => expect(find(rows)).toEqual([]);
  it("without enough to compare with", () => {
    quiet({ bills: months([900, 1000, 1450], (a, d) => bill("Electricity", a, d)) });
    quiet({ expenses: months([499, 499, 649], (a, d) => pay("Netflix", a, d)) });
    quiet({});
  });
  it("for a small change, or a bill that was as high before", () => {
    quiet({ bills: months([900, 1000, 1100, 950, 1150], (a, d) => bill("Electricity", a, d)) });
    quiet({ bills: months([900, 1500, 1100, 950, 1450], (a, d) => bill("Electricity", a, d)) });
    quiet({ expenses: months([100, 100, 100, 102], (a, d) => pay("Cloud", a, d)) });
  });
  it("for shopping, which differs each time, and for several payments a month", () => {
    quiet({ expenses: months([900, 1000, 1100, 950, 2450], (a, d) => pay("BigBasket", a, d, "Groceries")) });
    quiet({ bills: [...months([900, 1000, 1100, 950, 1450], (a, d) => bill("Electricity", a, d)), bill("Electricity", 300, "2026-12-20")] });
  });
  it("when the same time of the last year was as dear", () => {
    quiet({ bills: [bill("Electricity", 1900, "2025-12-08"), ...months([900, 1000, 1100, 950, 1950], (a, d) => bill("Electricity", a, d))] });
  });
  it("after two weeks", () => {
    expect(rises({ bills: months([900, 1000, 1100, 950, 1450], (a, d) => bill("Electricity", a, d)) }, "2026-12-23")).toEqual([]);
  });
});

describe("a subscription", () => {
  const netflix = { id: "n", name: "Netflix", amount: 499, billing_day: 10, next_date: "2027-01-10", cycle: "Monthly" };
  it("that took more than it should is told, once", () => {
    expect(find({ subscriptions: [netflix], expenses: [pay("NETFLIX.COM", 649, "2026-12-11", "Entertainment")] })).toEqual([{ name: "Netflix", more: 150, kind: "price", to: "/subscriptions" }]);
    expect(find({ subscriptions: [netflix], expenses: months([499, 499, 499, 649], (a, d) => pay("Netflix", a, d, "Entertainment")) })).toHaveLength(1);
  });
  it("is left alone for its own booking, on another day, or for another thing with a similar name", () => {
    expect(find({ subscriptions: [netflix], expenses: [pay("Netflix", 649, "2026-12-10", "Entertainment", { subscription_id: "n" }), pay("Netflix gift", 649, "2026-12-02"), pay("Netflixparty", 649, "2026-12-10"), pay("Netflix", 1999, "2026-12-10")] })).toEqual([]);
  });
});

it("shows in the alerts, unless bill reminders are switched off", () => {
  const rows = { expenses: [], bills: months([900, 1000, 1100, 950, 1450], (a, d) => bill("Electricity", a, d)), subscriptions: [], cards: [], budget: 0, today };
  rows.higher = rises(rows, today);
  expect(alerts(rows)).toEqual([{ id: "rise-electricity", kind: "rise", fixed: false, name: "Electricity", amount: 1450, more: 475, to: "/bills" }]);
  expect(alerts({ ...rows, prefs: { bill_reminders: false } })).toEqual([]);
});

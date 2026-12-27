import { describe, expect, it } from "vitest";
import { addDays } from "../src/lib/dates.js";
import { lastWeek, repeats, shortage } from "../src/lib/forecast.js";
import { alerts } from "../src/lib/summary.js";

const today = "2026-12-14"; // a Monday
const every = (amount, days = 70) => Array.from({ length: days }, (_, i) => ({ date: addDays(today, -i), amount, category: "Food", description: "Lunch" }));
const rows = (expenses, more) => ({ expenses, income: [], bills: [], subscriptions: [], ...more });

describe("the warning before the money runs out", () => {
  it("names the day, and how much less a day would keep the budget", () => {
    const warning = shortage({ rows: rows(every(500)), budget: 11000, today });
    expect(warning).toMatchObject({ kind: "budget", runsOut: "2026-12-23" });
    expect(warning.lessPerDay).toBeGreaterThan(200);
    expect(shortage({ rows: rows(every(500), { income: [{ date: "2026-12-01", amount: 12000, type: "Salary" }] }), today })).toMatchObject({ kind: "income" });
  });
  it("is quiet when the money lasts, when it is only a little short, early in the month, and without a limit", () => {
    expect(shortage({ rows: rows(every(500)), budget: 20000, today })).toBeNull();
    expect(shortage({ rows: rows(every(500)), budget: 15200, today })).toBeNull();
    expect(shortage({ rows: rows(every(500).filter((r) => r.date <= "2026-12-03")), budget: 5000, today: "2026-12-03" })).toBeNull();
    expect(shortage({ rows: rows(every(500)), today })).toBeNull();
    expect(shortage({ rows: rows([]), budget: 100, today })).toBeNull();
  });
  it("shows in Alerts, unless budget alerts are off", () => {
    const ahead = { kind: "budget", runsOut: "2026-12-23", lessPerDay: 250 };
    const list = (prefs) => alerts({ expenses: [], budget: 11000, bills: [], subscriptions: [], cards: [], today, prefs, ahead });
    expect(list({})).toEqual([{ id: "ahead", kind: "ahead", limit: "budget", runsOut: "2026-12-23", lessPerDay: 250, to: "/advisor" }]);
    expect(list({ budget_alerts: false })).toEqual([]);
  });
});

describe("payments that repeat", () => {
  const paid = (name, amounts, day = "09", more) => amounts.map((amount, i) => ({ date: `2026-${String(12 - i).padStart(2, "0")}-${day}`, amount, category: "Entertainment", description: name, ...more }));
  it("finds them with the next day and a higher price", () => {
    expect(repeats(rows(paid("Netflix", [799, 649, 649])), today)).toEqual([{ key: "netflix", name: "Netflix", category: "Entertainment", amount: 799, day: 9, next: "2027-01-09", rise: 150 }]);
    expect(repeats(rows(paid("Gym", [500, 500, 500], "20").slice(1)), today)[0]).toMatchObject({ next: "2026-12-20", rise: 0 });
  });
  it("leaves out known ones, booked ones, and what does not come back", () => {
    const netflix = paid("Netflix", [649, 649, 649]);
    expect(repeats(rows(netflix, { subscriptions: [{ name: "netflix" }] }), today)).toEqual([]);
    expect(repeats(rows(netflix, { bills: [{ name: "Netflix family" }] }), today)).toEqual([]);
    expect(repeats(rows(paid("Netflix", [649, 649, 649], "09", { subscription_id: "x" })), today)).toEqual([]);
    expect(repeats(rows([...every(60), ...paid("Shoes", [900])]), today)).toEqual([]);
    expect(repeats(rows(paid("", [649, 649, 649])), today)).toEqual([]); // nothing to call it by
  });
});

describe("last week", () => {
  it("compares Monday to Sunday with the week before, without the rent", () => {
    const list = [...every(100, 40).filter((r) => r.date !== "2026-12-08" && r.date < today), { date: "2026-12-09", amount: 400, category: "Shopping", description: "Shoes" },
      ...["2026-12-07", "2026-11-07", "2026-10-07"].map((date) => ({ date, amount: 16000, category: "Rent", description: "Rent" }))];
    expect(lastWeek(list, today)).toEqual({ start: "2026-12-07", end: "2026-12-13", spent: 1000, change: 300, top: { name: "Food", amount: 600, share: 60 }, free: 1, leftOut: true });
  });
  it("says nothing without two weeks to compare", () => expect(lastWeek(every(100, 5), today)).toBeNull());
});

import { describe, expect, it } from "vitest";
import { alerts, balanceOverTime, byCategory, health, monthly, reminders, runway, safeToSpend, totals, weekly } from "../src/lib/summary.js";

const today = "2026-12-25";
const spent = (date, amount, category = "Food") => ({ date, amount, category });

describe("safe to spend", () => {
  it("counts only this month against the budget", () => {
    const safe = safeToSpend({ budget: 50000, expenses: [spent("2026-11-10", 180000), spent("2026-12-02", 2000)], today });
    expect(safe).toMatchObject({ spent: 2000, used: 4, left: 48000, daysLeft: 7, perDay: 6857, today: 6857, over: false });
  });
  it("sets aside what is still due this month, and takes today's spending from today", () => {
    const safe = safeToSpend({
      budget: 10000, today, expenses: [spent(today, 300)],
      bills: [{ amount: 2000, due_date: "2026-12-30" }, { amount: 900, due_date: "2026-12-10", is_paid: true }, { amount: 700, due_date: "2027-01-02" }],
      subscriptions: [{ amount: 1000, next_date: "2026-12-28" }, { amount: 500, next_date: "2027-01-03" }],
    });
    expect(safe).toMatchObject({ due: 3000, perDay: 1000, today: 700 });
  });
  it("is zero, not negative, when the budget is gone", () =>
    expect(safeToSpend({ budget: 1000, expenses: [spent("2026-12-01", 5000)], today })).toMatchObject({ perDay: 0, today: 0, over: true }));
  it("says nothing without a budget", () => expect(safeToSpend({ budget: 0, expenses: [], today })).toBeNull());
});

describe("summaries", () => {
  it("has no savings rate without income", () => expect(totals([], [spent(today, 10)])).toEqual({ earned: 0, spent: 10, left: -10, savingsRate: null }));
  it("groups by category, largest first", () =>
    expect(byCategory([spent(today, 25), spent(today, 75, "Rent")])).toEqual([{ name: "Rent", amount: 75, share: 75 }, { name: "Food", amount: 25, share: 25 }]));
  it("puts entries in the right month and day", () => {
    const rows = monthly([{ date: "2026-01-31", amount: 5 }], [spent("2025-12-31", 9), spent("2026-12-01", 7)], "2026-12");
    expect(rows).toHaveLength(12);
    expect(rows[0]).toEqual({ month: "2026-01", earned: 5, spent: 0 });
    expect(rows[11].spent).toBe(7);
    expect(weekly([], [spent("2026-12-21", 3), spent("2026-12-20", 4)], today).map((d) => d.spent)).toEqual([3, 0, 0, 0, 0, 0, 0]);
  });
  it("adds up the balance in day order", () =>
    expect(balanceOverTime([{ date: "2026-12-01", amount: 100 }], [spent("2026-12-03", 30), spent("2026-12-01", 20)])).toEqual([
      { date: "2026-12-01", balance: 80 }, { date: "2026-12-03", balance: 50 }]));
});

describe("runway and health", () => {
  it("does not invent a pace", () => {
    expect(runway([{ date: today, amount: 100 }], [], today)).toBeNull();
    expect(runway([{ date: today, amount: 100 }], [spent(today, 5)], today)).toBeNull();
  });
  it("uses the last 30 days", () => {
    const list = Array.from({ length: 40 }, (_, i) => spent(i < 20 ? `2026-11-${String(i + 5).padStart(2, "0")}` : `2026-12-${String(i - 15).padStart(2, "0")}`, 100));
    expect(runway([{ date: "2026-11-01", amount: 10000 }], list, today).perDay).toBeLessThanOrEqual(100);
  });
  it("gives no score without data", () => expect(health({ income: [], expenses: [], budget: 0, today })).toBeNull());
  it("scores only what it can measure", () => {
    const result = health({ income: [{ date: "2026-12-01", amount: 1000 }], expenses: [spent("2026-12-02", 700)], budget: 0, today });
    expect(result).toEqual({ score: 100, parts: [{ id: "savings", value: 30, score: 100, weight: 40 }] });
  });
  it("is low when more goes out than comes in", () =>
    expect(health({ income: [{ date: "2026-12-01", amount: 100 }], expenses: [spent("2026-12-02", 700)], budget: 500, today }).score).toBe(0));
});

describe("alerts", () => {
  const base = { expenses: [], budget: 0, bills: [], subscriptions: [], cards: [], today };
  it("shows a bill that is due tomorrow or late, not one that is paid or far away", () => {
    const bills = [
      { id: 1, name: "Power", amount: 5, due_date: "2026-12-26" }, { id: 2, name: "Water", amount: 5, due_date: "2026-12-20" },
      { id: 3, name: "Gas", amount: 5, due_date: "2026-12-26", is_paid: true }, { id: 4, name: "Net", amount: 5, due_date: "2027-01-20" }, { id: 5, name: "None", amount: 5, due_date: null }];
    expect(alerts({ ...base, bills }).map((a) => [a.name, a.days])).toEqual([["Power", 1], ["Water", -5]]);
    expect(alerts({ ...base, bills, prefs: { bill_reminders: false } })).toEqual([]);
  });
  it("warns at 80% of the budget and of a category limit", () => {
    const list = alerts({ ...base, budget: 1000, limits: { Food: 500 }, expenses: [spent("2026-12-02", 850), spent("2026-11-02", 9000)] });
    expect(list.map((a) => a.kind)).toEqual(["near", "limitOver"]);
    expect(alerts({ ...base, budget: 1000, expenses: [spent("2026-12-02", 850)], prefs: { budget_alerts: false } })).toEqual([]);
  });
});

describe("reminders on the phone", () => {
  const none = { bills: [], cards: [], subscriptions: [] };
  const now = new Date(2026, 11, 25, 12);
  const says = (list) => list.map((x) => [x.name, x.before, x.at.getDate(), x.at.getHours()]);
  it("come three days before and on the day, at nine, and never for the past", () => {
    const bills = [{ name: "Power", due_date: "2026-12-30" }, { name: "Soon", due_date: "2026-12-26" }, { name: "Late", due_date: "2026-12-20" }, { name: "Paid", due_date: "2026-12-30", is_paid: true }, { name: "No date" }];
    expect(says(reminders({ ...none, bills }, {}, now))).toEqual([["Soon", 0, 26, 9], ["Power", 3, 27, 9], ["Power", 0, 30, 9]]);
  });
  it("cross the end of a month, and announce subscriptions only before", () => {
    const list = reminders({ ...none, subscriptions: [{ name: "Music", next_date: "2027-01-02" }], cards: [{ card_name: "Card", due_amount: 0, due_date: "2027-01-02" }] }, {}, now);
    expect(says(list)).toEqual([["Music", 3, 30, 9]]);
  });
  it("stop when they are switched off, and stay under the limit of a phone", () => {
    const bills = Array.from({ length: 90 }, () => ({ name: "x", due_date: "2027-02-01" }));
    expect(reminders({ ...none, bills }, { bill_reminders: false }, now)).toEqual([]);
    expect(reminders({ ...none, bills }, {}, now)).toHaveLength(60);
  });
});

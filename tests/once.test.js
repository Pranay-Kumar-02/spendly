// Answers that are worked out once: right for every question, and new as soon as the entries are.
import { describe, expect, it } from "vitest";
import { addDays, daysBetween } from "../src/lib/dates.js";
import { forecast } from "../src/lib/forecast.js";
import { once } from "../src/lib/once.js";

describe("answers that are worked out once", () => {
  it("asks again only for other entries or another question", () => {
    let asked = 0;
    const sum = once((rows, more, unit) => { asked++; return { text: `${rows.reduce((a, b) => a + b, 0) + more}${unit}` }; });
    const rows = [1, 2];
    const first = sum(rows, 1, "a");
    expect(first).toEqual({ text: "4a" });
    expect(sum(rows, 1, "a")).toBe(first);
    expect(asked).toBe(1);
    expect(sum(rows, 2, "a")).toEqual({ text: "5a" });
    expect(sum(rows, 1, "b")).toEqual({ text: "4b" });
    expect(sum(rows, 1, "a")).toBe(first); // the earlier one is still there
    expect(sum([...rows, 3], 1, "a")).toEqual({ text: "7a" });
    expect(asked).toBe(4);
  });
  it("remembers an empty answer too, and no answer after a mistake", () => {
    let asked = 0;
    const none = once(() => { asked++; return null; });
    const rows = [];
    none(rows); none(rows);
    expect(asked).toBe(1);
    const broken = once(() => { asked++; throw new Error("no"); });
    expect(() => broken(rows)).toThrow("no");
    expect(() => broken(rows)).toThrow("no");
    expect(asked).toBe(3);
  });
  it("looks ahead anew after an entry, a budget or a day", () => {
    const today = "2026-12-20";
    const expenses = Array.from({ length: 60 }, (_, i) => ({ id: i, date: addDays(today, -i), amount: 100, category: "Food", description: "" }));
    const rows = { expenses, income: [], bills: [], subscriptions: [] };
    const first = forecast({ rows, budget: 5000, today });
    expect(forecast({ rows, budget: 5000, today })).toBe(first);
    expect(forecast({ rows, budget: 9000, today }).limit.amount).toBe(9000);
    expect(forecast({ rows, budget: 5000, today: addDays(today, 1) }).daysLeft).toBe(first.daysLeft - 1);
    expect(forecast({ rows: { ...rows, expenses: [{ ...expenses[0], id: "new", amount: 250 }, ...expenses] }, budget: 5000, today }).spent).toBe(first.spent + 250);
  });
  it("counts days the same way each time", () => {
    for (let i = 0; i < 2; i++) {
      expect(addDays("2024-02-28", 1)).toBe("2024-02-29");
      expect(addDays("2026-02-28", 1)).toBe("2026-03-01");
      expect(daysBetween("2025-12-31", "2026-12-31")).toBe(365);
      expect(daysBetween("nonsense", "2026-12-31")).toBeNaN();
    }
  });
});

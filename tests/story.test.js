import { describe, expect, it } from "vitest";
import { isFree, monthlyCost } from "../src/lib/advice.js";
import { story } from "../src/lib/story.js";
import { alerts, reminders } from "../src/lib/summary.js";

const TODAY = "2026-12-10";
const e = (date, amount, description = "", category = "Food", more = {}) => ({ id: date + amount + description, date, amount, description, category, ...more });
const card = (told, kind) => told.cards.find((c) => c.kind === kind);

describe("the story of a month", () => {
  const expenses = [e("2026-10-01", 500), e("2026-11-01", 100, "Tea "), e("2026-11-01", 100, "tea"), e("2026-11-05", 100, "Tea"), e("2026-11-09", 700, "Shoes", "Shopping"), ...[1, 2, 3, 4].map((n) => e("2026-11-20", n, "Music", "Entertainment", { subscription_id: "x" }))];
  const income = [{ date: "2026-11-01", amount: 2020 }];
  it("tells what stood out", () => {
    const told = story({ expenses, income }, "2026-11", TODAY);
    expect(told).toMatchObject({ over: true, spent: 1010 });
    expect(card(told, "spent")).toMatchObject({ amount: 1010, change: 510, share: 102 });
    expect(card(told, "top")).toMatchObject({ category: "Shopping", amount: 700 });
    expect(card(told, "biggest")).toMatchObject({ name: "Shoes", amount: 700, day: "2026-11-09" });
    expect(card(told, "often")).toMatchObject({ name: "Tea", count: 3, amount: 300 });
    expect(card(told, "free").count).toBe(26);
    expect(card(told, "kept")).toMatchObject({ amount: 1010, share: 50 });
  });
  it("counts a running month only up to yesterday, and does not compare it", () => {
    const told = story({ expenses: [...expenses, e("2026-12-02", 50), e("2026-12-25", 99)], income: [] }, "2026-12", TODAY);
    expect(told).toMatchObject({ over: false, spent: 50 });
    expect(card(told, "spent").change).toBeUndefined();
    expect(card(told, "free").count).toBe(8);
    expect(["biggest", "often", "kept"].map((k) => card(told, k))).toEqual([undefined, undefined, undefined]);
  });
  it("does not count the days before the first entry", () => expect(card(story({ expenses: [e("2026-11-28", 5)], income: [] }, "2026-11", TODAY), "free").count).toBe(2));
  it("tells a whole year, with its dearest month, and compares it only with a full year before", () => {
    const told = story({ expenses, income }, "2026", TODAY);
    expect(told).toMatchObject({ month: "2026", over: false, spent: 1510 });
    expect(card(told, "month")).toMatchObject({ month: "2026-11", amount: 1010, share: 1010 / 15.1 });
    expect(card(told, "often").count).toBe(3);
    expect(card(told, "free").count).toBe(70 - 5); // from 1 October to 9 December
    expect(card(told, "kept").amount).toBe(510);
    const later = (more) => card(story({ expenses: [...expenses, ...more], income }, "2026", "2027-01-03"), "spent").change;
    expect([later([]), later([e("2025-06-01", 10)]), later([e("2025-01-20", 10)])]).toEqual([undefined, undefined, 1500]);
    expect(card(story({ expenses: [e("2026-11-28", 5)], income: [] }, "2026", TODAY), "month")).toBeUndefined();
  });
  it("says nothing about a month without expenses", () => expect(story({ expenses, income }, "2026-09", TODAY)).toBeNull());
});

describe("free trials", () => {
  const films = { id: "f", name: "Films", amount: 300, cycle: "Monthly", next_date: "2026-12-13", trial_ends: "2026-12-13" };
  const music = { id: "m", name: "Music", amount: 100, cycle: "Monthly", next_date: "2026-12-13", trial_ends: null };
  it("costs nothing until the day it ends", () => {
    expect([isFree(films, TODAY), isFree(films, "2026-12-13"), isFree(music, TODAY)]).toEqual([true, false, false]);
    expect([monthlyCost([films, music], TODAY), monthlyCost([films, music], "2026-12-13"), monthlyCost([films])]).toEqual([100, 400, 300]);
  });
  it("is announced three days and one day before, with other words than a payment", () => {
    const list = alerts({ expenses: [], budget: 0, bills: [], cards: [], subscriptions: [films, music], today: TODAY });
    expect(list.map((a) => [a.name, a.kind, a.days])).toEqual([["Films", "trial", 3], ["Music", "subscription", 3]]);
    const due = reminders({ bills: [], cards: [], subscriptions: [films, music] }, {}, new Date(2026, 11, 9));
    expect(due.map((x) => [x.name, x.before, Boolean(x.trial)])).toEqual([["Films", 3, true], ["Music", 3, false], ["Films", 1, true]]);
  });
  it("is a normal subscription after its first payment", () => expect(reminders({ bills: [], cards: [], subscriptions: [{ ...films, next_date: "2027-01-13" }] }, {}, new Date(2026, 11, 14)).map((x) => [x.before, x.trial])).toEqual([[3, undefined]]));
});

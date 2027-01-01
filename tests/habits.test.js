import { describe, expect, it } from "vitest";
import { addDays } from "../src/lib/dates.js";
import { doubt, suggestBudget, usualEntries } from "../src/lib/habits.js";

const today = "2026-12-14";
const row = (back, amount, description, more) => ({ date: addDays(today, -back), amount, category: "Food", description, ...more });
const at = (back, hour) => ({ created_at: new Date(`${addDays(today, -back)}T${String(hour).padStart(2, "0")}:10:00`).toISOString() });

describe("usual entries", () => {
  it("offers what was bought for the same price on three days, the likeliest at this hour first", () => {
    const tea = [1, 2, 3, 4].map((d) => row(d, 20, "Tea", at(d, 9)));
    const auto = [1, 2, 3, 4].map((d) => row(d, 50, "Auto", { category: "Transport", ...at(d, 18) }));
    const names = (hour) => usualEntries([...tea, ...auto], today, hour).map((x) => x.description);
    expect(names(9)).toEqual(["Tea", "Auto"]);
    expect(names(19)).toEqual(["Auto", "Tea"]);
    expect(usualEntries(tea, today, 9)).toEqual([{ key: "Food|tea|20", category: "Food", description: "Tea", amount: 20 }]);
  });
  it("leaves out what is rare, old, from one day only, booked by a subscription, or monthly", () => {
    expect(usualEntries([row(1, 20, "Tea"), row(2, 20, "Tea")], today, 9)).toEqual([]);
    expect(usualEntries([70, 71, 72].map((d) => row(d, 20, "Tea")), today, 9)).toEqual([]);
    expect(usualEntries([1, 1, 1].map((d) => row(d, 20, "Tea")), today, 9)).toEqual([]);
    expect(usualEntries([1, 2, 3].map((d) => row(d, 20, "Tea", { subscription_id: "x" })), today, 9)).toEqual([]);
    expect(usualEntries([0, 30, 60].map((d) => row(d, 16000, "Rent", { category: "Rent" })), today, 9)).toEqual([]);
  });
});

describe("a second look before saving", () => {
  const list = [...Array.from({ length: 9 }, (_, i) => row(i + 1, 100 + i, "Lunch")), row(0, 340, "Swiggy")];
  const ask = (amount, description, more) => doubt({ amount, description, category: "Food", date: today, ...more }, list, today);
  it("notices the same entry on the same day", () => {
    expect(ask(340, "swiggy")).toEqual({ kind: "double" });
    expect(ask(340, "")).toEqual({ kind: "double" });
    expect(ask(340, "Zomato")).toBeNull();
    expect(ask(340, "Swiggy", { date: addDays(today, -1) })).toBeNull();
  });
  it("notices a zero too many, and not a merely larger amount", () => {
    expect(ask(1000, "Lunch")).toEqual({ kind: "large", most: 108 });
    expect(ask(400, "Lunch")).toBeNull();
    expect(ask(1300, "Party")).toBeNull();
    expect(ask(13000, "Party")).toEqual({ kind: "large", most: 340 });
    expect(ask(99999, "Shoes", { category: "Shopping" })).toBeNull(); // nothing to compare with
    expect(ask(null, "Lunch")).toBeNull();
  });
});

describe("a budget from the last months", () => {
  const spend = (date, amount, category = "Food") => ({ date, amount, category });
  it("takes the middle month of each category and rounds up", () => {
    const list = [spend("2026-09-01", 2000), spend("2026-10-05", 9000), spend("2026-11-05", 2110), spend("2026-09-02", 16000, "Rent"), spend("2026-10-02", 16000, "Rent"), spend("2026-11-02", 16000, "Rent"), spend("2026-10-09", 700, "Gifts"), spend("2026-12-02", 99999)];
    expect(suggestBudget(list, today)).toEqual({ months: 3, limits: { Food: 2200, Rent: 16000 }, total: 18500 });
  });
  it("skips a first month that began late, and needs one full month", () => {
    expect(suggestBudget([spend("2026-10-20", 50), spend("2026-11-05", 3000)], today)).toMatchObject({ months: 1, limits: { Food: 3000 } });
    expect(suggestBudget([spend("2026-11-20", 50)], today)).toBeNull();
    expect(suggestBudget([], today)).toBeNull();
  });
  it("never offers a total below its own limits", () => {
    const { limits, total } = suggestBudget([spend("2026-11-01", 101), spend("2026-11-02", 101, "Bills"), spend("2026-11-02", 101, "Travel")], today);
    expect(total).toBeGreaterThanOrEqual(Object.values(limits).reduce((a, b) => a + b, 0));
  });
});

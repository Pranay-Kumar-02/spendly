import { describe, expect, it } from "vitest";
import { ME, balances, mine, payments } from "../src/lib/group.js";
import { evenings, quietDays } from "../src/lib/habits.js";
import { add } from "../src/lib/money.js";
import { findAll } from "../src/lib/search.js";
import { TABLES } from "../src/data/api.js";
import { GROUPS, PAGES } from "../src/routes.jsx";

describe("who pays whom", () => {
  const people = [ME, "Ravi", "Asha", "Meena"];
  it("divides each bill among those it was for, and settles with few payments", () => {
    const all = balances(people, [{ who: ME, amount: 4000 }, { who: "Ravi", amount: 900, among: ["Ravi", "Asha", ME] }, { who: "Asha", amount: 200, among: ["Meena"] }]);
    expect(all).toEqual({ me: { paid: 4000, share: 1300, net: 2700 }, Ravi: { paid: 900, share: 1300, net: -400 }, Asha: { paid: 200, share: 1300, net: -1100 }, Meena: { paid: 0, share: 1200, net: -1200 } });
    const list = payments(all);
    expect(list).toHaveLength(3);
    expect(mine(all, list)).toEqual({ share: 1300, toMe: true, others: [{ person: "Meena", amount: 1200 }, { person: "Asha", amount: 1100 }, { person: "Ravi", amount: 400 }] });
  });
  it("lets those pay each other who fit exactly", () => {
    const net = (x) => Object.fromEntries(Object.entries(x).map(([k, v]) => [k, { net: v, share: 5 }]));
    expect(payments(net({ a: -300, b: -200, me: 300, c: 200 }))).toEqual([{ from: "a", to: "me", amount: 300 }, { from: "b", to: "c", amount: 200 }]);
    expect(payments(net({ a: 0, b: 0 }))).toEqual([]);
    expect(mine(net({ me: -50, b: 50 }), [{ from: ME, to: "b", amount: 50 }])).toEqual({ share: 5, toMe: false, others: [{ person: "b", amount: 50 }] });
  });
  it("loses no paisa, whatever the amounts", () => {
    let seed = 7;
    const next = (n) => (seed = (seed * 48271) % 2147483647) % n;
    for (let round = 0; round < 300; round++) {
      const group = people.slice(0, 2 + next(3));
      const items = Array.from({ length: 1 + next(8) }, () => ({ who: group[next(group.length)], amount: (1 + next(999999)) / 100, among: group.filter(() => next(3) > 0) }));
      const all = balances(group, items);
      expect(add(...Object.values(all).map((x) => x.share))).toBe(add(...items.map((x) => x.amount)));
      const list = payments(all);
      expect(list.length).toBeLessThan(group.length);
      const rest = Object.fromEntries(group.map((p) => [p, all[p].net]));
      for (const { from, to, amount } of list) { expect(amount).toBeGreaterThan(0); rest[from] = add(rest[from], amount); rest[to] = add(rest[to], -amount); }
      expect(Object.values(rest).every((x) => x === 0)).toBe(true);
    }
  });
  it("leaves out somebody who is not in the group", () => expect(balances(["a"], [{ who: "x", amount: 5 }, { who: "a", amount: 5, among: ["x"] }]).a.net).toBe(0));
});

describe("days without spending", () => {
  const e = (date, amount = 50, description = "Tea", more = {}) => ({ date, amount, description, category: "Food", ...more });
  it("counts the month, the days in a row and the longest time", () => {
    const rows = [e("2026-11-28"), e("2026-12-05"), e("2026-12-08"), e("2026-12-08")];
    expect(quietDays(rows, "2026-12-11")).toEqual({ month: 8, streak: 2, best: 6, now: true });
    expect(quietDays([...rows, e("2026-12-11")], "2026-12-11")).toMatchObject({ streak: 2, now: false });
  });
  it("does not count rent and subscriptions, which come anyway", () => {
    const rent = ["2026-10-02", "2026-11-02", "2026-12-02"].map((d) => e(d, 16000, "Rent", { category: "Rent" }));
    expect(quietDays([...rent, e("2026-12-03", 199, "Films", { subscription_id: "x" }), e("2026-12-04")], "2026-12-07")).toMatchObject({ month: 5, streak: 2 });
  });
  it("says nothing on the first day", () => expect([quietDays([], "2026-12-07"), quietDays([e("2026-12-07")], "2026-12-07")]).toEqual([null, null]));
});

it("asks for a week of evenings, and today only while it has no entry", () => {
  const days = (rows, hour) => evenings({ income: [], expenses: [], ...rows }, new Date(2026, 11, 28, hour)).map((d) => d.getDate());
  expect(days({}, 12)).toEqual([28, 29, 30, 31, 1, 2, 3]);
  expect(days({}, 21)).toEqual([29, 30, 31, 1, 2, 3]);
  expect(days({ income: [{ date: "2026-12-28" }] }, 12)[0]).toBe(29);
  expect(days({ expenses: [{ date: "2026-12-27", created_at: new Date(2026, 11, 28, 9).toISOString() }] }, 12)[0]).toBe(29);
});

describe("the search over everything", () => {
  const none = Object.fromEntries(Object.keys(TABLES).map((x) => [x, []]));
  const rows = { ...none, expenses: [{ id: "1", description: "Swiggy dinner", category: "Food", amount: 1340, date: "2026-12-01" }, { id: "2", description: "Swiggy", category: "Food", amount: 90, date: "2026-12-05" }], income: [{ id: "3", type: "Salary", amount: 50000, date: "2026-12-01" }],
    shares: [{ id: "4", person: "Ravi", note: "Dinner" }, { id: "5", person: "ravi", note: "Taxi" }], creditcards: [{ id: "6", card_name: "Blue card" }], renewals: [{ id: "7", name: "Scooter", kind: "Insurance" }] };
  const pages = GROUPS.flatMap(([, x]) => x);
  const find = (text, t) => findAll(text, rows, pages, t);
  it("finds entries by note, category and amount, the newest first", () => {
    expect(find("swiggy").entries.map((r) => r.id)).toEqual(["2", "1"]);
    expect(find("dinner food").entries.map((r) => r.id)).toEqual(["1"]);
    expect(find("₹1,340")).toMatchObject({ entries: [{ id: "1", kind: "expenses" }] });
  });
  it("finds people, cards and papers once, with their page", () => {
    expect(find("ravi").things).toEqual([{ id: "4", name: "Ravi", icon: "👥", to: "/split" }]);
    expect(find("insurance").things.map((x) => x.to)).toEqual(["/renewals"]);
    expect(find("blue").things[0].to).toBe("/creditcard");
  });
  it("finds a page by its name, in the language of the app, or by what people call it", () => {
    const to = (text, t) => find(text, t).pages.map((p) => p[0]);
    expect(to("petrol")).toEqual(["/vehicles"]);
    expect(to("emi")[0]).toBe("/loans");
    expect(to("salary").sort()).toEqual(["/income", "/needs", "/payday", "/salary"]);
    expect(to("लक्ष्य", (x) => (x === "Goals" ? "लक्ष्य" : x))).toEqual(["/goals"]);
    expect([find("  "), to("xyzzy")]).toEqual([null, []]);
  });
  it("knows only pages that exist", async () => {
    const { readFileSync } = await import("node:fs");
    for (const [, path] of readFileSync("src/lib/search.js", "utf8").matchAll(/"(\/[a-z]+)"/g)) expect(PAGES).toHaveProperty([path]);
  });
});

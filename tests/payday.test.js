import { describe, expect, it } from "vitest";
import { learn, withLesson } from "../src/ai/learn.js";
import { reply } from "../src/ai/reply.js";
import { purse } from "../src/lib/accounts.js";
import { makeBackup, missing, readBackup } from "../src/lib/backup.js";
import { isOurs, allCategories, ownCategories, tidyName } from "../src/lib/categories.js";
import { comparePacks } from "../src/lib/packs.js";
import { justPaid, moneyNow, payday, perMonth, plan, promised, putAside } from "../src/lib/payday.js";
import { TABLES } from "../src/data/api.js";

const none = Object.fromEntries(Object.keys(TABLES).map((x) => [x, []]));

describe("own categories", () => {
  const expenses = [{ category: "Pets" }, { category: "Food" }, { category: "Temple" }, { category: "Temple" }, { category: null }];
  it("are there while an expense or a limit uses them, the most used first", () => {
    expect(ownCategories(expenses, { Garden: 500, Food: 100 })).toEqual(["Temple", "Pets", "Garden"]);
    expect(allCategories(expenses).slice(-3)).toEqual(["Other", "Temple", "Pets"]);
    expect(ownCategories([])).toEqual([]);
  });
  it("are not made twice under nearly the same name, or in another language", () => {
    expect(tidyName("  temple ", ["Temple"])).toBe("Temple");
    expect(tidyName("खाना", [], (x) => (x === "Food" ? "खाना" : x))).toBe("Food");
    expect(tidyName("PETS", [])).toBe("Pets");
    expect([tidyName("+ cricket   club", []), tidyName(" + ", []), tidyName("x".repeat(50), []).length]).toEqual(["Cricket club", "", 30]);
  });
  it("are found by their name when somebody writes or asks", () => {
    const lesson = learn({ expenses: [{ category: "Temple", description: "", date: "2026-12-01", amount: 5 }] });
    const sort = () => [{ label: "Other", chance: 0.5 }, { label: "Food", chance: 0.5 }];
    expect(withLesson(sort(), "temple", lesson, sort)[0].label).toBe("Temple");
    expect(learn({ limits: { Garden: 500, Food: 5 } }).whole.size).toBe(1); // one that only has a limit
    const rows = { ...none, expenses: [{ id: "1", category: "Temple", description: "Coconut", date: "2026-12-05", amount: 50 }, { id: "2", category: "Food", description: "Coconut", date: "2026-12-06", amount: 30 }] };
    expect(reply("how much did I spend on temple this month?", { rows, budget: { total: 0, limits: {} }, today: "2026-12-28" }).values).toMatchObject({ amount: 50 });
  });
});

describe("which pack is cheaper", () => {
  const p = (price, size, unit) => ({ price, size, unit });
  it("compares the price of a kilogram, a litre or a piece", () => {
    expect(comparePacks([p(48, 500, "g"), p(90, 1, "kg")])).toEqual({ of: "kg", each: { 0: 96, 1: 90 }, best: 1, less: 6 });
    expect(comparePacks([p(60, 500, "ml"), p(null, 1, "l"), p(330, 3, "l")])).toEqual({ of: "l", each: { 0: 120, 2: 110 }, best: 2, less: 8 });
    expect(comparePacks([p(10, 2, "pieces"), p(5, 1, "pieces")])).toMatchObject({ best: null });
  });
  it("does not compare grams with litres, and needs two packs", () => {
    expect(comparePacks([p(10, 1, "kg"), p(10, 1, "l")])).toEqual({ mixed: true });
    expect(comparePacks([p(10, 1, "kg"), p(null, null, "kg")])).toBe(null);
    expect(comparePacks([p(10, 0, "kg"), p(5, 1, "kg")])).toBe(null);
  });
});

it("counts the notes and coins in a purse", () => {
  expect(purse({ 500: 2, 100: 3, 20: 1, 1: 4 })).toBe(1324);
  expect(purse({})).toBe(0);
});

describe("the payday plan", () => {
  const salary = (dates, amount = 50000) => dates.map((date) => ({ date, amount, type: "Salary", description: "Salary" }));
  const all = (more) => ({ ...none, ...more });
  it("finds the day of the next salary", () => {
    expect(payday(salary(["2026-10-01", "2026-11-01", "2026-12-01"]), "2026-12-28")).toEqual({ last: "2026-12-01", amount: 50000, next: "2027-01-01" });
    expect(payday(salary(["2026-09-30", "2026-10-31", "2026-11-30"]), "2026-12-10").next).toBe("2026-12-31"); // still to come this month
    expect(payday(salary(["2026-10-30", "2026-11-30", "2026-12-28"]), "2026-12-28").next).toBe("2027-01-30"); // it came early
    expect(payday(salary(["2026-12-20"]), "2026-12-28").next).toBe("2027-01-20");
    expect(payday(salary(["2026-10-20"]), "2026-12-28")).toBe(null);
    expect(payday([{ date: "2026-12-20", amount: 5, type: "Freelance" }], "2026-12-28")).toBe(null);
  });
  it("lists what has to be paid until then, each once", () => {
    const rows = all({
      expenses: ["2026-10-03", "2026-11-03", "2026-12-03"].map((date) => ({ date, amount: 16000, category: "Rent", description: "Rent" })),
      bills: [{ id: "b", name: "Power", amount: 900, due_date: "2026-12-20" }, { id: "p", name: "Paid", amount: 5, due_date: "2026-12-30", is_paid: true }, { id: "l", name: "Later", amount: 5, due_date: "2027-01-05" }],
      subscriptions: [{ id: "s", name: "Music", amount: 119, cycle: "Monthly", next_date: "2027-01-02" }, { id: "w", name: "Paper", amount: 10, cycle: "Weekly", next_date: "2026-12-28" }],
      creditcards: [{ id: "c", card_name: "Card", due_amount: 700, due_date: "2027-01-04" }, { id: "d", card_name: "Empty", due_amount: 0 }],
      renewals: [{ id: "r", name: "Insurance", kind: "Insurance", amount: 1350, end_date: "2027-01-01" }, { id: "f", name: "Deposit", kind: "Fixed deposit", amount: 9, end_date: "2027-01-01" }],
      shares: [{ id: "x", person: "Meena", amount: 300, owed_to_me: false }, { id: "y", person: "Ravi", amount: 80, owed_to_me: true }],
    });
    const names = (next) => promised(rows, "2026-12-28", next).map((x) => [x.name, x.amount, x.date]);
    expect(names("2027-01-05")).toEqual([["Meena", 300, null], ["Power", 900, "2026-12-20"], ["Insurance", 1350, "2027-01-01"], ["Music", 119, "2027-01-02"], ["Rent", 16000, "2027-01-03"], ["Card", 700, "2027-01-04"], ["Paper", 10, "2027-01-04"]].sort((a, b) => ((a[2] || "") < (b[2] || "") ? -1 : 1)));
    expect(names("2027-01-01").map(([n]) => n)).toEqual(["Meena", "Power"]);
  });
  it("spreads what comes later over the months until then", () => {
    const rows = all({ goals: [{ id: "g", name: "Laptop", target: 60000, saved: 30000, deadline: "2027-06-28" }, { id: "h", name: "Someday", target: 5, saved: 0 }], subscriptions: [{ id: "s", name: "Gym", amount: 9000, cycle: "Yearly", next_date: "2027-03-28" }, { id: "m", name: "Music", amount: 9, cycle: "Monthly", next_date: "2027-03-28" }], renewals: [{ id: "r", name: "Policy", kind: "Insurance", amount: 12000, end_date: "2027-12-27" }, { id: "n", name: "Far", kind: "Passport", amount: 1500, end_date: "2030-01-01" }] });
    expect(putAside(rows, "2026-12-28", "2027-01-01").map((x) => [x.name, x.amount])).toEqual([["Gym", 3000], ["Laptop", perMonth(rows.goals[0], "2026-12-28")], ["Policy", 1000]]);
  });
  it("starts from the accounts that count, or from the last salary", () => {
    const account = (id, balance) => ({ id, balance, balance_at: "2026-12-20T10:00:00Z" });
    expect(moneyNow(all({ accounts: [account("a", 1000), account("b", 9000)] }), "2026-12-28", { without: ["b"] })).toBe(1000);
    const rows = all({ income: salary(["2026-12-01"]), expenses: [{ date: "2026-12-02", amount: 20000 }, { date: "2026-11-30", amount: 7 }] });
    expect(moneyNow(rows, "2026-12-28", { last: "2026-12-01" })).toBe(30000);
    expect(moneyNow(rows, "2026-12-28")).toBe(null);
  });
  it("divides the rest by the days, and never below nothing", () => {
    const [need, aside] = [[{ amount: 16000 }, { amount: 900.5 }], [{ amount: 3000 }]];
    expect(plan({ have: 30000, need, aside, today: "2026-12-28", next: "2027-01-01" })).toEqual({ need: 16900.5, aside: 3000, free: 10099.5, days: 4, perDay: 2524 });
    expect(plan({ have: 100, need, aside, today: "2026-12-28", next: "2027-01-01" })).toMatchObject({ free: -19800.5, perDay: 0 });
  });
  it("knows when the salary has just come", () => {
    expect([0, 2, 3].map((d) => justPaid(salary(["2026-12-01"]), `2026-12-0${1 + d}`))).toEqual([true, true, false]);
  });
});

describe("a backup", () => {
  const me = "7b0d5f0e-3c1a-4c55-9d0e-1f2a3b4c5d6e";
  const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
  const entry = (n, more) => ({ id: id(n), amount: 20, category: "Food", description: "Chai", date: "2026-12-01", client_id: id(500 + n), subscription_id: null, created_at: "2026-12-01T10:00:00Z", account_id: null, ...more });
  const state = (rows, user = me, budget = { total: 9000, limits: { Food: 500 } }) => ({ user: { id: user }, rows: { ...none, ...rows }, budget });
  const file = (rows) => readBackup(makeBackup(state(rows), "2.0.0"), TABLES);
  it("comes back as it was, and only what is missing", async () => {
    const rows = { expenses: [entry(1, { account_id: id(9) }), entry(2)], accounts: [{ id: id(9), name: "Purse", balance: 5 }] };
    const b = file(rows);
    expect(b).toMatchObject({ person: me, broken: 0, budget: { total: 9000, limits: { Food: 500 } } });
    expect(await missing(b, state(rows))).toEqual({ rows: {}, count: 0, there: 3, budget: null });
    const rest = await missing(b, state({ expenses: [entry(2)] }, me, { total: 0, limits: {} }));
    expect(rest).toMatchObject({ count: 2, there: 1, budget: { total: 9000 } });
    expect(rest.rows).toEqual(rows.accounts.length && { expenses: [expect.objectContaining({ id: id(1), account_id: id(9) })], accounts: rows.accounts });
  });
  it("keeps the links in another account, under new ids that are the same each time", async () => {
    const b = file({ expenses: [entry(1, { account_id: id(9) })], accounts: [{ id: id(9), name: "Purse", balance: 5 }] });
    const other = state({}, id(77));
    const [one, two] = [await missing(b, other), await missing(b, other)];
    expect(one).toEqual(two);
    expect(one.rows.accounts[0].id).not.toBe(id(9));
    expect(one.rows.expenses[0].account_id).toBe(one.rows.accounts[0].id);
    expect((await missing(b, state(one.rows, id(77)))).count).toBe(0);
  });
  it("does not double a payment that came back another way, a booked day, or the one emergency fund", async () => {
    const b = file({ expenses: [entry(1), entry(2), entry(3, { subscription_id: id(8), description: "Music" })], emergency: [{ id: id(4), saved: 5 }] });
    const now = state({ expenses: [entry(60), entry(61, { subscription_id: id(8), description: "Songs" })], emergency: [{ id: id(40), saved: 9 }] });
    const rest = await missing(b, now);
    expect([rest.count, rest.there]).toEqual([1, 3]);
  });
  it("refuses other files, and leaves out what cannot be right", () => {
    for (const text of ["", "[]", "{}", "null", '{"app":"Other","rows":{}}', '{"app":"Spendly","rows":{}}']) expect(readBackup(text, TABLES)).toEqual({ problem: "other" });
    expect(readBackup(JSON.stringify({ app: "Spendly", format: 9, person: me, rows: {} }), TABLES)).toEqual({ problem: "newer" });
    const b = readBackup(JSON.stringify({ app: "Spendly", format: 1, person: me, rows: { expenses: [entry(1, { user_id: "x", evil: 1 }), entry(2, { amount: "20" }), { id: "x" }, 5, entry(3, { date: "soon" })], users: [{ id: id(1) }] }, budget: { total: "x", limits: { Food: -5, Rent: 10 } } }), TABLES);
    expect([b.rows.expenses.length, b.broken, b.rows.users, b.budget]).toEqual([1, 4, undefined, { total: 0, limits: { Rent: 10 } }]);
    expect(b.rows.expenses[0]).not.toHaveProperty("evil");
    expect(b.rows.expenses[0]).not.toHaveProperty("user_id");
  });
});

it("shows the offered categories in the language of the app, and own names as they were typed", () => {
  expect(["Food", "Travel", "Pets"].map(isOurs)).toEqual([true, true, true]);
  expect(["Temple", "", undefined].map(isOurs)).toEqual([false, false, false]);
});

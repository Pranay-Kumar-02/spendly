// The real client against the stand-in database: what is saved, what is refused, and what waits offline.
import { afterEach, beforeAll, afterAll, beforeEach, describe, expect, it } from "vitest";
import { createBackend } from "../dev/backend/server.js";
import { makeClient } from "../src/data/client.js";
import { createStore } from "../src/data/store.js";
import { forgetAll, kept } from "../src/data/device.js";
import { today, addDays } from "../src/lib/dates.js";

let backend;
let url;
let stop;
beforeAll(async () => { backend = await createBackend(); url = await backend.listen(); });
afterAll(() => backend.close());

const until = async (test) => {
  for (let i = 0; i < 400; i++) { if (test()) return; await new Promise((r) => setTimeout(r, 10)); }
  throw new Error("waited too long");
};
let count = 0;
async function person() {
  const client = makeClient(url, "public", { persistSession: false, autoRefreshToken: false, storageKey: `t${++count}` });
  const store = createStore(client);
  stop = store.start();
  await client.auth.signUp({ email: `p${count}@example.test`, password: "made-up-1" });
  await until(() => store.get().status === "ready" && !store.get().refreshing);
  return { client, store, id: store.get().user.id, add: store.actions };
}
beforeEach(() => backend.setDown(false));
afterEach(async () => { stop?.(); await forgetAll(); });

const food = (amount, date = today()) => ({ amount, date, category: "Food", description: "" });

describe("saving", () => {
  it("starts empty, with no invented budget", async () => {
    const { store } = await person();
    expect(store.get().budget).toEqual({ total: 0, limits: {} });
    expect(store.get().rows.expenses).toEqual([]);
  });
  it("throws when the server refuses, and shows nothing as saved", async () => {
    const { store, add } = await person();
    await expect(add.addEntry("expenses", food(-5))).rejects.toMatchObject({ kind: "refused" });
    await expect(add.save("goals", null, { name: "x", target: 0 })).rejects.toMatchObject({ kind: "refused" });
    expect(store.get().rows.expenses).toEqual([]);
    expect(store.get().rows.goals).toEqual([]);
  });
  it("changes, deletes and puts back the same row", async () => {
    const { store, add } = await person();
    const { row } = await add.addEntry("expenses", food(20));
    await add.save("expenses", row.id, { amount: 25.5 });
    const now = store.get().rows.expenses[0];
    expect(now.amount).toBe(25.5);
    const undo = await add.remove("expenses", { ...now, kind: "expenses" }); // Home shows rows with a label of its own
    expect(store.get().rows.expenses).toEqual([]);
    await undo();
    expect(store.get().rows.expenses).toEqual([now]);
  });
  it("keeps the budget and the limits in one place", async () => {
    const { store, add } = await person();
    await add.saveBudget({ total: 30000, limits: { Food: 5000 } });
    await add.refresh();
    expect(store.get().budget).toEqual({ total: 30000, limits: { Food: 5000 } });
  });
  it("tells the person when the session has ended", async () => {
    const { client, store } = await person();
    await client.auth.signOut();
    await until(() => store.get().status === "signedOut");
    expect(store.get().rows.expenses).toEqual([]);
    await expect(store.actions.addEntry("expenses", food(5))).rejects.toMatchObject({ kind: "signedOut" });
  });
});

describe("adding several at once", () => {
  const list = () => [{ table: "expenses", values: food(20) }, { table: "income", values: { amount: 500, date: today(), type: "Other", description: "" } }, { table: "expenses", values: food(150) }];
  it("stores expenses and income together, and each can be taken back", async () => {
    const { store, add } = await person();
    const { stored, waiting, failed } = await add.addTogether(list());
    expect([stored.length, waiting, failed]).toEqual([3, 0, []]);
    expect(store.get().rows.expenses.map((r) => r.amount).sort()).toEqual([150, 20]);
    for (const { table, id } of stored) await add.remove(table, { id });
    await add.refresh();
    expect([store.get().rows.expenses.length, store.get().rows.income.length]).toEqual([0, 0]);
  });
  it("waits on the device without a connection, and is sent once", async () => {
    const { store, add } = await person();
    backend.setDown(true);
    expect((await add.addTogether(list())).waiting).toBe(3);
    expect(store.get().rows.expenses.every((r) => r.waiting)).toBe(true);
    backend.setDown(false);
    await add.refresh();
    await add.refresh();
    expect(store.get().rows.expenses.map((r) => [r.amount, Boolean(r.waiting)]).sort()).toEqual([[150, false], [20, false]]);
    expect(store.get().rows.income).toHaveLength(1);
  });
  it("says which ones the server refused, and keeps the others", async () => {
    const { store, add } = await person();
    const some = list();
    some[1].values.date = "not a day";
    const { stored, failed, problem } = await add.addTogether(some);
    expect([stored.length, failed, problem.kind]).toEqual([2, [1], "refused"]);
    expect(store.get().rows.income).toEqual([]);
  });
});

describe("loading", () => {
  it("reads more than 1,000 rows", async () => {
    const { store, id, add } = await person();
    await backend.db.query("insert into expenses (user_id, amount, category, date) select $1, 1, 'Food', current_date - (n % 300) from generate_series(1, 2050) n", [id]);
    await add.refresh();
    expect(store.get().rows.expenses).toHaveLength(2050);
    expect(new Set(store.get().rows.expenses.map((r) => r.id)).size).toBe(2050);
  });
  it("books a due subscription once, even when two devices open the app together", async () => {
    const { store, id, add } = await person();
    await add.save("subscriptions", null, { name: "Music", amount: 119, category: "Entertainment", cycle: "Monthly", next_date: addDays(today(), -2), billing_day: 5 });
    const other = makeClient(url, "public", { persistSession: false, autoRefreshToken: false, storageKey: "second" });
    await other.auth.signInWithPassword({ email: `p${count}@example.test`, password: "made-up-1" });
    await Promise.all([add.refresh(), other.rpc("post_due_subscriptions", { today: today() })]);
    const { rows } = await backend.db.query("select count(*)::int n from expenses where user_id = $1", [id]);
    expect(rows[0].n).toBe(1);
    expect(store.get().rows.subscriptions[0].next_date > today()).toBe(true);
  });
  it("splits an expense: the own share stays an expense, the rest is open until it is settled", async () => {
    const { store, add } = await person();
    const { row } = await add.addEntry("expenses", food(1200));
    const own = { amount: 400, category: "Food", description: "Dinner", date: today() };
    await add.split({ row, expense: own, others: [{ person: "Ravi", amount: 400 }, { person: "Asha", amount: 400 }] });
    await add.refresh();
    expect(store.get().rows.expenses).toMatchObject([{ id: row.id, amount: 400 }]);
    expect(store.get().rows.shares.map((x) => [x.person, x.amount, x.owed_to_me, x.note, x.settled]).sort()).toEqual([["Asha", 400, true, "Dinner", false], ["Ravi", 400, true, "Dinner", false]]);
    await add.settle(store.get().rows.shares.map((x) => x.id));
    await add.split({ expense: { ...own, amount: 90 }, others: [{ person: "Ravi", amount: 90 }], toMe: false });
    await add.refresh();
    expect(store.get().rows.shares.filter((x) => !x.settled)).toMatchObject([{ person: "Ravi", amount: 90, owed_to_me: false }]);
    expect(store.get().rows.expenses).toHaveLength(2);
  });
  it("leaves nothing behind when the expense of a split bill is refused", async () => {
    const { store, id, add } = await person();
    await expect(add.split({ expense: { ...food(0) }, others: [{ person: "Ravi", amount: 5 }] })).rejects.toThrow();
    expect((await backend.db.query("select 1 from shares where user_id = $1", [id])).rows).toEqual([]);
    expect(store.get().rows.shares).toEqual([]);
  });
  it("works with a database that does not know shared bills yet", async () => {
    const { store, add } = await person();
    await backend.db.query("alter table shares rename to later");
    try {
      await add.addEntry("expenses", food(7));
      await add.refresh();
      expect(store.get()).toMatchObject({ status: "ready", stale: false, rows: { shares: [] } });
      await add.clearData();
      expect(store.get().rows.expenses).toEqual([]);
    } finally { await backend.db.query("alter table later rename to shares"); }
  });
  it("does not undo a change made while it was loading", async () => {
    const { store, add } = await person();
    const slow = add.refresh();
    await add.addEntry("expenses", food(7));
    await slow;
    expect(store.get().rows.expenses).toHaveLength(1);
  });
  it("asks once per table, at the same time", async () => {
    const { add } = await person();
    backend.log.length = 0;
    await add.refresh();
    expect(backend.log.length).toBeLessThanOrEqual(12);
  });
});

describe("without a connection", () => {
  it("keeps a new expense and sends it once when the connection is back", async () => {
    const { store, id, add } = await person();
    backend.setDown(true);
    const { waiting } = await add.addEntry("expenses", food(42));
    expect(waiting).toBe(true);
    expect(store.get().rows.expenses[0]).toMatchObject({ amount: 42, waiting: true });
    await expect(add.save("goals", null, { name: "x", target: 5 })).rejects.toMatchObject({ kind: "offline" });
    backend.setDown(false);
    await add.refresh();
    await add.refresh();
    expect(store.get().rows.expenses).toMatchObject([{ amount: 42 }]);
    expect(store.get().rows.expenses[0].waiting).toBeUndefined();
    expect((await backend.db.query("select count(*)::int n from expenses where user_id = $1", [id])).rows[0].n).toBe(1);
  });
  it("can change or remove an entry that is still waiting", async () => {
    const { store, id, add } = await person();
    backend.setDown(true);
    await add.addEntry("expenses", food(1));
    await add.addEntry("expenses", food(2));
    const [two, one] = store.get().rows.expenses;
    await add.save("expenses", two.id, { amount: 3 });
    await add.remove("expenses", one);
    backend.setDown(false);
    await add.refresh();
    expect((await backend.db.query("select amount::int a from expenses where user_id = $1", [id])).rows).toEqual([{ a: 3 }]);
  });
  it("deletes the account everywhere, and keeps it when the server cannot be reached", async () => {
    const { store, client, id, add } = await person();
    const other = await person();
    await add.addEntry("expenses", food(12));
    await other.add.addEntry("expenses", food(34));
    backend.setDown(true);
    await add.addEntry("income", { amount: 9, date: today(), type: "Salary" });
    await expect(add.deleteAccount()).rejects.toMatchObject({ kind: "offline" });
    expect(store.get().rows.expenses).toHaveLength(1);
    backend.setDown(false);
    await add.deleteAccount();
    expect(store.get()).toMatchObject({ status: "signedOut", user: null });
    expect([await kept(`copy:${id}`), await kept(`queue:${id}`)]).toEqual([undefined, undefined]);
    const left = (await backend.db.query("select user_id from expenses where user_id in ($1, $2)", [id, other.id])).rows;
    expect(left).toEqual([{ user_id: other.id }]);
    const { error } = await client.auth.signInWithPassword({ email: `p${count - 1}@example.test`, password: "made-up-1" });
    expect(error.code).toBe("invalid_credentials");
  });
  it("refuses to sign out while something is waiting, so nothing is lost", async () => {
    const { store, id, add } = await person();
    backend.setDown(true);
    await add.addEntry("income", { amount: 9, date: today(), type: "Salary" });
    await expect(add.signOut()).rejects.toMatchObject({ kind: "offline" });
    expect(await kept(`queue:${id}`)).toHaveLength(1);
    backend.setDown(false);
    await add.signOut();
    expect(store.get().status).toBe("signedOut");
    expect(await kept(`copy:${id}`)).toBeUndefined();
    expect((await backend.db.query("select count(*)::int n from income where user_id = $1", [id])).rows[0].n).toBe(1);
  });
});

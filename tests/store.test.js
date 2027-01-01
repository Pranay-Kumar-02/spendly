// The real client against the stand-in database: what is saved, what is refused, and what waits offline.
import { afterEach, beforeAll, afterAll, beforeEach, describe, expect, it } from "vitest";
import { createBackend } from "../dev/backend/server.js";
import { makeClient } from "../src/data/client.js";
import { overview } from "../src/lib/accounts.js";
import { REFUND } from "../src/lib/shares.js";
import { afterBuying } from "../src/lib/shopping.js";
import { TABLES } from "../src/data/api.js";
import { createStore } from "../src/data/store.js";
import { makeBackup, missing, readBackup } from "../src/lib/backup.js";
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
  const email = `p${count}@example.test`;
  await client.auth.signUp({ email, password: "made-up-1" });
  await client.auth.verifyOtp({ email, token: backend.codeFor(email), type: "signup" });
  await until(() => store.get().status === "ready" && !store.get().refreshing);
  return { client, store, id: store.get().user.id, add: store.actions };
}
beforeEach(() => backend.setDown(false));
afterEach(async () => { stop?.(); await forgetAll(); });

const food = (amount, date = today()) => ({ amount, date, category: "Food", description: "" });

describe("looking at the server again", () => {
  it("keeps everything that is still the same, so that nothing is summed up and drawn again", async () => {
    const { store, add } = await person();
    await add.addEntry("expenses", food(40));
    await add.addEntry("expenses", food(50));
    await add.refresh();
    const before = store.get();
    await add.refresh();
    const after = store.get();
    for (const part of ["rows", "budget", "settings", "family"]) expect(after[part]).toBe(before[part]);
  });
  it("takes over what another device changed, added or removed", async () => {
    const { store, add, id } = await person();
    for (const amount of [40, 50, 60]) await add.addEntry("expenses", food(amount));
    await add.refresh();
    const before = store.get().rows;
    const row = (amount) => before.expenses.find((r) => r.amount === amount);
    await backend.db.query("update expenses set amount = 45 where id = $1", [row(40).id]);
    await backend.db.query("delete from expenses where id = $1", [row(50).id]);
    await backend.db.query("insert into expenses (user_id, amount, category, date) values ($1, 70, 'Food', $2)", [id, today()]);
    await add.refresh();
    const after = store.get().rows;
    expect(after.expenses.map((r) => r.amount).sort()).toEqual([45, 60, 70]);
    expect(after.expenses.find((r) => r.amount === 60)).toBe(row(60)); // the untouched one is not drawn again
    expect(after.income).toBe(before.income);
    expect((await kept(`copy:${id}`)).rows.expenses.map((r) => r.amount).sort()).toEqual([45, 60, 70]);
  });
});

describe("a family budget", () => {
  const month = today().slice(0, 7);
  const two = async () => {
    const asha = await person();
    const ravi = await person();
    await asha.add.family("family_create", { family_name: "Home", person: "Asha", monthly: 1000 });
    const { code } = await asha.add.family("family_invite");
    await ravi.add.family("family_join", { invite: code, person: "Ravi" });
    return { asha, ravi };
  };
  it("shares the chosen categories by itself, and nothing that was bought before", async () => {
    const { asha, ravi } = await two();
    await ravi.add.family("family_share", { names: ["Food"] });
    const { id } = ravi.store.get().family;
    expect((await ravi.add.addEntry("expenses", food(40))).row.family_id).toBe(id);
    expect((await ravi.add.addEntry("expenses", { ...food(5), family_id: null })).row.family_id).toBe(null); // the person's own word counts more
    expect((await ravi.add.addEntry("expenses", { ...food(9), category: "Health" })).row.family_id).toBe(null);
    expect((await ravi.add.addEntry("expenses", food(8, addDays(today(), -40)))).row.family_id).toBe(null);
    await ravi.add.addTogether([{ table: "expenses", values: food(60) }, { table: "expenses", values: { ...food(3), category: "Rent" } }, { table: "income", values: { amount: 1, type: "Salary", date: today() } }]);
    expect((await asha.add.familyMonth(month)).map((r) => r.amount).sort()).toEqual([40, 60]);
    await asha.add.refresh();
    expect(asha.store.get().family.members.map((x) => x.name)).toEqual(["Asha", "Ravi"]);
    expect(asha.store.get().rows.expenses).toEqual([]); // the others' expenses are not one's own
  });
  it("sends what waited, also when the person was taken out in the meantime", async () => {
    const { asha, ravi } = await two();
    await ravi.add.family("family_share", { names: ["Food"] });
    backend.setDown(true);
    await ravi.add.addEntry("expenses", food(40));
    expect(ravi.store.get().rows.expenses[0].family_id).toBe(ravi.store.get().family.id);
    backend.setDown(false);
    await asha.add.refresh();
    await asha.add.family("family_leave", { member: asha.store.get().family.members.find((x) => !x.me).id });
    await ravi.add.refresh();
    expect(ravi.store.get().family).toBe(null);
    expect(ravi.store.get().rows.expenses).toMatchObject([{ amount: 40, family_id: null }]);
    expect(ravi.store.get().rows.expenses[0].waiting).toBeUndefined();
  });
  it("keeps the family in the copy for offline, and works with a database that has no families yet", async () => {
    const { asha } = await two();
    expect((await kept(`copy:${asha.id}`)).family.name).toBe("Home");
    await backend.db.exec("alter function my_family() rename to not_yet");
    try {
      await asha.add.refresh();
      expect(asha.store.get()).toMatchObject({ status: "ready", stale: false, family: false });
    } finally { await backend.db.exec("alter function not_yet() rename to my_family"); }
  });
  it("takes a family out of a backup for somebody else", async () => {
    const { asha, ravi } = await two();
    await asha.add.addEntry("expenses", { ...food(70), family_id: asha.store.get().family.id });
    const file = readBackup(makeBackup(asha.store.get(), "2"), TABLES);
    expect(file.rows.expenses[0].family_id).toBe(asha.store.get().family.id);
    expect((await missing(file, ravi.store.get())).rows.expenses[0].family_id).toBeUndefined();
  });
});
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
  it("takes a refund off the expense, and removes an expense that comes back as a whole", async () => {
    const { store, add } = await person();
    const account = await add.save("accounts", null, { name: "Bank", kind: "Bank", balance: 5000 });
    const put = async (amount) => (await add.addEntry("expenses", { ...food(amount), description: "Shoes", account_id: account.id })).row;
    const back = (row, amount) => add.split({ row, expense: { category: "Food", description: "Shoes", date: row.date, account_id: account.id, amount: row.amount - amount }, others: [{ person: "Shoe shop", amount }], note: REFUND, date: "2026-12-01" });
    const [part, all] = [await put(1500), await put(800)];
    await back(part, 500);
    await back(all, 800);
    await add.refresh();
    const { expenses, shares, accounts } = store.get().rows;
    expect(expenses).toMatchObject([{ id: part.id, amount: 1000 }]);
    expect(shares.map((x) => [x.amount, x.note, x.date, x.owed_to_me]).sort()).toEqual([[500, "Refund", "2026-12-01", true], [800, "Refund", "2026-12-01", true]]);
    expect(overview({ accounts, expenses, income: [] }, today()).sum).toBe(2700); // nothing has come back yet
  });
  it("keeps the shopping list and the wishes, also after loading again", async () => {
    const { store, add } = await person();
    const atta = await add.save("shopping", null, { name: "Atta", quantity: "5 kg" });
    expect(atta).toMatchObject({ wanted: true, price: 0, bought: {} });
    await add.save("shopping", atta.id, afterBuying(atta, 285.5, "2026-12-05"));
    const wish = await add.save("wishes", null, { name: "Headphones", price: 3500, wait_until: "2026-12-20" });
    await add.save("wishes", wish.id, { state: "dropped", done_on: "2026-12-21" });
    await add.refresh();
    expect(store.get().rows).toMatchObject({ shopping: [{ wanted: false, price: 285.5, bought: { "2026-12-05": { price: 285.5, quantity: "5 kg" } } }], wishes: [{ state: "dropped", price: 3500, wait_until: "2026-12-20", done_on: "2026-12-21" }] });
    await expect(add.save("wishes", wish.id, { state: "stolen" })).rejects.toThrow();
  });
  it("gives a category another name in every expense and in the budget", async () => {
    const { store, add } = await person();
    await add.addMany("expenses", [{ ...food(5), category: "Pet" }, { ...food(6), category: "Pet" }, food(7)]);
    await add.saveBudget({ total: 900, limits: { Pet: 300, Food: 100 } });
    await add.renameCategory("Pet", "Pets");
    expect(store.get().rows.expenses.map((r) => r.category).sort()).toEqual(["Food", "Pets", "Pets"]);
    expect(store.get().budget).toEqual({ total: 900, limits: { Pets: 300, Food: 100 } });
    await add.renameCategory("Pets", "Food"); // the limit that is there stays
    await add.refresh();
    expect(store.get().rows.expenses.every((r) => r.category === "Food")).toBe(true);
    expect(store.get().budget.limits).toEqual({ Food: 100 });
  });
  it("changes many entries at once, and takes it back", async () => {
    const { store, add } = await person();
    const trip = await add.save("trips", null, { name: "Goa", budget: 0, start_date: today(), end_date: today() });
    const list = [];
    for (let i = 1; i <= 130; i++) list.push({ table: "expenses", values: { ...food(i), category: i % 2 ? "Food" : "Other" } });
    await add.addTogether(list);
    const ids = store.get().rows.expenses.filter((r) => r.amount > 5).map((r) => r.id);
    const back = await add.changeMany("expenses", ids, { category: "Groceries", trip_id: trip.id });
    const count = (test) => store.get().rows.expenses.filter(test).length;
    expect([count((r) => r.category === "Groceries" && r.trip_id === trip.id), count((r) => r.category === "Food"), count((r) => r.category === "Other")]).toEqual([125, 3, 2]);
    await back();
    const right = () => expect([count((r) => r.category === "Food" && !r.trip_id), count((r) => r.category === "Other" && !r.trip_id)]).toEqual([65, 65]);
    right();
    await add.refresh();
    right();
  });
  it("deletes many entries at once, and puts them back as they were", async () => {
    const { store, add } = await person();
    await add.addTogether([1, 2, 3, 4].map((i) => ({ table: "income", values: { amount: i, type: "Other", description: `n${i}`, date: addDays(today(), -i) } })));
    const before = store.get().rows.income;
    const back = await add.removeMany("income", before.slice(0, 3).map((r) => r.id));
    expect(store.get().rows.income.map((r) => r.amount)).toEqual([4]);
    await back();
    expect(store.get().rows.income).toEqual(before);
    await add.refresh();
    expect(store.get().rows.income).toEqual(before);
  });
  it("restores a backup into the same account and into another one, and twice does no harm", async () => {
    const { store, add } = await person();
    const account = await add.save("accounts", null, { name: "Purse", kind: "Cash", balance: 500, balance_at: "2026-01-01T00:00:00Z" });
    await add.addEntry("expenses", { ...food(20), account_id: account.id });
    await add.addEntry("income", { amount: 90, type: "Salary", description: "", date: today() });
    await add.save("goals", null, { name: "Bike", target: 100, saved: 5 });
    await add.save("helpers", null, { name: "Milk", kind: "Milk", monthly: false, amount: 60, usual: 1, free_days: 0, start_date: today(), days: { [today()]: 2 } });
    await add.save("subscriptions", null, { name: "Music", amount: 119, category: "Entertainment", cycle: "Monthly", next_date: addDays(today(), 3), billing_day: 3 });
    await add.saveBudget({ total: 900, limits: { Food: 100 } });
    await add.refresh();
    const file = readBackup(makeBackup(store.get(), "2.0.0"), TABLES);
    const before = structuredClone(store.get().rows);
    const balance = overview(store.get().rows, today()).sum;
    await add.clearData();
    const lost = await missing(file, store.get());
    expect(lost.count).toBe(6);
    expect(await add.restore(lost)).toEqual([]);
    expect(store.get().rows).toEqual(before);
    expect(store.get().budget).toEqual({ total: 900, limits: { Food: 100 } });
    expect((await missing(file, store.get())).count).toBe(0);
    await add.restore(lost); // the same button twice
    expect(store.get().rows).toEqual(before);
    stop();
    const second = await person();
    expect(await second.add.restore(await missing(file, second.store.get()))).toEqual([]);
    expect(second.store.get().rows.expenses).toHaveLength(1);
    expect(second.store.get().rows.expenses[0].id).not.toBe(before.expenses[0].id);
    expect(overview(second.store.get().rows, today()).sum).toBe(balance);
  });
  it("keeps only what is open when nothing of a shared bill was for the person", async () => {
    const { store, add } = await person();
    await add.split({ expense: food(0), others: [{ person: "Ravi", amount: 60 }, { person: "Asha", amount: 40 }] });
    expect(store.get().rows.shares.map((x) => [x.person, x.amount, x.owed_to_me]).sort()).toEqual([["Asha", 40, true], ["Ravi", 60, true]]);
    expect(store.get().rows.expenses).toEqual([]);
  });
  it("leaves nothing behind when the expense of a split bill is refused", async () => {
    const { store, id, add } = await person();
    await expect(add.split({ expense: { ...food(-5) }, others: [{ person: "Ravi", amount: 5 }] })).rejects.toThrow();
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
  it("works with a database that does not know accounts yet, and sends the entries without them", async () => {
    const { store, id, add } = await person();
    await backend.db.exec("alter table accounts rename to later; alter table expenses rename account_id to later_id");
    backend.forget();
    try {
      await add.refresh();
      expect(store.get()).toMatchObject({ status: "ready", stale: false, rows: { accounts: [] } });
      await add.addEntry("expenses", { ...food(7), account_id: crypto.randomUUID() });
      await add.addTogether([{ table: "expenses", values: { ...food(8), account_id: crypto.randomUUID() } }]);
      expect((await backend.db.query("select amount::int a from expenses where user_id = $1 order by 1", [id])).rows).toEqual([{ a: 7 }, { a: 8 }]);
    } finally { await backend.db.exec("alter table later rename to accounts; alter table expenses rename later_id to account_id"); backend.forget(); }
  });
  it("works with a database that knows accounts but no trips and no trials yet", async () => {
    const { store, id, add } = await person();
    await backend.db.exec("alter table trips rename to later; alter table expenses rename trip_id to later_id; alter table subscriptions rename trial_ends to later_on");
    backend.forget();
    try {
      await add.refresh();
      expect(store.get()).toMatchObject({ status: "ready", stale: false, rows: { trips: [] } });
      const account = crypto.randomUUID();
      await add.addEntry("expenses", { ...food(7), account_id: account, trip_id: crypto.randomUUID() });
      expect((await backend.db.query("select account_id from expenses where user_id = $1", [id])).rows).toEqual([{ account_id: account }]);
      await add.save("subscriptions", null, { name: "Films", amount: 299, cycle: "Monthly", category: "Other", next_date: "2099-01-01", billing_day: 1, trial_ends: "2099-01-01" });
      expect(store.get().rows.subscriptions).toHaveLength(1);
    } finally { await backend.db.exec("alter table later rename to trips; alter table expenses rename later_id to trip_id; alter table subscriptions rename later_on to trial_ends"); backend.forget(); }
  });
  it("works with a database that does not know the newest tables yet", async () => {
    const { store, id, add } = await person();
    const rename = (from, to) => backend.db.exec(["helpers", "vehicles", "renewals", "shopping", "wishes"].map((x) => `alter table ${from}${x} rename to ${to}${x}`).join(";"));
    await rename("", "later_");
    await backend.db.exec("alter table expenses rename odometer to later_odometer; alter table expenses rename vehicle_id to later_vehicle");
    backend.forget();
    try {
      await add.refresh();
      expect(store.get()).toMatchObject({ status: "ready", stale: false, rows: { helpers: [], vehicles: [], renewals: [], shopping: [], wishes: [] } });
      const trip = crypto.randomUUID();
      await add.addEntry("expenses", { ...food(500), trip_id: trip, vehicle_id: crypto.randomUUID(), odometer: 1000, litres: 5, full_tank: true });
      expect((await backend.db.query("select amount::int a, trip_id from expenses where user_id = $1", [id])).rows).toEqual([{ a: 500, trip_id: trip }]);
    } finally {
      await rename("later_", "");
      await backend.db.exec("alter table expenses rename later_odometer to odometer; alter table expenses rename later_vehicle to vehicle_id");
      backend.forget();
    }
  });
  it("keeps the days of a helper and the litres of a fill, also after loading again", async () => {
    const { store, add } = await person();
    const milk = await add.save("helpers", null, { name: "Milk", kind: "Milk", monthly: false, amount: 62, usual: 1.5, start_date: "2026-11-01" });
    await add.save("helpers", milk.id, { days: { "2026-12-05": 0 }, paid: { "2026-11": 2790 } });
    const car = await add.save("vehicles", null, { name: "Car", kind: "Car", fuel: "Petrol", service_every: 10000, service_at: 0 });
    await add.addEntry("expenses", { ...food(3000), vehicle_id: car.id, odometer: 20500, litres: 30.25, full_tank: true });
    await add.refresh();
    const { helpers, expenses } = store.get().rows;
    expect(helpers[0]).toMatchObject({ usual: 1.5, amount: 62, free_days: 0, days: { "2026-12-05": 0 }, paid: { "2026-11": 2790 } });
    expect(expenses[0]).toMatchObject({ vehicle_id: car.id, odometer: 20500, litres: 30.25, full_tank: true });
  });
  it("puts many expenses into a trip and takes them out again", async () => {
    const { store, id, add } = await person();
    const trip = await add.save("trips", null, { name: "Goa", budget: 0, start_date: "2026-12-01", end_date: "2026-12-05" });
    await add.addTogether(Array.from({ length: 120 }, (_, i) => ({ table: "expenses", values: food(i + 1) })));
    const ids = store.get().rows.expenses.map((r) => r.id);
    await add.pack(trip.id, ids);
    expect(store.get().rows.expenses.every((r) => r.trip_id === trip.id)).toBe(true);
    await add.pack(trip.id, [], ids.slice(0, 20));
    expect((await backend.db.query("select count(*)::int n from expenses where user_id = $1 and trip_id = $2", [id, trip.id])).rows).toEqual([{ n: 100 }]);
    expect(store.get().rows.expenses.filter((r) => r.trip_id === trip.id)).toHaveLength(100);
  });
  it("keeps the balance of an account through adding, changing, deleting, splitting and moving", async () => {
    const { store, add } = await person();
    const make = (name, balance) => add.save("accounts", null, { name, kind: "Bank", balance, balance_at: new Date(Date.now() - 1000).toISOString() });
    const [bank, cash] = [await make("Bank", 1000), await make("Purse", 50)];
    const now = async () => { await add.refresh(); const { list } = overview(store.get().rows, today()); return [bank, cash].map((x) => list.find((a) => a.id === x.id)?.now); };
    const { row } = await add.addEntry("expenses", { ...food(300), account_id: bank.id });
    await add.addTogether([{ table: "income", values: { amount: 20, type: "Other", date: today(), account_id: cash.id } }, { table: "expenses", values: food(5) }]);
    expect(await now()).toEqual([700, 70]);
    await add.save("expenses", row.id, { amount: 400 });
    expect(await now()).toEqual([600, 70]);
    await add.split({ row: { ...row, amount: 400 }, expense: { ...food(100) }, others: [{ person: "Ravi", amount: 300 }] });
    expect(await now()).toEqual([600, 70]); // the whole dinner was paid from it
    await add.move(bank.id, cash.id, 150.5);
    expect(await now()).toEqual([449.5, 220.5]);
    await (await add.remove("accounts", bank))(); // deleted and put back
    expect(await now()).toEqual([449.5, 220.5]);
    await add.remove("expenses", store.get().rows.expenses.find((r) => r.id === row.id));
    expect((await now())[0]).toBe(549.5);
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
    expect(backend.log.length).toBeLessThanOrEqual(20);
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
  it("changes and deletes many entries that are still waiting, also after some of them were sent", async () => {
    const { store, add } = await person();
    await add.addEntry("expenses", food(1));
    backend.setDown(true);
    for (const n of [2, 3]) await add.addEntry("expenses", food(n));
    const ids = store.get().rows.expenses.filter((r) => r.waiting).map((r) => r.id);
    const back = await add.changeMany("expenses", ids, { category: "Health" });
    expect(store.get().rows.expenses.filter((r) => r.category === "Health")).toHaveLength(2);
    await expect(add.changeMany("expenses", store.get().rows.expenses.map((r) => r.id), { category: "Rent" })).rejects.toThrow(); // one of them is on the server
    expect(store.get().rows.expenses.filter((r) => r.category === "Rent")).toHaveLength(0); // so none has changed
    backend.setDown(false);
    await until(() => !store.get().refreshing);
    await add.refresh();
    expect(store.get().rows.expenses.some((r) => r.waiting)).toBe(false);
    await back();
    expect(store.get().rows.expenses.map((r) => r.category)).toEqual(["Food", "Food", "Food"]);
    backend.setDown(true);
    await add.addEntry("expenses", food(4));
    const undo = await add.removeMany("expenses", store.get().rows.expenses.filter((r) => r.waiting).map((r) => r.id));
    expect(store.get().rows.expenses).toHaveLength(3);
    await undo();
    expect(store.get().rows.expenses.filter((r) => r.waiting)).toHaveLength(1);
    await expect(add.removeMany("expenses", store.get().rows.expenses.map((r) => r.id))).rejects.toThrow();
    expect(store.get().rows.expenses).toHaveLength(4);
    expect(await kept(`queue:${store.get().user.id}`)).toHaveLength(1);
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

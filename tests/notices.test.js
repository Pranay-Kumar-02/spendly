import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import model from "../src/ai/model.json";
import { learn, makeSorter, understandNotice } from "../src/ai/talk.js";
import { createCaught } from "../src/data/caught.js";
import { sortOut } from "../src/lib/notices.js";

const ai = { understandNotice, learn, sort: makeSorter(model) };
const at = new Date(2026, 11, 24, 13, 0).getTime();
const GPAY = "com.google.android.apps.nbu.paisa.user";
const PHONEPE = "com.phonepe.app";
const NOTHING = { rows: { expenses: [], income: [] }, ai, lesson: null, auto: true };
const START = { seen: [], ask: [] };
let count = 0;
const newId = () => `id-${++count}`;
const sms = (text, more) => ({ id: `s${++count}`, app: "sms", sms: true, title: "VM-HDFCBK", text, at, ...more });
const gpay = (title, more) => ({ id: `g${++count}`, app: GPAY, title, text: "", at, ...more });
const run = (items, past = START, how = {}) => sortOut(items, past, { ...NOTHING, newId, ...how });
const all = ({ add, ask }) => [...add, ...ask];
const debit = (amount, to, ref) => `Rs.${amount}.00 debited from A/c XX1234 on 24-12-26 to ${to} via UPI Ref ${ref}`;

describe("payments from notifications", () => {
  const cases = readFileSync("tests/data/notices.txt", "utf8").split(/\r?\n/).filter((x) => x && !x.startsWith("#"));
  it.each(cases)("%s", (line) => {
    const [from, wanted] = line.split(" => ");
    const [app, isSms, title, text] = from.split("|");
    const found = all(run([{ id: "1", app, sms: Boolean(isSms), title, text, at }]));
    if (wanted === "nothing") { expect(found).toEqual([]); return; }
    const [, sign, amount, name] = /^([+-])(\S+) (.*)$/.exec(wanted);
    expect(found).toHaveLength(1);
    expect([found[0].label.startsWith("+") ? "+" : "-", found[0].amount, found[0].description, found[0].date]).toEqual([sign, +amount, name, "2026-12-24"]);
  });
  it("adds a clear payment by itself, and asks about the rest", () => {
    const { add, ask } = run([sms(debit(340, "SWIGGY", 635912345678)), gpay("Ravi Kumar paid you ₹500", { at: at + 1 })]);
    expect(add).toMatchObject([{ amount: 340, label: "Food" }]);
    expect(ask).toMatchObject([{ amount: 500, sure: false }]);
    expect(run([sms(debit(340, "SWIGGY", 635912345678))], START, { auto: false }).add).toEqual([]);
  });
  it("asks when an SMS is not signed by a bank, whatever it says", () => {
    const { add, ask } = run([sms(debit(340, "SWIGGY", 635912345678), { title: "Ravi" })]);
    expect([add.length, ask.length]).toEqual([0, 1]);
  });
  it("keeps the direction, whatever was learned from the name, and asks when only one word is known", () => {
    const lesson = learn({ income: [], expenses: [{ description: "Tea with Ravi", category: "Food" }, { description: "Meena Devi", category: "Rent" }] });
    const [got] = all(run([gpay("Ravi Kumar paid you ₹500")], START, { lesson }));
    expect(got).toMatchObject({ amount: 500, label: "+Other" });
    const { add, ask } = run([gpay("₹2,000 paid to Ravi"), gpay("₹900 paid to Meena Devi", { at: at + 1 })], START, { lesson });
    expect([add.map((x) => x.label), ask.map((x) => x.description)]).toEqual([["Rent"], ["Ravi"]]);
  });
  it("counts one payment once, however many apps tell of it", () => {
    const items = [sms(debit(340, "SWIGGY", 635912345678)), gpay("₹340 paid to Swiggy", { at: at + 20000 }), { ...gpay("Paid ₹340 to Swiggy", { at: at + 40000 }), app: PHONEPE }];
    expect(all(run(items))).toHaveLength(1);
    const first = run(items.slice(0, 1));
    expect(all(run(items.slice(1), first)).length - first.ask.length).toBe(0); // also when they come later
  });
  it("counts two payments of the same amount twice", () => {
    const two = [sms(debit(20, "CHAI POINT", 635912345678)), gpay("₹20 paid to Chai Point", { at: at + 5000 }), sms(debit(20, "CHAI POINT", 635912349999), { at: at + 120000 }), gpay("₹20 paid to Chai Point", { at: at + 125000 })];
    expect(all(run(two))).toHaveLength(2);
    expect(all(run([gpay("₹20 paid to Chai Point"), gpay("₹20 paid to Chai Point", { at: at + 3600000 })]))).toHaveLength(2);
  });
  it("takes the name from the app that knows it", () => {
    const { add, ask } = run([sms("Your A/c XX1234 is debited for Rs 340.00 on 24-12-26. Avl Bal Rs 2,000"), gpay("₹340 paid to Swiggy", { at: at + 9000 })]);
    expect([...add, ...ask]).toMatchObject([{ description: "Swiggy", label: "Food", amount: 340 }]);
  });
  it("shows what was typed in by hand as already recorded, but not what it added itself", () => {
    const rows = { income: [], expenses: [{ date: "2026-12-24", amount: 340 }] };
    expect(run([sms(debit(340, "SWIGGY", 635912345678))], START, { rows })).toMatchObject({ add: [], ask: [{ known: true, off: true }] });
    const first = run([sms(debit(340, "SWIGGY", 635912345678))]);
    expect(run([sms(debit(340, "SWIGGY", 635912340000), { at: at + 7200000 })], first, { rows }).add).toHaveLength(1);
  });
  it.each([
    "Rs.12450.00 debited from A/c XX1234 on 24-12-26 to CRED Club via UPI Ref 635912345999",
    "Rs.12450.00 debited from A/c XX1234 on 24-12-26 to CRED CREDIT CARD BILL via UPI Ref 635912345999",
    "Dear Customer, payment of INR 8,000 has been credited to your HDFC Bank Credit Card 4455",
    "Rs.10000.00 transferred to your own account XX9001 from A/c XX1234 on 24-12-26",
  ])("leaves money that only moves unticked: %s", (text) => {
    expect(run([sms(text)])).toMatchObject({ add: [], ask: [{ moved: true, off: true }] });
  });
  it("still adds what was bought with a credit card, but asks about cash", () => {
    const { add, ask } = run([sms("Rs.640.00 spent on your SBI Credit Card ending 2211 at INDIAN OIL on 24/12/26"), sms("A/c XX8800 debited INR 5,000.00 Dt 24-12-26 11:02 thru ATM. Bal INR 12,400.00 CR", { at: at + 1 }), gpay("₹340 paid to Credence Stores", { at: at + 2 })]);
    expect(add).toMatchObject([{ amount: 640, label: "Transport" }]);
    expect(ask.map((x) => [x.amount, Boolean(x.off), Boolean(x.moved)])).toEqual([[5000, false, false], [340, false, false]]);
  });
  it("offers to settle a shared bill when a friend pays back, instead of counting it as income", () => {
    const rows = { ...NOTHING.rows, shares: [{ id: "s", person: "Ravi", amount: 300, owed_to_me: true, settled: false }] };
    expect(run([gpay("Ravi Kumar paid you ₹300")], START, { rows })).toMatchObject({ add: [], ask: [{ back: ["s"], amount: 300 }] });
    expect(run([gpay("Ravi Kumar paid you ₹310")], START, { rows }).ask[0].back).toBeUndefined();
    const twice = run([gpay("Ravi Kumar paid you ₹300"), gpay("Ravi Kumar paid you ₹300", { at: at + 3600000 })], START, { rows });
    expect(twice.ask.map((x) => x.back)).toEqual([["s"], undefined]); // one share is settled once
  });
  it("knows a subscription that is booked already, also when the bank is two days late", () => {
    const rows = { income: [], expenses: [{ date: "2026-12-22", amount: 649, subscription_id: "x" }] };
    expect(run([sms(debit(649, "NETFLIX", 635912345678))], START, { rows })).toMatchObject({ add: [], ask: [{ known: true, off: true }] });
  });
  it("does nothing the second time it sees the same notification", () => {
    const item = sms(debit(340, "SWIGGY", 635912345678));
    expect(all(run([item], run([item], START)))).toHaveLength(0);
  });
});

describe("the list on the phone", () => {
  const make = (items, { fail, on = true, shares = [], accounts = [] } = {}) => {
    const disk = new Map();
    const box = { items: [...items], on, settled: [] };
    const sent = [];
    let hear;
    let state = { status: "ready", user: { id: "u" }, budget: { total: 0, limits: {} }, rows: { expenses: [], income: [], shares, accounts } };
    const store = {
      get: () => state, listen: (f) => { hear = f; return () => {}; },
      actions: { save: async (table, id, change) => { Object.assign(accounts.find((a) => a.id === id), change); }, settle: async (ids) => { box.settled.push(...ids); }, addTogether: async (list) => { if (fail?.()) throw new Error("server"); sent.push(...list); return { stored: list.map(({ table, id }) => ({ table, id })), failed: [], waiting: 0 }; } },
    };
    const phone = { state: async () => ({ available: true, allowed: true, on: box.on }), list: async () => ({ items: box.items }), done: async ({ ids }) => { box.items = box.items.filter((x) => !ids.includes(x.id)); }, turn: async ({ on: next }) => { box.on = next; if (!next) box.items = []; }, open: vi.fn() };
    const open = () => createCaught({ store, phone, loadAi: async () => ai, keep: async (k, v) => { disk.set(k, structuredClone(v)); }, kept: async (k) => structuredClone(disk.get(k)), newId });
    return { open, box, sent, disk, leave: () => { state = { ...state, status: "signedOut", user: null }; hear(); } };
  };
  it("stores a payment once, even when the app is closed in the middle", async () => {
    let broken = true;
    const it = make([sms(debit(340, "SWIGGY", 635912345678))], { fail: () => broken });
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const first = it.open();
    first.start();
    await first.settled();
    expect([it.sent.length, it.box.items.length]).toEqual([0, 0]); // not stored yet, but written down
    broken = false;
    const second = it.open();
    second.start();
    await second.settled();
    second.look();
    await second.settled();
    expect(it.sent).toMatchObject([{ table: "expenses", values: { amount: 340, category: "Food" } }]);
    expect(it.sent[0].id).toBeTruthy();
  });
  it("saves what was checked with its new category, and drops what was left out", async () => {
    const it = make([gpay("Ravi Kumar paid you ₹500"), gpay("₹2,000 paid to Meena Devi", { at: at + 1 })]);
    const list = it.open();
    list.start();
    await list.settled();
    const [ravi, meena] = list.get().ask;
    await list.change(ravi.id, { off: true });
    await list.change(meena.id, { label: "Rent", sure: true });
    await list.save();
    expect(it.sent).toMatchObject([{ table: "expenses", values: { amount: 2000, category: "Rent", description: "Meena Devi" } }]);
    expect(list.get().ask).toEqual([]);
  });
  it("settles a shared bill, unless a category was chosen by hand", async () => {
    const shares = [{ id: "s", person: "Ravi", amount: 500, owed_to_me: true, settled: false }];
    const it = make([gpay("Ravi Kumar paid you ₹500")], { shares });
    const list = it.open();
    list.start();
    await list.settled();
    expect(await list.save()).toMatchObject({ settled: 1 });
    expect([it.box.settled, it.sent]).toEqual([["s"], []]);
    const other = make([gpay("Ravi Kumar paid you ₹500")], { shares });
    const second = other.open();
    second.start();
    await second.settled();
    await second.change(second.get().ask[0].id, { label: "+Freelance", sure: true });
    await second.save();
    expect([other.box.settled, other.sent.length]).toEqual([[], 1]);
  });
  it("puts the balance that the bank told into the account, and keeps an unknown account for the person", async () => {
    const accounts = [{ id: "a", tail: "1234", balance: 10, balance_at: new Date(at - 1000).toISOString() }];
    const say = (text, more) => sms(text, { title: "VM-HDFCBK", ...more });
    const it = make([say("Rs.340.00 debited from A/c XX1234 to SWIGGY via UPI Ref 635912345678. Avl Bal Rs.5,000.00"), say("Rs.60.00 debited from A/c XX7777 to UBER via UPI Ref 635912345679. Avl Bal Rs.70.00", { at: at + 1 })], { accounts });
    const list = it.open();
    list.start();
    await list.settled();
    const moment = new Date(at).toISOString();
    expect(accounts[0]).toMatchObject({ balance: 5000, balance_at: moment });
    expect(it.sent.map((x) => x.values)).toMatchObject([{ amount: 340, account_id: "a", created_at: moment }, { amount: 60 }]);
    expect(list.get().told).toMatchObject([{ tail: "7777", balance: 70 }]);
    accounts.push({ id: "b", tail: "7777", balance: 0, balance_at: new Date(at + 5000).toISOString() }); // added by hand, newer
    list.look();
    await list.settled();
    expect([accounts[1].balance, list.get().told]).toEqual([0, []]);
  });
  it("catches nothing while it is off, and signing out switches it off", async () => {
    const off = make([sms(debit(340, "SWIGGY", 635912345678))], { on: false });
    const list = off.open();
    list.start();
    await list.settled();
    expect(off.sent).toEqual([]);
    const it = make([]);
    const other = it.open();
    other.start();
    await other.settled();
    it.leave();
    await other.settled();
    expect([it.box.on, other.get().on]).toEqual([false, false]);
  });
});

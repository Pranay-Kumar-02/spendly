import { describe, expect, it, vi } from "vitest";
import { createWidget } from "../src/data/widget.js";
import { firstCategories, typedRow, widgetData, DAYS } from "../src/lib/widget.js";

const t = (text, values) => (values ? text.replace(/\{(\w+)\}/g, (all, key) => values[key] ?? all) : text);
t.locale = "en-IN"; t.code = "en";
const today = "2026-12-14";
const none = { expenses: [], income: [], bills: [], subscriptions: [], helpers: [], accounts: [], trips: [] };
const spent = (amount, date, category = "Food") => ({ id: `${date}${amount}`, amount, date, category });
const make = (more = {}) => widgetData({ user: { id: "a" }, rows: none, budget: 31000, today, t, pictureOf: () => "🍕", ...more });

describe("what the widget shows", () => {
  it("has each day's share, which grows when nothing is spent, and starts again with the month", () => {
    const { days } = make({ rows: { ...none, expenses: [spent(13000, "2026-12-02"), spent(300, today)] } });
    expect(days).toHaveLength(DAYS);
    expect(days[0]).toMatchObject({ day: today, budget: true, label: "Safe to spend today", value: 700, left: 17700, daysLeft: 18, note: "{left} left in December" });
    expect(days[1]).toMatchObject({ day: "2026-12-15", value: Math.floor(17700 / 17) });
    expect(days[18]).toMatchObject({ day: "2027-01-01", value: 1000, left: 31000, note: "{left} left in January" });
  });
  it("shows what was spent today when there is no budget", () => {
    const { days } = make({ budget: 0, rows: { ...none, expenses: [spent(120.5, today), spent(5, "2026-12-13")] } });
    expect(days[0]).toEqual({ day: today, budget: false, label: "Spent today", value: 120.5 });
    expect(days[1].value).toBe(0);
  });
  it("offers the categories that were used most lately", () => {
    const list = [spent(1, today, "Pets"), spent(2, today, "Pets"), spent(3, today, "Food"), ...Array.from({ length: 9 }, (_, i) => spent(i, "2026-01-01", "Rent"))];
    expect(firstCategories(list, today).slice(0, 3)).toEqual(["Pets", "Food", "Groceries"]);
    expect(new Set(firstCategories(list, today)).size).toBe(9);
  });
  it("makes an entry from what was typed", () => {
    expect(typedRow({ id: "x", amount: "120.50", category: "Food", date: today, at: 0 }, { account_id: "b", trip_id: null })).toEqual({ id: "x", table: "expenses", values: { amount: 120.5, category: "Food", description: "", date: today, created_at: "1970-01-01T00:00:00.000Z", account_id: "b" } });
  });
});

describe("the widget and the account", () => {
  const typed = (id, user = "a") => ({ id, user, amount: "40.00", category: "Food", description: "", date: today, at: 1 });
  function build({ items = [], add, hidden = false } = {}) {
    let state = { status: "ready", user: { id: "a" }, rows: none, budget: { total: 31000, limits: {} } };
    const all = new Set();
    const phone = { items, shown: [], list: async () => ({ items: phone.items }), done: async ({ ids }) => { phone.items = phone.items.filter((x) => !ids.includes(x.id)); }, show: async ({ data }) => { phone.shown.push(data); } };
    const store = {
      get: () => state, listen: (f) => { all.add(f); return () => all.delete(f); }, set: (next) => { state = { ...state, ...next }; all.forEach((f) => f()); },
      actions: { addTogether: vi.fn(add || (async (list) => { store.set({ rows: { ...state.rows, expenses: [...list.map((x) => ({ id: x.id, ...x.values })), ...state.rows.expenses] } }); return { stored: list, failed: [] }; })) },
    };
    const told = { onAdded: vi.fn(), onFailed: vi.fn() };
    let on = hidden;
    const widget = createWidget({ store, phone, day: () => today, words: () => t, pictureOf: () => "", isHidden: async () => on, wait: 0, ...told });
    return { widget, store, phone, told, hide: (x) => { on = x; } };
  }
  const calm = () => new Promise((done) => setTimeout(done, 20));

  it("stores what was typed once, leaves another account's alone, and shows the new amount", async () => {
    const { widget, store, phone, told } = build({ items: [typed("1"), typed("2", "b")] });
    const stop = widget.start();
    await calm();
    expect(store.actions.addTogether).toHaveBeenCalledTimes(1);
    expect(phone.items.map((x) => x.id)).toEqual(["2"]);
    expect(told.onAdded).toHaveBeenCalledOnce();
    expect(phone.shown.at(-1).days[0].value).toBe(Math.floor(31000 / 18) - 40);
    await widget.take();
    expect(store.actions.addTogether).toHaveBeenCalledTimes(1);
    stop();
  });
  it("keeps an expense that could not be stored", async () => {
    const { widget, phone, told } = build({ items: [typed("1")], add: async () => ({ stored: [], failed: [0], problem: new Error("no") }) });
    await widget.take();
    expect(phone.items).toHaveLength(1);
    expect([told.onAdded.mock.calls.length, told.onFailed.mock.calls.length]).toEqual([0, 1]);
  });
  it("sends nothing twice, hides the amount when asked, and is empty after signing out", async () => {
    const { widget, store, phone, hide } = build();
    await widget.now();
    await widget.now();
    expect(phone.shown).toHaveLength(1);
    hide(true);
    await widget.now();
    expect(phone.shown.at(-1).hidden).toBe(true);
    store.set({ status: "loading", user: { id: "a" } });
    await widget.now();
    expect(phone.shown).toHaveLength(2);
    store.set({ status: "signedOut", user: null });
    await widget.now();
    await widget.now();
    expect(phone.shown).toHaveLength(3);
    expect(phone.shown[2]).toBeUndefined();
  });
  it("does not stop the app when the phone has no widget", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { widget, phone } = build();
    phone.show = async () => { throw new Error("not implemented"); };
    await widget.now();
    expect(warn).toHaveBeenCalledOnce();
    warn.mockRestore();
  });
});

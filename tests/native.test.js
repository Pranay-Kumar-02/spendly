// @vitest-environment jsdom
import { beforeEach, expect, it, vi } from "vitest";

const done = vi.hoisted(() => ({ planned: [], pending: [], permission: "prompt", exits: 0, handlers: {} }));
vi.mock("@capacitor/app", () => ({ App: { addListener: async (name, f) => { done.handlers[name] = f; return { remove() { delete done.handlers[name]; } }; }, exitApp: () => { done.exits++; }, getLaunchUrl: async () => undefined } }));
vi.mock("@capacitor/core", () => ({ registerPlugin: () => ({ addListener: async (name, f) => { done.handlers[name] = f; return { remove() { delete done.handlers[name]; } }; } }), Capacitor: { isNativePlatform: () => true }, SystemBars: { setStyle: async ({ style }) => { done.bars = style; } }, SystemBarsStyle: { Dark: "DARK", Light: "LIGHT" } }));
vi.mock("@capacitor/local-notifications", () => ({ LocalNotifications: {
  getPending: async () => ({ notifications: done.pending }), cancel: async () => { done.pending = []; },
  checkPermissions: async () => ({ display: done.permission }), requestPermissions: async () => ({ display: done.permission = "granted" }),
  schedule: async ({ notifications }) => { done.pending = notifications; },
  addListener: async (name, f) => { done.handlers[name] = f; return { remove() { delete done.handlers[name]; } }; },
} }));
const opened = vi.hoisted(() => []);
vi.mock("../src/ui/EntryDialog.jsx", () => ({ openAdd: (...x) => opened.push(x) }));
const { start } = await import("../src/native-app.js");
const { keep } = await import("../src/data/device.js");

const bill = { id: "1", name: "Power", amount: 987, due_date: "2099-03-10", is_paid: false };
const store = (state) => { const all = new Set(); return { get: () => state, listen: (f) => { all.add(f); return () => all.delete(f); }, set: (next) => { state = { ...state, ...next }; all.forEach((f) => f()); } }; };
const signedIn = () => store({ user: { id: "a" }, settings: {}, rows: { bills: [bill], subscriptions: [], creditcards: [], expenses: [] } });
beforeEach(() => { vi.useFakeTimers(); Object.assign(done, { pending: [], permission: "prompt", exits: 0 }); document.body.innerHTML = ""; });

it("plans reminders without the amount, and drops them once the bill is paid or the person signs out", async () => {
  const s = signedIn();
  const stop = start(s, () => {});
  await vi.advanceTimersByTimeAsync(2000);
  expect(done.pending.map((n) => n.title)).toEqual(["Power", "Power"]);
  expect(JSON.stringify(done.pending)).not.toContain("987");
  s.set({ rows: { ...s.get().rows, bills: [{ ...bill, is_paid: true }] } });
  await vi.advanceTimersByTimeAsync(2000);
  expect(done.pending).toEqual([]);
  s.set({ rows: { ...s.get().rows, bills: [bill] } });
  await vi.advanceTimersByTimeAsync(2000);
  s.set({ user: null });
  await vi.advanceTimersByTimeAsync(2000);
  expect(done.pending).toEqual([]);
  stop();
});
it("says once a month that the money is running out, without an amount", async () => {
  vi.setSystemTime(new Date(2026, 11, 14, 12));
  const spent = Array.from({ length: 60 }, (_, i) => ({ id: String(i), amount: 543, category: "Food", date: new Date(Date.UTC(2026, 11, 14 - i)).toISOString().slice(0, 10) }));
  const s = signedIn();
  s.set({ budget: { total: 11000, limits: {} }, rows: { ...s.get().rows, bills: [], income: [], expenses: spent } });
  const stop = start(s, () => {});
  await vi.advanceTimersByTimeAsync(2000);
  expect(done.pending).toMatchObject([{ title: "Spendly", schedule: { at: new Date(2026, 11, 15, 9) }, extra: { to: "/advisor" } }]);
  expect(done.pending[0].body).toMatch(/^The budget runs out around \d+ Dec\.$/);
  vi.setSystemTime(new Date(2026, 11, 16, 12));
  s.set({ rows: { ...s.get().rows, expenses: [...spent] } });
  await vi.advanceTimersByTimeAsync(2000);
  expect(done.pending).toEqual([]);
  stop();
});
it("asks in the evening, if that is wanted, but not on a day that has an entry", async () => {
  vi.setSystemTime(new Date(2026, 11, 14, 12));
  const go = vi.fn();
  const s = signedIn();
  s.set({ rows: { ...s.get().rows, bills: [], income: [], expenses: [] } });
  const stop = start(s, go);
  await vi.advanceTimersByTimeAsync(2000);
  expect(done.pending).toEqual([]);
  await keep("evening:a", true);
  dispatchEvent(new Event("planagain"));
  await vi.advanceTimersByTimeAsync(2000);
  expect(done.pending.map((n) => n.schedule.at.getDate())).toEqual([14, 15, 16, 17, 18, 19, 20]);
  expect(done.pending[0].schedule.at.getHours()).toBe(20);
  s.set({ rows: { ...s.get().rows, expenses: [{ id: "x", amount: 5, category: "Food", date: "2026-12-14" }] } });
  await vi.advanceTimersByTimeAsync(2000);
  expect(done.pending.map((n) => n.schedule.at.getDate())).toEqual([15, 16, 17, 18, 19, 20]);
  opened.length = 0;
  done.handlers.localNotificationActionPerformed({ notification: done.pending[0] });
  expect([go.mock.calls, opened]).toEqual([[["/"]], [["expenses"]]]);
  opened.length = 0;
  await keep("evening:a", false);
  dispatchEvent(new Event("planagain"));
  await vi.advanceTimersByTimeAsync(2000);
  expect(done.pending).toEqual([]);
  stop();
});
it("asks for nothing when there is nothing to remind of, and respects a no", async () => {
  const s = signedIn();
  s.set({ rows: { ...s.get().rows, bills: [] } });
  const stop = start(s, () => {});
  await vi.advanceTimersByTimeAsync(2000);
  expect(done.permission).toBe("prompt");
  done.permission = "denied";
  s.set({ rows: { ...s.get().rows, bills: [bill] } });
  await vi.advanceTimersByTimeAsync(2000);
  expect(done.pending).toEqual([]);
  stop();
});
it("the back button closes a dialog first, and leaves only from Home", async () => {
  const stop = start(signedIn(), () => {});
  document.body.innerHTML = "<dialog open></dialog>";
  const closed = vi.fn();
  document.querySelector("dialog").addEventListener("cancel", closed);
  done.handlers.backButton({ canGoBack: true });
  expect([closed.mock.calls.length, done.exits]).toEqual([1, 0]);
  document.body.innerHTML = "";
  done.handlers.backButton({ canGoBack: true });
  expect(done.exits).toBe(1);
  stop();
});
it("a tapped reminder opens its page", async () => {
  const go = vi.fn();
  const stop = start(signedIn(), go);
  done.handlers.localNotificationActionPerformed({ notification: { extra: { to: "/bills" } } });
  expect(go).toHaveBeenCalledWith("/bills");
  stop();
});

it("opens a text shared from another app, and stops listening when the app closes", async () => {
  const stop = start(signedIn(), () => {});
  await vi.advanceTimersByTimeAsync(0);
  done.handlers.shared({ text: "Rs 5 debited" });
  expect(opened).toEqual([["talk", "Rs 5 debited"]]);
  stop();
  await vi.advanceTimersByTimeAsync(0);
  expect(done.handlers.shared).toBeUndefined();
});

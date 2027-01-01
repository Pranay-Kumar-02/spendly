// The payments that the Android app has caught from notifications. They are read on the phone. Clear ones can
// be added at once, the others wait here until the person has looked at them.
import { useSyncExternalStore } from "react";
import { accountFor, toldBalance } from "../lib/accounts.js";
import { sortOut } from "../lib/notices.js";
import { tripFor } from "../lib/trips.js";

const NONE = { available: false, allowed: false, on: false, auto: true, ask: [], told: [] };
const NEW = { seen: [], ask: [], adding: [], told: [], auto: true };

export function createCaught({ store, phone, loadAi, keep, kept, onAdded = () => {}, newId = () => crypto.randomUUID() }) {
  let state = NONE;
  let user = null;
  let past = NEW;
  const listeners = new Set();
  const set = (change) => { state = { ...state, ...change }; listeners.forEach((f) => f()); };
  const key = (id) => `caught:${id}`;
  const remember = async (change) => { past = { ...past, ...change }; await keep(key(user), past); set({ ask: past.ask, auto: past.auto, told: past.told }); };
  // The moment of the message is kept, so a balance that the bank told later includes this payment.
  const toRow = ({ id, label, amount, date, description, tails, at }) => {
    const account = accountFor(store.get().rows.accounts || [], tails);
    const values = { amount, date, description, ...(at && { created_at: new Date(at).toISOString() }), ...(account && { account_id: account.id }) };
    const on = !label.startsWith("+") && tripFor(store.get().rows.trips, { date, category: label });
    const trip = on && { trip_id: on };
    return label.startsWith("+") ? { id, table: "income", values: { ...values, type: label.slice(1) } } : { id, table: "expenses", values: { ...values, category: label, ...trip } };
  };

  // One thing after the other, so two notifications at once cannot overtake each other.
  let work = Promise.resolve();
  const inTurn = (job) => { const next = work.then(job); work = next.catch(() => {}); return next; };

  /** What was meant to be stored is written down first and has its id, so a crash neither loses nor doubles it. */
  async function send() {
    if (!past.adding.length) return null;
    const list = past.adding;
    const mine = user;
    const result = await store.actions.addTogether(list.map(toRow));
    if (mine !== user) return null;
    await remember({ adding: [], ask: [...past.ask, ...result.failed.map((i) => ({ ...list[i], sure: false, ideas: [] }))] });
    return result;
  }
  /** Balances that the bank told. Those of accounts that Spendly does not know wait for the person. */
  async function setBalances() {
    const mine = user;
    for (const one of past.told) {
      const { rows } = store.get();
      const account = accountFor(rows.accounts || [], [one.tail]);
      if (!account) continue;
      if (one.at > Date.parse(account.balance_at)) await store.actions.save("accounts", account.id, toldBalance(account, one, rows));
      if (mine !== user) return;
      await remember({ told: past.told.filter((x) => x !== one) });
    }
  }
  async function look() {
    const now = store.get();
    if (now.status !== "ready" || !now.user) return;
    if (user !== now.user.id) {
      user = now.user.id;
      past = { ...NEW, ...(await kept(key(user))) };
      set({ ask: past.ask, auto: past.auto, told: past.told });
    }
    set(await phone.state());
    if (!state.on) return;
    const { items } = await phone.list();
    if (items.length) {
      const ai = await loadAi();
      const { rows } = store.get();
      const { seen, ask, add, told } = sortOut(items, past, { rows, ai, lesson: ai.learn({ ...rows, limits: store.get().budget.limits }), auto: past.auto, newId });
      await remember({ seen, ask, adding: [...past.adding, ...add], told: [...past.told.filter((x) => !told.some((y) => y.tail === x.tail)), ...told] });
      await phone.done({ ids: items.map((x) => x.id) });
    }
    const result = await send();
    if (result?.stored.length) onAdded(result);
    await setBalances();
  }
  const soon = () => { inTurn(look).catch((error) => console.warn("Payments from notifications are not available", error)); };

  return {
    get: () => state,
    listen: (f) => { listeners.add(f); return () => listeners.delete(f); },
    look: soon,
    settled: () => work,
    start() {
      let status = store.get().status;
      const stop = store.listen(() => {
        const now = store.get();
        if (now.status === status) return;
        status = now.status;
        if (status === "ready") soon();
        // Another person may sign in on this phone, so it catches nothing more until they allow it.
        if (status === "signedOut") { user = null; past = NEW; set({ on: false, ask: [], told: [] }); inTurn(() => phone.turn({ on: false })).catch(() => {}); }
      });
      soon();
      return stop;
    },
    turn: (on) => inTurn(async () => { await phone.turn({ on }); set({ on }); if (!on) await remember({ ask: [], told: [] }); }),
    setAuto: (auto) => inTurn(() => remember({ auto })),
    open: () => phone.open(),
    change: (id, value) => inTurn(() => remember({ ask: past.ask.map((x) => (x.id === id ? { ...x, ...value, ...(value.label && { back: undefined }), touched: true } : x)) })),
    drop: () => inTurn(() => remember({ ask: [] })),
    /** Stores what is not left out. What is left out is gone from the list too. */
    save: () => inTurn(async () => {
      // A friend who pays back is no income: it settles the shared bill. A category chosen by hand says otherwise.
      const back = past.ask.filter((x) => !x.off && x.back);
      for (const x of back) { await store.actions.settle(x.back); await remember({ ask: past.ask.filter((y) => y.id !== x.id) }); }
      const chosen = past.ask.filter((x) => !x.off);
      const added = new Set(chosen.map((x) => x.notice));
      await remember({ adding: [...past.adding, ...chosen], ask: [], seen: past.seen.map((x) => (added.has(x.id) ? { ...x, added: true } : x)) });
      return { ...(await send()), settled: back.length };
    }),
  };
}

// The app puts it here once. On the web there is none, and everything stays off.
let current = null;
const watching = new Set();
const tell = () => watching.forEach((f) => f());
export function putCaught(caught) { current = caught; caught.listen(tell); tell(); }
export const caught = () => current;
export const useCaught = () => useSyncExternalStore((f) => { watching.add(f); return () => watching.delete(f); }, () => current?.get() ?? NONE);

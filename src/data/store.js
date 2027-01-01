// The app's data: loaded once after sign-in, kept in memory, copied to the device for reading offline.
// Changes go to the server first and show here only after the server has accepted them. The one
// exception is a new expense or income without a connection: it waits on the device, marked as waiting.
import { daysInMonth, today, monthOf } from "../lib/dates.js";
import { counts } from "../lib/accounts.js";
import { inOrder } from "../lib/backup.js";
import { shareIt } from "../lib/family.js";
import { add } from "../lib/money.js";
import { DataError, TABLES, explain, makeApi } from "./api.js";
import { forgetAll, keep, kept } from "./device.js";

const LISTS = Object.keys(TABLES);
const NO_ROWS = Object.fromEntries(LISTS.map((name) => [name, []]));
const SETTINGS = "display_name,profile_pic,language,theme,dark_mode,budget_alerts,bill_reminders";
const EMPTY = { user: null, rows: NO_ROWS, budget: { total: 0, limits: {} }, settings: {}, family: null, problem: null, stale: false, refreshing: false, booked: 0 };

const newest = (a, b) => (a.date === b.date ? (a.created_at < b.created_at ? 1 : -1) : a.date < b.date ? 1 : -1);
const sorted = (table, rows) => (table === "expenses" || table === "income" ? [...rows].sort(newest) : rows);
/** Keeps every part that is still the same, so that the pages do not sum up and draw everything again after each look at the server. */
const alike = (a, b) => a === b || (typeof a === "object" && typeof b === "object" && JSON.stringify(a) === JSON.stringify(b));
const sameRow = (a, b) => { const names = Object.keys(b); return Object.keys(a).length === names.length && names.every((name) => alike(a[name], b[name])); };
function keepSame(old, list) {
  const had = new Map(old.map((r) => [r.id, r]));
  const next = list.map((r) => { const before = had.get(r.id); return before && sameRow(before, r) ? before : r; });
  return next.length === old.length && next.every((r, i) => r === old[i]) ? old : next;
}
function keepSameRows(old, rows) {
  const next = Object.fromEntries(LISTS.map((name) => [name, keepSame(old[name], rows[name])]));
  return LISTS.every((name) => next[name] === old[name]) ? old : next;
}
const readBudget = (row) => ({
  total: row?.total_budget || 0,
  limits: Object.fromEntries(Object.entries(row?.categories || {}).map(([k, v]) => [k, Number(v) || 0]).filter(([, v]) => v > 0)),
});

export function createStore(client, { storedUser = () => null } = {}) {
  let state = { status: "starting", ...EMPTY };
  const listeners = new Set();
  const set = (change) => {
    state = { ...state, ...change };
    listeners.forEach((listener) => listener());
  };
  let api = null;
  let visit = 0; // goes up when another person signs in, so a late answer for the last one is dropped
  let edits = 0; // goes up with each change, so a refresh that began before it does not undo it
  let loading = null;

  const queueKey = () => `queue:${state.user.id}`;
  const copyKey = (user = state.user) => `copy:${user.id}`;
  const remember = () => {
    const { rows, budget, settings, family } = state;
    return keep(copyKey(), { rows: Object.fromEntries(LISTS.map((n) => [n, rows[n].filter((r) => !r.waiting)])), budget, settings, family });
  };
  const setRows = (table, change) => {
    edits++;
    set({ rows: { ...state.rows, [table]: sorted(table, change(state.rows[table])) } });
    remember();
  };
  const withWaiting = (rows, queue) => {
    const next = { ...rows };
    for (const { table, row } of queue) next[table] = sorted(table, [{ ...row, id: row.client_id, waiting: true }, ...next[table].filter((r) => r.client_id !== row.client_id)]);
    return next;
  };

  async function sendQueue() {
    const mine = visit;
    const queue = (await kept(queueKey())) || [];
    if (!queue.length || mine !== visit) return;
    for (const table of ["expenses", "income"]) {
      const part = queue.filter((q) => q.table === table);
      if (!part.length) continue;
      await api.insertOnce(table, part.map((q) => q.row));
      if (mine !== visit) return;
      const left = ((await kept(queueKey())) || []).filter((q) => !part.some((p) => p.row.client_id === q.row.client_id));
      await keep(queueKey(), left);
    }
  }

  async function fetchAll() {
    let booked = 0;
    // Without this function the database is older than the app; the lists then say so themselves.
    try { booked = (await api.postDue(today())) || 0; } catch (error) { if (error.kind !== "setup" && error.kind !== "refused") throw error; }
    const [settings, budget, family, ...lists] = await Promise.all([
      api.one("settings", SETTINGS), api.one("budgets", "total_budget,categories"), api.family(), ...LISTS.map((name) => api.list(name)),
    ]);
    return { booked, settings: settings || {}, budget: readBudget(budget), family, rows: Object.fromEntries(LISTS.map((name, i) => [name, sorted(name, lists[i])])) };
  }

  async function load() {
    const mine = visit;
    set({ refreshing: true });
    try {
      await sendQueue();
      let data;
      let before;
      let tries = 0;
      let booked = 0;
      do {
        before = edits;
        data = await fetchAll();
        booked += data.booked;
        if (mine !== visit) return;
      } while (before !== edits && ++tries < 4);
      const queue = (await kept(queueKey())) || [];
      if (mine !== visit) return;
      for (const part of ["settings", "budget", "family"]) if (alike(state[part], data[part])) data[part] = state[part];
      set({ ...data, booked, rows: keepSameRows(state.rows, withWaiting(data.rows, queue)), status: "ready", problem: null, stale: false, refreshing: false });
      remember();
    } catch (error) {
      if (mine !== visit) return;
      const problem = explain(error);
      if (problem.kind === "signedOut") { leave(); return; }
      set(state.status === "ready" ? { stale: true, problem, refreshing: false } : { status: "failed", problem, refreshing: false });
    }
  }
  const refresh = () => (loading ??= load().finally(() => { loading = null; }));

  async function enter(user) {
    if (state.user?.id === user.id) return;
    const mine = ++visit;
    edits = 0;
    loading = null;
    api = makeApi(client, user.id);
    set({ status: "loading", ...EMPTY, user });
    const [copy, queue] = await Promise.all([kept(copyKey(user)), kept(`queue:${user.id}`)]);
    if (mine !== visit) return;
    if (copy) set({ ...copy, rows: withWaiting({ ...NO_ROWS, ...copy.rows }, queue || []), status: "ready", stale: true });
    await refresh();
    // The first version copied the photo into the sign-in token, which made every request large.
    if (mine === visit && !state.stale && user.user_metadata?.profile_pic) client.auth.updateUser({ data: { profile_pic: null } }).catch(() => {});
  }
  function leave() {
    visit++;
    api = null;
    loading = null;
    set({ status: "signedOut", ...EMPTY });
  }

  function start() {
    // Database calls must not run inside this callback, or the client can lock up.
    const { data } = client.auth.onAuthStateChange((event, session) => {
      setTimeout(() => {
        if (event === "PASSWORD_RECOVERY") set({ recovering: true });
        if (session?.user) enter(session.user);
        else if (event === "SIGNED_OUT") { forgetAll(); leave(); }
        else {
          // Offline, an old session cannot be renewed. The copy on this device can still be read.
          const user = storedUser();
          if (user) enter(user); else leave();
        }
      });
    });
    const online = () => { if (state.user) refresh(); };
    const back = () => { if (!document.hidden && state.user && (state.stale || monthOf(today()) + today() !== seen)) { seen = monthOf(today()) + today(); refresh(); } };
    let seen = monthOf(today()) + today();
    globalThis.addEventListener?.("online", online);
    globalThis.document?.addEventListener("visibilitychange", back);
    return () => {
      data.subscription.unsubscribe();
      globalThis.removeEventListener?.("online", online);
      globalThis.document?.removeEventListener("visibilitychange", back);
    };
  }

  const ours = (table, values) => (table === "expenses" ? shareIt(state.family, values) : values);
  const need = () => { if (!api) throw new DataError("signedOut"); return api; };

  const actions = {
    refresh,
    /** Adds an expense or income. Says whether it was stored or is waiting for a connection. */
    async addEntry(table, values) {
      const calls = need();
      const mine = visit;
      // An account counts what was entered after its balance was set, so both moments come from the same clock.
      const row = { ...ours(table, values), ...(values.account_id && { created_at: new Date().toISOString() }), client_id: crypto.randomUUID() };
      try {
        const [saved] = await calls.insertOnce(table, [row]);
        if (mine === visit) setRows(table, (rows) => [saved, ...rows.filter((r) => r.client_id !== saved.client_id)]);
        return { waiting: false, row: saved };
      } catch (error) {
        if (explain(error).kind !== "offline" || mine !== visit) throw error;
        const waiting = { created_at: new Date().toISOString(), ...row };
        await keep(queueKey(), [...((await kept(queueKey())) || []), { table, row }]);
        setRows(table, (rows) => [{ ...waiting, id: row.client_id, waiting: true }, ...rows]);
        set({ stale: true });
        return { waiting: true, row: waiting };
      }
    },
    /** Adds expenses and income in one go: [{ table, values, id }]. With the same id again, nothing is added twice. Says what was stored, what waits, and which failed. */
    async addTogether(list) {
      const calls = need();
      const mine = visit;
      const result = { stored: [], waiting: 0, failed: [], problem: null };
      const now = new Date().toISOString();
      for (const table of ["expenses", "income"]) {
        const part = list.map((x, at) => ({ ...x, at })).filter((x) => x.table === table);
        if (!part.length) continue;
        const rows = part.map(({ values, id }) => ({ created_at: now, ...ours(table, values), client_id: id || crypto.randomUUID() }));
        const wanted = new Set(rows.map((r) => r.client_id));
        const put = (added) => setRows(table, (old) => [...added, ...old.filter((r) => !wanted.has(r.client_id))]);
        try {
          const saved = await calls.insertOnce(table, rows);
          if (mine !== visit) return result;
          put(saved);
          result.stored.push(...saved.map(({ id }) => ({ table, id })));
        } catch (error) {
          if (mine !== visit) throw error;
          if (explain(error).kind !== "offline") { result.failed.push(...part.map((x) => x.at)); result.problem = error; continue; }
          await keep(queueKey(), [...((await kept(queueKey())) || []), ...rows.map((row) => ({ table, row }))]);
          put(rows.map((row) => ({ ...row, id: row.client_id, waiting: true })));
          set({ stale: true });
          result.stored.push(...rows.map((row) => ({ table, id: row.client_id })));
          result.waiting += rows.length;
        }
      }
      return result;
    },
    /**
     * A bill that is shared with others. Only the own part, `expense.amount`, is an expense. `others` are
     * [{ person, amount }]; `toMe` is false when that person paid. `row` is an expense that is split afterwards.
     * A return is the same with a shop: what comes back is no longer spent. When all of it does, the expense goes.
     */
    async split({ row, expense, others, toMe = true, note = expense.description || expense.category, date = expense.date }) {
      const calls = need();
      const mine = visit;
      const shares = await calls.insertOnce("shares", others.map((x) => ({ ...x, owed_to_me: toMe, note, date, client_id: crypto.randomUUID() })));
      const none = expense.amount === 0; // nothing of it was for the person
      let saved;
      try {
        if (none) { if (row) await calls.remove("expenses", row.id); }
        else saved = row ? await calls.update("expenses", row.id, expense) : (await calls.insertOnce("expenses", [{ ...ours("expenses", expense), client_id: crypto.randomUUID() }]))[0];
      } catch (error) {
        // Both or nothing: without the smaller expense the shares would be counted twice.
        for (const { id } of shares) await calls.remove("shares", id).catch(() => {});
        throw error;
      }
      if (mine !== visit) return;
      setRows("shares", (rows) => [...shares, ...rows]);
      setRows("expenses", (rows) => (none ? rows.filter((r) => r.id !== row?.id) : [saved, ...rows.filter((r) => r.id !== saved.id)]));
      // The whole bill left the account, although only a part of it is an own expense.
      const account = row && toMe && state.rows.accounts.find((a) => counts(a, row));
      if (account) await actions.save("accounts", account.id, { balance: add(account.balance, expense.amount, -row.amount) });
    },
    /** Moves money between two accounts. It is neither spent nor earned. */
    async move(fromId, toId, amount) {
      const change = async (id, by) => actions.save("accounts", id, { balance: add(state.rows.accounts.find((a) => a.id === id).balance, by) });
      await change(fromId, -amount);
      try { await change(toId, amount); } catch (error) { await change(fromId, amount).catch(() => {}); throw error; }
    },
    /** Puts expenses into a trip and takes others out of it. */
    async pack(tripId, put, take = []) {
      const calls = need();
      const mine = visit;
      const saved = [...(put.length ? await calls.updateMany("expenses", put, { trip_id: tripId }) : []), ...(take.length ? await calls.updateMany("expenses", take, { trip_id: null }) : [])];
      if (mine !== visit) return;
      const now = new Map(saved.map((r) => [r.id, r]));
      setRows("expenses", (rows) => rows.map((r) => now.get(r.id) ?? r));
    },
    /** One of the steps of a family budget, like "family_join". Says what the database answered: the family, or null. */
    async family(step, args) {
      const calls = need();
      const mine = visit;
      const family = await calls.family(step, args);
      if (mine !== visit) return family;
      edits++;
      set({ family });
      // Who leaves gets their expenses back, no longer shared.
      if (step === "family_leave") await refresh();
      else remember();
      return family;
    },
    familyMonth: (month) => need().familyExpenses(`${month}-01`, `${month}-${daysInMonth(month)}`),
    async settle(ids, settled = true) {
      for (const id of ids) await actions.save("shares", id, { settled });
    },
    async addMany(table, list) {
      const saved = await need().insertOnce(table, list.map((row) => ({ ...row, client_id: crypto.randomUUID() })));
      setRows(table, (rows) => [...saved, ...rows]);
      return saved.length;
    },
    async save(table, id, values) {
      const calls = need();
      const old = id && state.rows[table].find((r) => r.id === id);
      if (old?.waiting) {
        const queue = ((await kept(queueKey())) || []).map((q) => (q.row.client_id === id ? { ...q, row: { ...q.row, ...values } } : q));
        await keep(queueKey(), queue);
        setRows(table, (rows) => rows.map((r) => (r.id === id ? { ...r, ...values } : r)));
        return { ...old, ...values };
      }
      const saved = id ? await calls.update(table, id, values) : await calls.insert(table, values);
      setRows(table, (rows) => (id ? rows.map((r) => (r.id === id ? saved : r)) : [saved, ...rows]));
      return saved;
    },
    /** Deletes a row and returns a function that puts it back. */
    async remove(table, { id }) {
      const calls = need();
      // Pages may add labels of their own to a row, so undo puts back the row as it is stored.
      const row = state.rows[table].find((r) => r.id === id);
      if (!row) throw new DataError("refused", "no such row");
      if (row.waiting) await keep(queueKey(), ((await kept(queueKey())) || []).filter((q) => q.row.client_id !== row.id));
      else await calls.remove(table, row.id);
      setRows(table, (rows) => rows.filter((r) => r.id !== row.id));
      return async () => {
        if (row.waiting) {
          const { waiting: _w, id: _id, created_at: _c, ...values } = row;
          return actions.addEntry(table, values);
        }
        const saved = await need().insert(table, row);
        setRows(table, (rows) => [saved, ...rows]);
      };
    },
    /** The same change for many expenses or incomes. Returns a function that takes it back. */
    async changeMany(table, ids, values) {
      const calls = need();
      const mine = visit;
      const wanted = new Set(ids);
      const old = state.rows[table].filter((r) => wanted.has(r.id));
      const write = async (rows, change) => {
        // The server first: when it cannot be reached, nothing at all has changed.
        const sent = rows.filter((r) => !r.waiting).map((r) => r.id);
        const saved = new Map((sent.length ? await calls.updateMany(table, sent, change) : []).map((r) => [r.id, r]));
        if (mine !== visit) return;
        if (saved.size) setRows(table, (list) => list.map((r) => saved.get(r.id) ?? r));
        for (const { id } of rows.filter((r) => r.waiting)) await actions.save(table, id, change);
      };
      // A long list is sent in parts. When one is refused, the screen has to show what was stored.
      const safely = async (work) => { try { await work(); } catch (error) { if (mine === visit) refresh(); throw error; } };
      await safely(() => write(old, values));
      return () => safely(async () => {
        const groups = new Map();
        for (const row of old) {
          const before = Object.fromEntries(Object.keys(values).map((field) => [field, row[field] ?? null]));
          // One that was waiting may have been sent since then, and has another id now.
          const now = state.rows[table].find((r) => r.id === row.id || (row.waiting && r.client_id === row.id));
          const key = JSON.stringify(before);
          if (now) groups.set(key, { before, rows: [...(groups.get(key)?.rows || []), now] });
        }
        for (const { before, rows } of groups.values()) await write(rows, before);
      });
    },
    /** Deletes many expenses or incomes. Returns a function that puts them back. */
    async removeMany(table, ids) {
      const calls = need();
      const mine = visit;
      const wanted = new Set(ids);
      const old = state.rows[table].filter((r) => wanted.has(r.id));
      const [waiting, sent] = [old.filter((r) => r.waiting), old.filter((r) => !r.waiting)];
      try { await calls.removeMany(table, sent.map((r) => r.id)); } catch (error) { if (mine === visit) refresh(); throw error; }
      if (mine === visit && waiting.length) await keep(queueKey(), ((await kept(queueKey())) || []).filter((q) => !wanted.has(q.row.client_id)));
      if (mine === visit) setRows(table, (rows) => rows.filter((r) => !wanted.has(r.id)));
      return async () => {
        await need().restore(table, sent);
        if (mine === visit) setRows(table, (rows) => [...sent, ...rows.filter((r) => !wanted.has(r.id))]);
        for (const { waiting: _w, id: _id, created_at: _c, ...values } of waiting) await actions.addEntry(table, values);
      };
    },
    /** Gives a category another name, in every expense and in the budget. An existing name brings the two together. */
    async renameCategory(from, to) {
      const calls = need();
      const mine = visit;
      const rows = state.rows.expenses.filter((r) => r.category === from);
      for (const { id } of rows.filter((r) => r.waiting)) await actions.save("expenses", id, { category: to });
      const ids = rows.filter((r) => !r.waiting).map((r) => r.id);
      const saved = new Map((ids.length ? await calls.updateMany("expenses", ids, { category: to }) : []).map((r) => [r.id, r]));
      if (mine !== visit) return;
      if (saved.size) setRows("expenses", (list) => list.map((r) => saved.get(r.id) ?? r));
      const { [from]: limit, ...limits } = state.budget.limits;
      if (limit) await actions.saveBudget({ total: state.budget.total, limits: { ...limits, [to]: limits[to] || limit } });
    },
    /** Adds what a backup has and the account does not. Names the tables that this database does not know yet. */
    async restore({ rows, budget }) {
      const calls = need();
      const skipped = [];
      try {
        for (const table of inOrder(Object.keys(rows))) {
          try { await calls.restore(table, rows[table]); } catch (error) { if (!TABLES[table].late || error.kind !== "setup") throw error; skipped.push(table); }
        }
        if (budget) await actions.saveBudget(budget);
      } finally { edits++; await refresh(); }
      return skipped;
    },
    async saveSettings(change) {
      if (Object.keys(change).length) await need().saveOwn("settings", change);
      edits++;
      set({ settings: { ...state.settings, ...change } });
      remember();
    },
    async saveBudget({ total, limits }) {
      await need().saveOwn("budgets", { total_budget: total, categories: limits });
      edits++;
      set({ budget: { total, limits } });
      remember();
    },
    async clearData() {
      await need().clear();
      await keep(queueKey(), []);
      edits++;
      set({ rows: NO_ROWS, budget: EMPTY.budget });
      remember();
    },
    /** Deletes the account with everything in it, on the server and on this device. */
    async deleteAccount() {
      await need().deleteAccount();
      await client.auth.signOut({ scope: "local" }).catch(() => {}); // the session ended with the account
      await forgetAll();
      leave();
    },
    async signOut() {
      const waiting = state.user ? ((await kept(queueKey())) || []).length : 0;
      if (waiting) await sendQueue(); // throws when there is still no connection, so nothing is lost
      const { error } = await client.auth.signOut({ scope: "local" });
      await forgetAll();
      leave();
      if (error && explain(error).kind !== "offline") throw explain(error);
    },
    recovered: () => set({ recovering: false }),
    seenBooked: () => set({ booked: 0 }),
  };

  return { get: () => state, listen: (f) => { listeners.add(f); return () => listeners.delete(f); }, start, actions };
}

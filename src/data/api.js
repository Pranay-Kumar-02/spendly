// Every request to the database goes through here. A refused request always throws, so no screen can
// show a save that did not happen, and long lists are read to the end.
import { toDay } from "../lib/dates.js";

const PAGE = 1000; // the most rows Supabase returns at once

export const TABLES = {
  // `newer` are columns that came later, the last one last; those that came together stand together. While the database does not have them yet, the app works without them.
  expenses: { columns: "id,amount,category,description,date,client_id,subscription_id,created_at", newer: ["account_id", "trip_id", "vehicle_id,odometer,litres,full_tank", "family_id"], order: "date" },
  income: { columns: "id,amount,type,description,date,client_id,created_at", newer: ["account_id"], order: "date" },
  goals: { columns: "id,name,target,saved,deadline,created_at", order: "created_at" },
  bills: { columns: "id,name,amount,due_date,category,is_paid,created_at", order: "created_at" },
  creditcards: { columns: "id,card_name,bank,limit,used,due_date,due_amount,created_at", order: "created_at" },
  subscriptions: { columns: "id,name,amount,category,cycle,next_date,billing_day,created_at", newer: ["trial_ends"], order: "created_at" },
  emergency: { columns: "id,target,saved,monthly_expense,created_at,updated_at", order: "created_at" },
  networth: { columns: "id,assets,liabilities,updated_at", order: "updated_at" },
  // Newer than the rest: while the database does not have it yet, the app works without it.
  shares: { columns: "id,person,amount,owed_to_me,note,date,settled,client_id,created_at", order: "created_at", late: true },
  accounts: { columns: "id,name,kind,tail,balance,balance_at,created_at", order: "created_at", late: true },
  trips: { columns: "id,name,budget,start_date,end_date,created_at", order: "start_date", late: true },
  helpers: { columns: "id,name,kind,monthly,amount,usual,free_days,start_date,days,paid,created_at", order: "created_at", late: true },
  vehicles: { columns: "id,name,kind,fuel,service_every,service_at,created_at", order: "created_at", late: true },
  renewals: { columns: "id,name,kind,end_date,amount,note,created_at", order: "end_date", late: true },
  shopping: { columns: "id,name,quantity,price,wanted,bought,created_at", order: "created_at", late: true },
  wishes: { columns: "id,name,price,wait_until,state,done_on,created_at", order: "created_at", late: true },
};
const DAYS = ["date", "due_date", "next_date", "deadline", "start_date", "end_date", "trial_ends", "wait_until", "done_on"];
const NUMBERS = ["amount", "target", "saved", "limit", "used", "due_amount", "monthly_expense", "total_budget", "balance", "budget", "usual", "free_days", "odometer", "litres", "service_every", "service_at", "price"];

export class DataError extends Error {
  constructor(kind, detail) {
    super(MESSAGES[kind]);
    this.kind = kind;
    this.detail = detail;
  }
}
const MESSAGES = {
  offline: "Spendly can't reach its server. Check your connection and try again.",
  signedOut: "Your session has ended. Sign in again.",
  refused: "The server didn't accept this. Check the values and try again.",
  setup: "The database is missing something this version needs. The developer has to update it.",
  busy: "The server is busy. Wait a minute and try again.",
};

export function explain(error, status) {
  if (error instanceof DataError) return error;
  const text = `${error?.message || error}`;
  if (status === 0 || /fetch|network|load failed|timed? ?out|abort/i.test(text) || (status >= 502 && status <= 504)) return new DataError("offline", text);
  if (status === 401 || /jwt|session/i.test(text)) return new DataError("signedOut", text);
  if (["PGRST204", "PGRST205", "PGRST202", "42P01", "42703"].includes(error?.code)) return new DataError("setup", text);
  if (status === 429 || status >= 500) return new DataError("busy", text);
  return new DataError("refused", text);
}

export const tidy = (row) => {
  const clean = { ...row };
  for (const field of DAYS) if (field in clean) clean[field] = toDay(clean[field]);
  for (const field of NUMBERS) if (field in clean) clean[field] = Number(clean[field]) || 0;
  return clean;
};

/** Goes on without a table that this database does not have yet. */
const orNone = (table, work, none) => work.catch((error) => { if (TABLES[table].late && error.kind === "setup") return none; throw error; });

const ask = async (query) => {
  let answer;
  try { answer = await query; } catch (error) { throw explain(error, 0); }
  if (answer.error) throw explain(answer.error, answer.status);
  return answer.data;
};

export function makeApi(client, userId) {
  const from = (table) => client.from(table);
  const without = new Map(); // how many of the newer columns of a table this database does not have
  const newerOf = (table) => (TABLES[table].newer || []).slice(0, (TABLES[table].newer?.length || 0) - (without.get(table) || 0));
  const columnsOf = (table) => [TABLES[table].columns, ...newerOf(table)].join(",");
  const fit = (table, row) => { if (!without.has(table)) return row; const has = fields(newerOf(table)); return Object.fromEntries(Object.entries(row).filter(([field]) => !fields(TABLES[table].newer).includes(field) || has.includes(field))); };
  /** Nothing is stored when a column is missing, so the work can be done again without it. */
  const either = (table, work) => work().catch((error) => {
    if (error.kind !== "setup" || !newerOf(table).length) throw error;
    without.set(table, (without.get(table) || 0) + 1);
    return either(table, work);
  });
  async function readAll(table) {
    const { order } = TABLES[table];
    const rows = [];
    for (;;) {
      const part = await ask(from(table).select(columnsOf(table)).eq("user_id", userId)
        .order(order, { ascending: false }).order("id").range(rows.length, rows.length + PAGE - 1));
      rows.push(...part);
      if (part.length < PAGE) return rows.map(tidy);
    }
  }
  return {
    list: (table) => orNone(table, either(table, () => readAll(table)), []),
    one: async (table, columns) => {
      const row = await ask(from(table).select(columns).eq("id", userId).maybeSingle());
      return row && tidy(row);
    },
    insert: (table, row) => either(table, async () => tidy(await ask(from(table).insert({ ...fit(table, row), user_id: userId }).select(columnsOf(table)).single()))),
    /** Safe to repeat: rows whose client_id is already stored are skipped. */
    insertOnce: (table, rows) => either(table, async () => {
      // Rows of one request need the same fields, or the server takes the missing ones as empty.
      const all = (field) => rows.some((r) => field in r);
      const base = { ...(all("created_at") && { created_at: new Date().toISOString() }), ...Object.fromEntries(fields(TABLES[table].newer || []).filter(all).map((field) => [field, null])) };
      const own = rows.map((row) => ({ ...fit(table, { ...base, ...row }), user_id: userId }));
      for (let i = 0; i < own.length; i += 500)
        await ask(from(table).upsert(own.slice(i, i + 500), { onConflict: "user_id,client_id", ignoreDuplicates: true }));
      const ids = new Set(rows.map((r) => r.client_id));
      const found = [];
      for (const part of chunks([...ids], 100))
        found.push(...(await ask(from(table).select(columnsOf(table)).eq("user_id", userId).in("client_id", part))));
      return found.map(tidy);
    }),
    update: (table, id, change) => either(table, async () => {
      const rows = await ask(from(table).update(fit(table, change)).eq("id", id).eq("user_id", userId).select(columnsOf(table)));
      if (!rows.length) throw new DataError("refused", "no such row");
      return tidy(rows[0]);
    }),
    /** The same change for many rows. */
    updateMany: (table, ids, change) => either(table, async () => {
      const found = [];
      for (const part of chunks(ids, 100)) found.push(...(await ask(from(table).update(fit(table, change)).eq("user_id", userId).in("id", part).select(columnsOf(table)))));
      return found.map(tidy);
    }),
    /** Puts rows of a backup back under their own ids. One that is there already is left as it is. */
    restore: (table, rows) => either(table, async () => {
      const groups = new Map(); // rows of one request need the same fields
      for (const row of rows) { const own = { ...fit(table, row), user_id: userId }; const key = Object.keys(own).join(); groups.set(key, [...(groups.get(key) || []), own]); }
      for (const group of groups.values()) for (const part of chunks(group, 500)) await ask(from(table).upsert(part, { onConflict: "id", ignoreDuplicates: true }));
    }),
    remove: (table, id) => ask(from(table).delete().eq("id", id).eq("user_id", userId)),
    removeMany: async (table, ids) => { for (const part of chunks(ids, 100)) await ask(from(table).delete().eq("user_id", userId).in("id", part)); },
    saveOwn: (table, change) => ask(from(table).upsert({ id: userId, ...change })),
    clear: async () => {
      for (const table of Object.keys(TABLES)) await orNone(table, ask(from(table).delete().eq("user_id", userId)));
      await ask(from("budgets").delete().eq("id", userId));
    },
    deleteAccount: () => ask(client.rpc("delete_account")),
    /** The family of this person after one of the steps in the database, null without one, and false when the database does not know families yet. */
    family: (step = "my_family", args) => ask(client.rpc(step, args)).then((x) => x && { ...x, budget: Number(x.budget) || 0, since: toDay(x.joined_at) }, (error) => { if (error.kind === "setup" && step === "my_family") return false; throw error; }),
    familyExpenses: async (first, last) => (await ask(client.rpc("family_expenses", { first_day: first, last_day: last }))).map(tidy),
    postDue: (today) => ask(client.rpc("post_due_subscriptions", { today })),
  };
}
const fields = (groups) => groups.flatMap((x) => x.split(","));
const chunks = (list, size) => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));

// Every request to the database goes through here. A refused request always throws, so no screen can
// show a save that did not happen, and long lists are read to the end.
import { toDay } from "../lib/dates.js";

const PAGE = 1000; // the most rows Supabase returns at once

export const TABLES = {
  expenses: { columns: "id,amount,category,description,date,client_id,subscription_id,created_at", order: "date" },
  income: { columns: "id,amount,type,description,date,client_id,created_at", order: "date" },
  goals: { columns: "id,name,target,saved,deadline,created_at", order: "created_at" },
  bills: { columns: "id,name,amount,due_date,category,is_paid,created_at", order: "created_at" },
  creditcards: { columns: "id,card_name,bank,limit,used,due_date,due_amount,created_at", order: "created_at" },
  subscriptions: { columns: "id,name,amount,category,cycle,next_date,billing_day,created_at", order: "created_at" },
  emergency: { columns: "id,target,saved,monthly_expense,created_at,updated_at", order: "created_at" },
  networth: { columns: "id,assets,liabilities,updated_at", order: "updated_at" },
  // Newer than the rest: while the database does not have it yet, the app works without it.
  shares: { columns: "id,person,amount,owed_to_me,note,date,settled,client_id,created_at", order: "created_at", late: true },
};
const DAYS = ["date", "due_date", "next_date", "deadline"];
const NUMBERS = ["amount", "target", "saved", "limit", "used", "due_amount", "monthly_expense", "total_budget"];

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
  async function readAll(table) {
    const { columns, order } = TABLES[table];
    const rows = [];
    for (;;) {
      const part = await ask(from(table).select(columns).eq("user_id", userId)
        .order(order, { ascending: false }).order("id").range(rows.length, rows.length + PAGE - 1));
      rows.push(...part);
      if (part.length < PAGE) return rows.map(tidy);
    }
  }
  return {
    list: (table) => orNone(table, readAll(table), []),
    one: async (table, columns) => {
      const row = await ask(from(table).select(columns).eq("id", userId).maybeSingle());
      return row && tidy(row);
    },
    insert: async (table, row) => tidy(await ask(from(table).insert({ ...row, user_id: userId }).select(TABLES[table].columns).single())),
    /** Safe to repeat: rows whose client_id is already stored are skipped. */
    async insertOnce(table, rows) {
      const own = rows.map((row) => ({ ...row, user_id: userId }));
      for (let i = 0; i < own.length; i += 500)
        await ask(from(table).upsert(own.slice(i, i + 500), { onConflict: "user_id,client_id", ignoreDuplicates: true }));
      const ids = new Set(rows.map((r) => r.client_id));
      const found = [];
      for (const part of chunks([...ids], 100))
        found.push(...(await ask(from(table).select(TABLES[table].columns).eq("user_id", userId).in("client_id", part))));
      return found.map(tidy);
    },
    async update(table, id, change) {
      const rows = await ask(from(table).update(change).eq("id", id).eq("user_id", userId).select(TABLES[table].columns));
      if (!rows.length) throw new DataError("refused", "no such row");
      return tidy(rows[0]);
    },
    remove: (table, id) => ask(from(table).delete().eq("id", id).eq("user_id", userId)),
    saveOwn: (table, change) => ask(from(table).upsert({ id: userId, ...change })),
    clear: async () => {
      for (const table of Object.keys(TABLES)) await orNone(table, ask(from(table).delete().eq("user_id", userId)));
      await ask(from("budgets").delete().eq("id", userId));
    },
    deleteAccount: () => ask(client.rpc("delete_account")),
    postDue: (today) => ask(client.rpc("post_due_subscriptions", { today })),
  };
}
const chunks = (list, size) => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));

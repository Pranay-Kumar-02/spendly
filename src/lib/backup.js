// Everything a person entered, as one file they keep themselves, and the way back. Restoring only adds what is
// missing: nothing that is there is changed or removed, so it can be done twice without harm.
import { CATEGORIES } from "./summary.js";

export const FORMAT = 1;
/** `tables` is the list of tables with their columns, as the app reads them. */
export const columnsOf = ({ columns, newer = [] }) => [columns, ...newer].join(",").split(",");
const ONLY_ONE = ["emergency", "networth"]; // there is one of them for each person
const LINKS = ["account_id", "trip_id", "vehicle_id", "subscription_id"];
const LIKE_IDS = [...LINKS, "family_id"]; // a family is not in the file. Its id counts only while the person is in it
const ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

export const makeBackup = ({ user, rows, budget }, version, now = new Date()) => JSON.stringify({
  app: "Spendly", format: FORMAT, version, made: now.toISOString(), person: user.id, budget,
  rows: Object.fromEntries(Object.entries(rows).map(([name, list]) => [name, list.map(({ waiting: _, ...row }) => row)])),
});

const plainObject = (x) => typeof x === "object" && x !== null && !Array.isArray(x);
const amounts = (x) => (plainObject(x) ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, Number(v)]).filter(([, v]) => v > 0 && Number.isFinite(v))) : {});
/**
 * Reads a file. Only tables and columns that Spendly knows are taken over, and rows that cannot be right are counted
 * in `broken`. The answer is { problem } for another file: "other", or "newer" when a later version made it.
 */
export function readBackup(text, tables) {
  let file;
  try { file = JSON.parse(text); } catch { return { problem: "other" }; }
  if (!plainObject(file) || file.app !== "Spendly" || !plainObject(file.rows) || !ID.test(file.person)) return { problem: "other" };
  if (!(file.format <= FORMAT)) return { problem: "newer" };
  let broken = 0;
  const rows = {};
  for (const [name, table] of Object.entries(tables)) {
    const columns = columnsOf(table);
    rows[name] = (Array.isArray(file.rows[name]) ? file.rows[name] : []).flatMap((row) => {
      const fine = plainObject(row) && ID.test(row.id) && LIKE_IDS.every((x) => row[x] == null || ID.test(row[x])) && (!columns.includes("amount") || Number.isFinite(row.amount)) && (!columns.includes("date") || !row.date || DAY.test(row.date));
      if (!fine) { broken++; return []; }
      return [Object.fromEntries(columns.filter((c) => row[c] !== undefined).map((c) => [c, row[c]]))];
    });
  }
  const made = new Date(file.made);
  return { person: file.person, made: Number.isNaN(made.getTime()) ? null : made, rows, broken, budget: { total: Math.max(Number(file.budget?.total) || 0, 0), limits: amounts(file.budget?.limits) } };
}

/** The same id for the same person each time. In another account the old ids are taken, so each gets a new one. */
async function idFor(person, id) {
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${person}|${id}`)));
  hash[6] = (hash[6] & 0x0f) | 0x50;
  hash[8] = (hash[8] & 0x3f) | 0x80;
  const hex = [...hash.slice(0, 16)].map((x) => x.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

const alike = (r) => [r.date, r.amount, r.category || r.type || CATEGORIES.at(-1), (r.description || "").trim().toLowerCase()].join("|");
/** What the file has and the account does not: { rows, count, there, budget }. Nothing is written here. */
export async function missing(backup, { user, rows, budget }) {
  const same = backup.person === user.id;
  const ids = new Map();
  const turn = async (id) => { if (!id || same) return id ?? null; if (!ids.has(id)) ids.set(id, await idFor(user.id, id)); return ids.get(id); };
  const result = {};
  let there = 0;
  for (const [name, list] of Object.entries(backup.rows)) {
    const now = rows[name] || [];
    const known = new Set(now.flatMap((r) => [r.id, r.client_id]).filter(Boolean));
    const own = [];
    for (const row of list) {
      const next = { ...row, id: await turn(row.id) };
      if (!same) delete next.family_id;
      for (const link of LINKS) if (row[link]) next[link] = await turn(row[link]);
      own.push(next);
    }
    // A subscription is booked once for each of its days, whichever entry came first.
    const booked = (r) => r.subscription_id && `${r.subscription_id}|${r.date}`;
    for (const r of now) if (booked(r)) known.add(booked(r));
    const isThere = (r) => known.has(r.id) || known.has(r.client_id) || known.has(booked(r));
    let open = own.filter((r) => !isThere(r));
    if (ONLY_ONE.includes(name) && now.length) open = [];
    if (name === "expenses" || name === "income") {
      // The same payment may have come back another way, for example from a bank statement. Each one stands for one.
      const mine = new Set(own.flatMap((r) => [r.id, r.client_id]).filter(Boolean));
      const others = new Map();
      for (const r of now) if (!mine.has(r.id) && !mine.has(r.client_id)) others.set(alike(r), (others.get(alike(r)) || 0) + 1);
      open = open.filter((r) => { const left = others.get(alike(r)); if (!left) return true; others.set(alike(r), left - 1); return false; });
    }
    there += list.length - open.length;
    if (open.length) result[name] = open;
  }
  const empty = !(budget.total > 0) && !Object.keys(budget.limits).length;
  const planned = backup.budget.total > 0 || Object.keys(backup.budget.limits).length > 0;
  return { rows: result, count: Object.values(result).reduce((n, x) => n + x.length, 0), there, budget: empty && planned ? backup.budget : null };
}

/** The order in which tables come back. Subscriptions are last, because they book payments that are not there yet. */
export const inOrder = (names) => [...names].sort((a, b) => (a === "subscriptions") - (b === "subscriptions"));

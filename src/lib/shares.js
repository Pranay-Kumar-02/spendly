// Bills split with friends: who pays how much, who still owes what, and which payment settles it.
import { daysBetween } from "./dates.js";
import { add, parseAmount, total } from "./money.js";

const ME = /^(?:me|i|myself)$/i;
const key = (name) => name.trim().toLowerCase().replace(/\s+/g, " ");
const words = (name) => key(name).split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean);

/** Reads "Ravi 500, Asha": people, some with a fixed amount. */
export function people(text) {
  const found = new Map();
  for (const part of String(text || "").split(/[,،](?!\d)|;|\n/)) {
    const [, name, amount] = /^(.*?)(?:[\s:=-]*(?:₹|rs\.?)?\s*(\d[\d,]*(?:\.\d+)?))?$/i.exec(part.trim());
    const person = name.trim().slice(0, 80);
    if (person && !ME.test(person) && !found.has(key(person))) found.set(key(person), { person, amount: amount ? parseAmount(amount) : null });
  }
  return [...found.values()];
}

/** Everybody without a fixed amount pays the same, the person as well. The odd paisa is theirs, so nothing is lost. */
export function splitUp(amount, text) {
  const list = people(text);
  if (!list.length || !(amount > 0)) return null;
  const rest = add(amount, -total(list));
  const open = list.filter((x) => x.amount === null).length;
  const each = Math.floor((rest * 100) / (open + 1) + 1e-6) / 100;
  const mine = add(rest, -each * open);
  return { mine, others: list.map((x) => ({ person: x.person, amount: x.amount ?? each })), fits: mine > 0 && each > 0 };
}

/** One row per person who has something open. `net` is above zero when they owe the person using the app. */
export function standing(shares) {
  const groups = new Map();
  for (const row of shares) {
    if (row.settled) continue;
    if (!groups.has(key(row.person))) groups.set(key(row.person), { person: row.person, net: 0, rows: [] });
    const group = groups.get(key(row.person));
    group.net = add(group.net, row.owed_to_me ? row.amount : -row.amount);
    group.rows.push(row);
  }
  const list = [...groups.values()].sort((a, b) => b.net - a.net);
  return { list, owed: total(list.filter((x) => x.net > 0), "net"), owe: 0 - total(list.filter((x) => x.net < 0), "net") };
}

export const PART = "Part payment"; // the note of money that was paid back in part
export const REFUND = "Refund"; // the note of money that a shop pays back
const SLOW = 10; // days after which a refund is worth asking for
/** Refunds that should have come by now: { id, person, amount, days }, the oldest first. */
export const lateRefunds = (shares = [], today) => shares.filter((x) => x.note === REFUND && x.owed_to_me && !x.settled && x.date).map((x) => ({ id: x.id, person: x.person, amount: x.amount, days: daysBetween(x.date, today) })).filter((x) => x.days >= SLOW).sort((a, b) => b.days - a.days);

/**
 * The open shares that a payment settles: the name has to fit, and the amount one share or everything that is open.
 * "Ravi" is found in "RAVI KUMAR". Null when nothing fits.
 */
export function settles({ description, amount, income }, shares, taken = new Set()) {
  const said = words(description || "");
  if (!said.length) return null;
  for (const { net, rows } of standing(shares.filter((x) => !taken.has(x.id))).list) {
    if (!words(rows[0].person).every((w) => said.includes(w))) continue;
    if (net === (income ? amount : -amount)) return rows.map((x) => x.id);
    const one = rows.find((x) => x.owed_to_me === income && x.amount === amount && x.amount <= Math.abs(net));
    if (one) return [one.id];
  }
  return null;
}

// What is usual for one person, worked out on the device: entries they add often, amounts that look
// like a mistake, and a budget that fits how they really spend.
import { addDays, addMonths, dayOf, monthOf } from "./dates.js";
import { median, plain, regular } from "./forecast.js";
import { total } from "./money.js";
import { byCategory, inMonth } from "./summary.js";

const DAYS = 60;
const OFTEN = 3; // on so many different days
/** Hours between two times of the day, across midnight as well. */
const apart = (a, b) => Math.min(Math.abs(a - b), 24 - Math.abs(a - b));

/** Small things that are bought again and again for the same price, the likeliest at this hour first. */
export function usualEntries(expenses, today, hour, most = 4) {
  const from = addDays(today, -DAYS);
  const monthly = new Set(regular(expenses, today).flatMap((r) => r.rows));
  const groups = new Map();
  for (const row of expenses) {
    if (!(row.date >= from && row.date <= today) || row.subscription_id || monthly.has(row)) continue;
    const key = `${row.category}|${plain(row.description)}|${row.amount}`;
    if (!groups.has(key)) groups.set(key, { key, category: row.category, description: row.description || "", amount: row.amount, days: new Set(), score: 0 });
    const group = groups.get(key);
    group.days.add(row.date);
    const age = (Date.parse(today) - Date.parse(row.date)) / 864e5;
    // The time counts only when it was written down on the day itself.
    const made = row.created_at && new Date(row.created_at);
    const near = made && dayOf(made) === row.date && apart(made.getHours(), hour) <= 2;
    group.score += 0.5 ** (age / 14) * (near ? 2 : 1);
  }
  return [...groups.values()].filter((g) => g.days.size >= OFTEN).sort((a, b) => b.score - a.score).slice(0, most)
    .map(({ key, category, description, amount }) => ({ key, category, description, amount }));
}

/** Something to look at again before saving: { kind: "double" } or { kind: "large", most }. Null when all is usual. */
export function doubt({ amount, category, description, date }, expenses, today) {
  if (!(amount > 0)) return null;
  const name = plain(description);
  if (expenses.some((r) => r.date === date && r.amount === amount && r.category === category && (!name || !plain(r.description) || plain(r.description) === name))) return { kind: "double" };
  const from = addDays(today, -120);
  const own = expenses.filter((r) => r.category === category && r.date >= from);
  const same = name ? own.filter((r) => plain(r.description) === name) : [];
  const peers = same.length >= 4 ? same : own.length >= 8 ? own : null;
  const top = peers && Math.max(...peers.map((r) => r.amount));
  return top && amount > top * 4 ? { kind: "large", most: top } : null;
}

const up = (value) => { const step = value > 5000 ? 500 : 100; return Math.ceil(value / step - 1e-9) * step; };
/** A budget from the last three full months: the middle month of each category, rounded up. */
export function suggestBudget(expenses, today) {
  const first = expenses.reduce((min, r) => (r.date && r.date < min ? r.date : min), today);
  // A month that was joined late would make the budget too small.
  const start = +first.slice(8) > 5 ? addMonths(monthOf(first), 1) : monthOf(first);
  const months = [-1, -2, -3].map((n) => addMonths(monthOf(today), n)).filter((x) => x >= start).map((x) => inMonth(expenses, x)).filter((x) => x.length);
  if (!months.length) return null;
  const lists = months.map((rows) => new Map(byCategory(rows).map((c) => [c.name, c.amount])));
  const limits = {};
  for (const name of new Set(lists.flatMap((x) => [...x.keys()]))) {
    const usual = median(lists.map((x) => x.get(name) || 0));
    if (usual > 0) limits[name] = up(usual);
  }
  const planned = Object.values(limits).reduce((a, b) => a + b, 0);
  return { months: months.length, limits, total: Math.max(up(median(months.map((x) => total(x)))), planned) };
}

// What is usual for one person, worked out on the device: entries they add often, amounts that look
// like a mistake, and a budget that fits how they really spend.
import { addDays, addMonths, dayOf, daysBetween, monthOf } from "./dates.js";
import { median, plain, regular } from "./forecast.js";
import { add, total } from "./money.js";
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

const LOOK_BACK = 120; // payments that come every month are known for about as long
/**
 * Days on which nothing was spent by choice: { month, streak, best, now }. Rent and subscriptions would come anyway, so
 * they do not count. Today is not over yet: `now` says whether it is still one. Null before the second day.
 */
export function quietDays(expenses, today) {
  const first = expenses.reduce((min, r) => (r.date && r.date < min ? r.date : min), today);
  if (first === today) return null;
  const monthly = new Set(regular(expenses, today).flatMap((r) => r.rows));
  const spent = new Set(expenses.filter((r) => !r.subscription_id && !monthly.has(r)).map((r) => r.date));
  let [month, streak, best] = [0, 0, 0];
  for (let day = daysBetween(first, today) > LOOK_BACK ? addDays(today, -LOOK_BACK) : first; day < today; day = addDays(day, 1)) {
    if (spent.has(day)) { streak = 0; continue; }
    best = Math.max(best, ++streak);
    if (monthOf(day) === monthOf(today)) month++;
  }
  return { month, streak, best, now: !spent.has(today) };
}

const EVENING = 20;
/** The next evenings on which the phone asks for the entries: a week, so somebody who stopped is not asked for ever. */
export function evenings(rows, now, days = 7) {
  const today = dayOf(now);
  const written = [...rows.expenses, ...rows.income].some((r) => r.date === today || (r.created_at && dayOf(new Date(r.created_at)) === today));
  return Array.from({ length: days }, (_, i) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + i, EVENING)).filter((at, i) => at > now && !(i === 0 && written));
}

const WINDOW = 90;
const SHORTEST = 28; // days to go by before anything is said about a year
const AGAIN = 6; // on so many different days
const MUST = ["Rent", "Health", "Education", "Utilities"]; // nobody stops these to save money
/**
 * What is bought again and again, and what it comes to in a year: { days, list: [{ key, name, category, times, perMonth,
 * each, year }] }, the dearest first. What comes once a month is not a habit. Null while there are too few days.
 */
export function habits(expenses, today, most = 12) {
  const past = expenses.filter((r) => r.date && r.date <= today);
  const first = past.reduce((min, r) => (r.date < min ? r.date : min), today);
  const days = Math.min(WINDOW, daysBetween(first, today) + 1);
  if (days < SHORTEST) return null;
  const from = addDays(today, 1 - days);
  const monthly = new Set(regular(expenses, today).flatMap((r) => r.rows));
  const groups = new Map();
  for (const row of past) {
    const name = plain(row.description);
    if (row.date < from || !name || MUST.includes(row.category) || row.subscription_id || monthly.has(row)) continue;
    if (!groups.has(name)) groups.set(name, { key: name, name: row.description.trim(), category: row.category, last: row.date, spent: 0, times: 0, days: new Set() });
    const group = groups.get(name);
    group.spent = add(group.spent, row.amount);
    group.times++;
    group.days.add(row.date);
    if (row.date >= group.last) Object.assign(group, { last: row.date, name: row.description.trim(), category: row.category });
  }
  const list = [...groups.values()].filter((g) => g.days.size >= AGAIN).map(({ key, name, category, spent, times }) => ({
    key, name, category, times, perMonth: Math.round((times / days) * 30.4), each: Math.round(spent / times), year: Math.round((spent / days) * 365),
  }));
  return { days, list: list.sort((a, b) => b.year - a.year).slice(0, most) };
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

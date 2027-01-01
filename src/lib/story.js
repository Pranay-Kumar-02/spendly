// What one month or one year looked like, in a few cards. Everything comes from the person's own entries; a card without
// anything to say is left out.
import { add, percent, total } from "./money.js";
import { addDays, addMonths, daysInMonth, monthOf } from "./dates.js";
import { once } from "./once.js";
import { byCategory, totals } from "./summary.js";

const plain = (text) => (text || "").trim().toLowerCase();

/** Gives { month, over, spent, cards } or null when nothing was spent. `month` is "2026-12" or a whole year, "2026". One that is still running is told up to today. */
export const story = once(({ expenses, income }, month, today) => {
  const year = month.length === 4;
  const within = (rows, time) => rows.filter((r) => r.date?.startsWith(time) && r.date <= today);
  const mine = within(expenses, month);
  if (!mine.length) return null;
  const over = month < today.slice(0, month.length);
  const { earned, spent, left } = totals(within(income, month), mine);
  const first = [...expenses, ...income].reduce((min, r) => (r.date && r.date < min ? r.date : min), today);
  const cards = [];
  // Half a month is not compared with a whole one, and a year not with one that began in summer.
  const last = year ? String(month - 1) : addMonths(month, -1);
  const before = over && (!year || first <= `${last}-01-31`) ? total(within(expenses, last)) : 0;
  cards.push({ kind: "spent", amount: spent, ...(before > 0 && { change: add(spent, -before), share: percent(Math.abs(spent - before), before) }) });

  const [top] = byCategory(mine);
  cards.push({ kind: "top", category: top.name, amount: top.amount, share: top.share });
  if (year) {
    const months = new Map();
    for (const r of mine) months.set(monthOf(r.date), add(months.get(monthOf(r.date)) || 0, r.amount));
    const [most] = [...months].sort((a, b) => b[1] - a[1]);
    if (months.size > 1) cards.push({ kind: "month", month: most[0], amount: most[1], share: percent(most[1], spent) });
  }
  const biggest = mine.reduce((most, r) => (r.amount > most.amount ? r : most));
  if (mine.length > 1) cards.push({ kind: "biggest", name: biggest.description, category: biggest.category || "Other", amount: biggest.amount, day: biggest.date });

  const places = new Map();
  for (const r of mine) {
    const key = plain(r.description);
    if (!key || r.subscription_id) continue;
    const one = places.get(key) || { name: r.description.trim(), category: r.category || "Other", count: 0, amount: 0 };
    places.set(key, { ...one, count: one.count + 1, amount: add(one.amount, r.amount) });
  }
  const often = [...places.values()].sort((a, b) => b.count - a.count || b.amount - a.amount)[0];
  if (often?.count >= 3) cards.push({ kind: "often", ...often });

  // Days before the very first entry are not days without spending. Today is not over yet.
  const start = year ? `${month}-01-01` : `${month}-01`;
  const from = first > start ? first : start;
  const to = !over ? addDays(today, -1) : year ? `${month}-12-31` : `${month}-${daysInMonth(month)}`;
  const spentOn = new Set(mine.map((r) => r.date));
  let free = 0;
  for (let day = from; day <= to; day = addDays(day, 1)) if (!spentOn.has(day)) free++;
  if (free > 0) cards.push({ kind: "free", count: free });

  if (earned > 0) cards.push({ kind: "kept", amount: left, share: percent(left, earned) });
  return { month, over, spent, cards };
});

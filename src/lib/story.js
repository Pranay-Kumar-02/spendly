// What one month looked like, in a few cards. Everything comes from the person's own entries; a card without
// anything to say is left out.
import { add, percent, total } from "./money.js";
import { addDays, addMonths, daysInMonth, monthOf } from "./dates.js";
import { byCategory, inMonth, totals } from "./summary.js";

const plain = (text) => (text || "").trim().toLowerCase();

/** Gives { month, over, spent, cards } or null when nothing was spent. A month that is still running is told up to today. */
export function story({ expenses, income }, month, today) {
  const mine = inMonth(expenses, month).filter((r) => r.date <= today);
  if (!mine.length) return null;
  const over = month < monthOf(today);
  const { earned, spent, left } = totals(inMonth(income, month).filter((r) => r.date <= today), mine);
  const cards = [];
  // Half a month is not compared with a whole one.
  const before = over ? total(inMonth(expenses, addMonths(month, -1))) : 0;
  cards.push({ kind: "spent", amount: spent, ...(before > 0 && { change: add(spent, -before), share: percent(Math.abs(spent - before), before) }) });

  const [top] = byCategory(mine);
  cards.push({ kind: "top", category: top.name, amount: top.amount, share: top.share });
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
  const first = [...expenses, ...income].reduce((min, r) => (r.date && r.date < min ? r.date : min), today);
  const from = first > `${month}-01` ? first : `${month}-01`;
  const to = over ? `${month}-${daysInMonth(month)}` : addDays(today, -1);
  const spentOn = new Set(mine.map((r) => r.date));
  let free = 0;
  for (let day = from; day <= to; day = addDays(day, 1)) if (!spentOn.has(day)) free++;
  if (free > 0) cards.push({ kind: "free", count: free });

  if (earned > 0) cards.push({ kind: "kept", amount: left, share: percent(left, earned) });
  return { month, over, spent, cards };
}

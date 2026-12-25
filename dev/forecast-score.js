// How close the forecast comes, on simulated people (no real data). Each has rent, bills and daily habits,
// some large purchases, and habits that slowly change. Usage: node dev/forecast-score.js [people] [first]
import { pathToFileURL } from "node:url";
import { addDays, addMonths, daysInMonth, monthOf } from "../src/lib/dates.js";
import { total } from "../src/lib/money.js";
import { forecast } from "../src/lib/forecast.js";

function random(seed) { let n = seed * 7919 + 1; const next = () => (n = (n * 48271) % 2147483647) / 2147483647; next(); return { next, bell: () => Math.sqrt(-2 * Math.log(next() + 1e-12)) * Math.cos(2 * Math.PI * next()) }; }
export function person(seed, last = "2026-11-30") {
  const { next, bell } = random(seed);
  const expenses = [];
  const put = (date, amount, category, description) => expenses.push({ date, amount: Math.round(Math.max(amount, 5)), category, description });
  const habit = 150 + next() * 900;
  const [busy, weekend, drift, wild, large] = [0.5 + next() * 0.5, 1 + next(), (next() - 0.5) * 0.006, 0.4 + next() * 0.6, next() * 0.06];
  const fixed = [["Rent", 6000 + next() * 20000, 1 + Math.floor(next() * 8), 0], ["Electricity", 600 + next() * 2500, 8 + Math.floor(next() * 15), 0.15], ["Mobile recharge", 299, 5 + Math.floor(next() * 22), 0], ["School fees", next() < 0.4 ? 2000 + next() * 6000 : 0, 10, 0]];
  const from = addDays(last, -150);
  for (let d = from, i = 0; d <= last; d = addDays(d, 1), i++) {
    const week = new Date(`${d}T00:00:00Z`).getUTCDay() % 6 === 0 ? weekend : 1;
    if (next() < busy) put(d, habit * week * (1 + drift * i) * Math.exp(bell() * wild - wild ** 2 / 2), ["Food", "Groceries", "Transport"][Math.floor(next() * 3)], ["Lunch", "Market", "Auto", ""][Math.floor(next() * 4)]);
    if (next() < large) put(d, habit * (4 + next() * 12), "Shopping", "Clothes");
  }
  // Each fixed cost once a month, a day or two around its usual day.
  for (let m = monthOf(from); m <= monthOf(last); m = addMonths(m, 1))
    for (const [name, amount, day, change] of fixed) {
      const date = `${m}-${String(Math.min(Math.max(day + Math.round(bell()), 1), 28)).padStart(2, "0")}`;
      if (amount && date >= from && date <= last) put(date, amount * (1 + bell() * change), name === "School fees" ? "Education" : name === "Rent" ? "Rent" : "Utilities", name);
    }
  return { expenses, income: [], bills: [], subscriptions: [] };
}
export function score(people = 300, days = [8, 15, 22], first = 1) {
  const result = {};
  for (const day of days) {
    const miss = { forecast: [], pace: [], lastMonth: [] };
    let inside = 0;
    for (let i = first; i < first + people; i++) {
      const all = person(i);
      const today = `2026-11-${String(day).padStart(2, "0")}`;
      const month = monthOf(today);
      const actual = total(all.expenses.filter((r) => monthOf(r.date) === month));
      const f = forecast({ rows: { ...all, expenses: all.expenses.filter((r) => r.date <= today) }, today });
      const off = (v) => (Math.abs(v - actual) / actual) * 100;
      miss.forecast.push(off(f.expected));
      miss.pace.push(off((f.spent / day) * daysInMonth(month)));
      miss.lastMonth.push(off(total(all.expenses.filter((r) => monthOf(r.date) === addMonths(month, -1)))));
      if (actual >= f.low && actual <= f.high) inside++;
    }
    const middle = (list) => list.reduce((a, b) => a + b, 0) / list.length;
    result[day] = { forecast: middle(miss.forecast), pace: middle(miss.pace), lastMonth: middle(miss.lastMonth), inside: (inside / people) * 100 };
  }
  return result;
}
if (import.meta.url === pathToFileURL(process.argv[1]).href)
  for (const [day, s] of Object.entries(score(+process.argv[2] || 300, undefined, +process.argv[3] || 1))) console.log(`on day ${day}: off by ${s.forecast.toFixed(1)}% on average (same pace as so far ${s.pace.toFixed(1)}%, same as last month ${s.lastMonth.toFixed(1)}%), inside the range ${s.inside.toFixed(0)}%`);

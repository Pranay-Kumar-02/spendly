// How often the warning "the budget runs out" is right, on simulated people (no real data) with budgets from
// 75% to 125% of what they really spend. Usage: node dev/warning-score.js [people] [first]
import { total } from "../src/lib/money.js";
import { monthOf } from "../src/lib/dates.js";
import { shortage } from "../src/lib/forecast.js";
import { person } from "./forecast-score.js";

const [people, first] = [+process.argv[2] || 200, +process.argv[3] || 5000];
for (const day of [6, 8, 15, 22]) {
  const today = `2026-11-${String(day).padStart(2, "0")}`;
  let warned = 0, right = 0, over = 0, close = 0;
  for (let i = first; i < first + people; i++) {
    const all = person(i);
    const actual = total(all.expenses.filter((r) => monthOf(r.date) === "2026-11"));
    const budget = Math.round(actual * (0.75 + (i % 11) * 0.05));
    const known = all.expenses.filter((r) => r.date <= today);
    if (total(known.filter((r) => monthOf(r.date) === "2026-11")) > budget) continue; // already over, another alert says so
    const warning = shortage({ rows: { ...all, expenses: known }, budget, today });
    if (actual > budget) over++;
    if (warning) { warned++; if (actual > budget) right++; else if (actual > budget * 0.95) close++; }
  }
  console.log(`day ${day}: ${warned} warnings, ${right} right (${Math.round((right / warned) * 100)}%), ${close} more within 5%; ${right} of ${over} months over budget were seen`);
}

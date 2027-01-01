// From one salary to the next: what is promised already, what should be put aside, and what is left for each day.
// It works with the money that is there now, so it needs neither a budget nor a guess.
import { overview } from "./accounts.js";
import { addDays, addMonths, daysBetween, daysInMonth, monthOf, nextDue } from "./dates.js";
import { plain, regular } from "./forecast.js";
import { withHelpers } from "./helpers.js";
import { add, total } from "./money.js";
import { costsOf } from "./renewals.js";
import { standing } from "./shares.js";
import { isOurs } from "./categories.js";

const on = (month, day) => `${month}-${String(Math.min(day, daysInMonth(month))).padStart(2, "0")}`;
const LATE = 7; // a regular payment that is later than this was probably skipped

/** What to put away each month for a goal, to be on time. */
export function perMonth(goal, day) {
  const left = add(goal.target, -goal.saved);
  if (left <= 0 || !goal.deadline || goal.deadline <= day) return null;
  return Math.ceil(left / Math.max(daysBetween(day, goal.deadline) / 30.44, 1));
}

/** The last salary and the day of the next one: { last, next, amount }. Null when no income looks like a salary. */
export function payday(income, today) {
  const past = income.filter((r) => r.date && r.date <= today);
  const [steady] = [...regular(past, today)].sort((a, b) => (b.kind === "Salary") - (a.kind === "Salary") || b.amount - a.amount);
  const newest = (rows) => rows.reduce((a, b) => (!a || b.date > a.date ? b : a), null);
  const last = steady ? newest(steady.rows) : newest(past.filter((r) => r.type === "Salary" && daysBetween(r.date, today) <= 45));
  if (!last) return null;
  // Paid on the last day of each month: the 30th of November and the 31st of December.
  const atEnd = steady?.rows.every((r) => +r.date.slice(8) === daysInMonth(monthOf(r.date)));
  const day = atEnd ? 31 : steady?.day ?? +last.date.slice(8);
  const month = monthOf(today);
  const here = on(month, day);
  return { last: last.date, amount: last.amount, next: here > today && monthOf(last.date) !== month ? here : on(addMonths(month, 1), day) };
}

/** Everything that has to be paid before the next salary: [{ id, name, amount, date, to }], the first one first. */
export function promised(stored, today, next) {
  const rows = withHelpers(stored, today);
  const list = [];
  const put = (id, name, amount, date, to) => { if (amount > 0 && (!date || date < next)) list.push({ id, name, amount, date, to }); };
  for (const b of rows.bills) if (!b.is_paid) put(`bill-${b.id}`, b.name, b.amount, b.due_date, b.to || "/bills");
  for (const c of rows.creditcards) put(`card-${c.id}`, c.card_name, c.due_amount, c.due_date, "/creditcard");
  for (const s of rows.subscriptions) {
    // Until today it is booked already. A weekly one comes several times.
    for (let day = s.next_date, n = 0; day && day < next && n < 10; day = nextDue(day, s.cycle, s.billing_day || undefined), n++) if (day > today) put(`sub-${s.id}-${day}`, s.name, s.amount, day, "/subscriptions");
  }
  for (const r of rows.renewals || []) if (costsOf(r.kind) && r.end_date >= today) put(`renewal-${r.id}`, r.name, r.amount, r.end_date, "/renewals");
  for (const x of standing(rows.shares || []).list) if (x.net < 0) put(`owe-${x.person}`, x.person, -x.net, null, "/split");
  // Rent, school fees and the like come back each month without being a bill.
  const names = [...rows.bills, ...rows.subscriptions, ...(rows.helpers || [])].map((x) => plain(x.name)).filter(Boolean);
  for (const r of regular(rows.expenses.filter((x) => !x.subscription_id), today)) {
    if (names.some((n) => plain(r.name).includes(n))) continue;
    const month = monthOf(today);
    for (const day of [!r.done && on(month, r.day), on(addMonths(month, 1), r.day)]) if (day && daysBetween(day, today) <= LATE) put(`again-${r.name}-${day}`, r.name, r.amount, day < today ? today : day, "/expenses");
  }
  return list.sort((a, b) => ((a.date || "") < (b.date || "") ? -1 : 1)).map((x) => ({ ...x, own: isOurs(x.name) }));
}

const YEAR = 366;
/** What comes later but is easier to pay when a part is put away now: goals, and costs that come once in a while. */
export function putAside(rows, today, next) {
  const list = rows.goals.map((g) => ({ id: `goal-${g.id}`, name: g.name, amount: perMonth(g, today), date: g.deadline, to: "/goals" }));
  const part = (id, name, amount, date, to) => {
    if (amount > 0 && date >= next && daysBetween(today, date) <= YEAR) list.push({ id, name, amount: Math.ceil(amount / Math.max(Math.round(daysBetween(today, date) / 30.44), 1)), whole: amount, date, to });
  };
  for (const r of rows.renewals || []) if (costsOf(r.kind)) part(`renewal-${r.id}`, r.name, r.amount, r.end_date, "/renewals");
  for (const s of rows.subscriptions) if (["Yearly", "Quarterly"].includes(s.cycle) && s.next_date) part(`sub-${s.id}`, s.name, s.amount, s.next_date, "/subscriptions");
  return list.filter((x) => x.amount > 0).sort((a, b) => (a.date < b.date ? -1 : 1));
}

/** The money that is there: in the accounts that count, or, without accounts, what is left of the last salary. */
export function moneyNow(rows, today, { without = [], last } = {}) {
  if (rows.accounts?.length) return total(overview(rows, today).list.filter((a) => !without.includes(a.id)), "now");
  if (!last) return null;
  const since = (list) => total(list.filter((r) => r.date >= last && r.date <= today));
  return Math.max(add(since(rows.income), -since(rows.expenses)), 0);
}

/** The sum of it all. `perDay` counts today as well, and is 0 when nothing is free. */
export function plan({ have, need, aside, today, next }) {
  const days = Math.max(daysBetween(today, next), 1);
  const free = add(have, -total(need), -total(aside));
  return { need: total(need), aside: total(aside), free, days, perDay: Math.max(Math.floor(free / days), 0) };
}

/** True on the day the salary came and the two days after. */
export const justPaid = (income, today) => income.some((r) => r.type === "Salary" && r.date > addDays(today, -3) && r.date <= today);

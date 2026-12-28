// A month day by day: what was spent and earned, and what is still to be paid.
import { daysInMonth, monthOf, nextDue } from "./dates.js";
import { add } from "./money.js";
import { withHelpers } from "./helpers.js";

/** One entry for each day of the month, in order: { date, spent, earned, due: [{ id, name, amount, to, ends }] }. */
export function calendar(all, month, today) {
  const rows = withHelpers(all, today);
  const end = `${month}-${daysInMonth(month)}`;
  const days = Array.from({ length: daysInMonth(month) }, (_, i) => ({ date: `${month}-${String(i + 1).padStart(2, "0")}`, spent: 0, earned: 0, due: [] }));
  const at = (date) => (date && monthOf(date) === month ? days[+date.slice(8) - 1] : null);
  for (const [list, field] of [[rows.expenses, "spent"], [rows.income, "earned"]]) for (const r of list) { const day = at(r.date); if (day) day[field] = add(day[field], r.amount); }
  const put = (date, x) => at(date)?.due.push(x);
  for (const b of rows.bills) if (!b.is_paid) put(b.due_date, { id: b.id, name: b.name, amount: b.amount, to: b.to || "/bills" });
  for (const c of rows.creditcards) if (c.due_amount > 0) put(c.due_date, { id: c.id, name: c.card_name, amount: c.due_amount, to: "/creditcard" });
  // Subscriptions come again and again, so months that are far ahead show them too.
  for (const s of rows.subscriptions) for (let date = s.next_date, n = 0; date && date <= end && n < 600; date = nextDue(date, s.cycle, s.billing_day || undefined), n++) if (date >= today) put(date, { id: s.id, name: s.name, amount: s.amount, to: "/subscriptions" });
  for (const r of rows.renewals || []) put(r.end_date, { id: r.id, name: r.name, amount: 0, to: "/renewals", ends: true });
  return days;
}

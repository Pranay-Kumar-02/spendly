// Bills and payments that suddenly cost more, found in the person's own entries on the device.
// It says nothing unless there is enough to compare with: a wrong alarm is worse than a missed one.
import { addMonths, daysBetween, monthOf } from "./dates.js";
import { median, plain } from "./forecast.js";
import { add } from "./money.js";

const SHOWN = 14; // days
const STEADY = 1.02; // payments this close to each other have a fixed price
const PRICE = { part: 1.03, least: 5, before: 3 };
const USUAL = { part: 1.2, least: 50, before: 3 };
const LOOK_BACK = 12; // months
// Shopping differs each time, so only these are compared when the amount is never the same.
const METERED = ["Utilities", "Rent", "Insurance", "Education", "EMI", "Subscription"];

/** One amount a month for each name. Null for a name that has several in one month, like two electricity meters. */
function byMonth(rows, dateOf) {
  const months = new Map();
  for (const row of rows) {
    const month = monthOf(dateOf(row));
    if (months.has(month)) return null;
    months.set(month, { month, date: dateOf(row), amount: row.amount, row });
  }
  return [...months.values()];
}
const grouped = (rows, nameOf) => {
  const groups = new Map();
  for (const row of rows) {
    const key = plain(nameOf(row));
    if (key) groups.set(key, [...(groups.get(key) || []), row]);
  }
  return groups;
};

/**
 * Newest first: { key, name, amount, more, kind, bill, to }. `kind` is "price" when a fixed price went up, and
 * "usual" when a bill that changes every time is clearly above the others.
 */
export function rises({ expenses = [], bills = [], subscriptions = [] }, today) {
  const from = `${addMonths(monthOf(today), -LOOK_BACK - 2)}-01`;
  const own = expenses.filter((r) => r.date && r.date >= from && r.date <= today && r.amount > 0);
  const due = bills.filter((b) => b.due_date && b.due_date >= from && b.amount > 0 && !b.to); // `to` marks what milk and maid add up to
  const nameOf = (r) => r.description || (r.category === "Rent" ? "Rent" : "");
  const paid = grouped(own, nameOf);
  const billed = grouped(due, (b) => b.name);
  const found = [];
  for (const key of new Set([...billed.keys(), ...paid.keys()])) {
    const fromBills = byMonth(billed.get(key) || [], (b) => b.due_date);
    // A bill that was paid and written down is one payment, not two.
    const fromPaid = byMonth((paid.get(key) || []).filter((r) => !(billed.get(key) || []).some((b) => b.amount === r.amount && Math.abs(daysBetween(b.due_date, r.date)) <= 35)), (r) => r.date);
    if (!fromBills || !fromPaid) continue;
    const list = [...fromBills, ...fromPaid].sort((a, b) => (a.date < b.date ? 1 : -1));
    const [last, ...rest] = list;
    const before = rest.filter((x) => x.month >= addMonths(last.month, -LOOK_BACK));
    if (daysBetween(last.date, today) > SHOWN || last.month === before[0]?.month) continue;
    const isBill = fromBills.includes(last);
    const say = (kind, more) => found.push({ key, name: isBill ? last.row.name : nameOf(last.row), amount: last.amount, more, kind, date: last.date, bill: isBill ? last.row.id : null, to: isBill ? "/bills" : "/expenses" });
    const amounts = before.map((x) => x.amount);
    const recent = amounts.slice(0, PRICE.before);
    if (recent.length === PRICE.before && Math.max(...recent) <= Math.min(...recent) * STEADY) {
      const more = add(last.amount, -recent[0]);
      if (last.amount >= recent[0] * PRICE.part && more >= PRICE.least) say("price", more);
      continue;
    }
    if (amounts.length < USUAL.before || !(fromBills.length || METERED.includes(last.row.category))) continue;
    const usual = median(amounts.slice(0, 6));
    const more = add(last.amount, -usual);
    // Summer is dear every year: the same time of the last year counts as a reason.
    const lastYear = before.filter((x) => x.month <= addMonths(last.month, -11)).map((x) => x.amount);
    if (last.amount < usual * USUAL.part || more < USUAL.least || last.amount <= Math.max(...amounts.slice(0, 6)) || lastYear.some((x) => last.amount <= x * 1.1)) continue;
    say("usual", Math.round(more));
  }
  // A subscription that took more than is written down for it, as a bank message or a statement shows.
  for (const s of subscriptions) {
    const name = plain(s.name);
    const day = s.billing_day || (s.next_date ? +s.next_date.slice(8) : 0);
    if (!name || !day || (s.trial_ends && s.trial_ends > today) || !(s.amount > 0) || found.some((x) => x.key === name)) continue;
    const taken = own.filter((r) => !r.subscription_id && daysBetween(r.date, today) <= SHOWN && (plain(r.description) === name || plain(r.description).startsWith(`${name} `)) && near(+r.date.slice(8), day));
    const last = taken.sort((a, b) => (a.date < b.date ? 1 : -1))[0];
    const more = last && add(last.amount, -s.amount);
    if (!last || last.amount < s.amount * PRICE.part || more < PRICE.least || last.amount > s.amount * 2) continue;
    const at = found.findIndex((x) => x.key === plain(last.description));
    if (at >= 0) found.splice(at, 1);
    found.push({ key: name, name: s.name, amount: last.amount, more, kind: "price", date: last.date, bill: null, to: "/subscriptions" });
  }
  return found.sort((a, b) => (a.date < b.date ? 1 : -1));
}
/** Days of the month that are close, also across its end. */
const near = (a, b, days = 5) => { const gap = Math.abs(a - b); return Math.min(gap, 31 - gap) <= days; };

import { add, percent, total } from "./money.js";
import { ending } from "./renewals.js";
import { lateRefunds } from "./shares.js";
import { runningOut } from "./shopping.js";
import { sortWishes } from "./wishes.js";
import { services } from "./vehicles.js";
import { addDays, addMonths, daysBetween, daysInMonth, monthOf, startOfWeek } from "./dates.js";

export const CATEGORIES = ["Groceries", "Rent", "Transport", "Food", "Health", "Entertainment", "Education", "Shopping", "Utilities", "Other"];
export const INCOME_TYPES = ["Salary", "Freelance", "Business", "Investment", "Other"];

export const inMonth = (rows, month) => rows.filter((row) => row.date && monthOf(row.date) === month);
export const inRange = (rows, from, to) => rows.filter((row) => row.date && (!from || row.date >= from) && (!to || row.date <= to));

export function byCategory(expenses) {
  const groups = new Map();
  for (const row of expenses) {
    const key = row.category || "Other";
    groups.set(key, add(groups.get(key) || 0, row.amount));
  }
  const sum = total(expenses);
  return [...groups].map(([name, amount]) => ({ name, amount, share: percent(amount, sum) })).sort((a, b) => b.amount - a.amount);
}

export const totals = (income, expenses) => {
  const earned = total(income);
  const spent = total(expenses);
  return { earned, spent, left: add(earned, -spent), savingsRate: earned > 0 ? percent(earned - spent, earned) : null };
};

/** One row per month, oldest first, ending with `last`. */
export function monthly(income, expenses, last, count = 12) {
  const rows = Array.from({ length: count }, (_, i) => ({ month: addMonths(last, i - count + 1), earned: 0, spent: 0 }));
  const at = new Map(rows.map((row) => [row.month, row]));
  for (const [list, field] of [[income, "earned"], [expenses, "spent"]])
    for (const entry of list) {
      const row = entry.date && at.get(monthOf(entry.date));
      if (row) row[field] = add(row[field], entry.amount);
    }
  return rows;
}

/** One row per day of the week that holds `day`, Monday first. */
export function weekly(income, expenses, day) {
  const first = startOfWeek(day);
  return Array.from({ length: 7 }, (_, i) => {
    const date = addDays(first, i);
    return { date, earned: total(income.filter((r) => r.date === date)), spent: total(expenses.filter((r) => r.date === date)) };
  });
}

/** Money in minus money out after each day that has an entry. */
export function balanceOverTime(income, expenses) {
  const days = new Map();
  for (const row of income) if (row.date) days.set(row.date, add(days.get(row.date) || 0, row.amount));
  for (const row of expenses) if (row.date) days.set(row.date, add(days.get(row.date) || 0, -row.amount));
  let balance = 0;
  return [...days].sort(([a], [b]) => (a < b ? -1 : 1)).map(([date, change]) => ({ date, balance: (balance = add(balance, change)) }));
}

/**
 * What can be spent today without passing the month's budget.
 * Today's own spending is counted against today, so the amount does not shrink twice.
 */
export function safeToSpend({ budget, expenses, bills = [], subscriptions = [], today }) {
  if (!(budget > 0)) return null;
  const month = monthOf(today);
  const spent = inMonth(expenses, month).filter((r) => r.date <= today);
  const spentToday = total(spent.filter((r) => r.date === today));
  const spentBefore = add(total(spent), -spentToday);
  const end = `${month}-${daysInMonth(month)}`;
  const due = add(
    total(bills.filter((b) => !b.is_paid && b.due_date && b.due_date <= end)),
    total(subscriptions.filter((s) => s.next_date && s.next_date > today && s.next_date <= end)),
  );
  const daysLeft = daysBetween(today, end) + 1;
  const available = add(budget, -spentBefore, -due);
  const perDay = Math.floor(available / daysLeft);
  return {
    month, budget, spent: total(spent), spentToday, due, daysLeft,
    left: add(budget, -total(spent)), perDay: Math.max(perDay, 0), today: add(Math.max(perDay, 0), -spentToday),
    over: add(total(spent), due) > budget, used: percent(total(spent), budget),
  };
}

/** How long the balance lasts at the pace of the last 30 days. Null when there is nothing to measure. */
export function runway(income, expenses, today) {
  const balance = totals(income, expenses).left;
  const recent = expenses.filter((r) => r.date && r.date <= today && daysBetween(r.date, today) < 30);
  if (balance <= 0 || !recent.length) return null;
  const first = expenses.reduce((min, r) => (r.date && r.date < min ? r.date : min), today);
  const days = Math.min(30, daysBetween(first, today) + 1);
  if (days < 7) return null;
  const perDay = total(recent) / days;
  const daysLeft = Math.floor(balance / perDay);
  return { balance, perDay: Math.round(perDay), daysLeft, until: addDays(today, Math.min(daysLeft, 36500)) };
}

/** A score out of 100 from the things that can be measured. Each part is shown, and missing parts are left out. */
export function health({ income, expenses, budget, emergency, cards = [], today }) {
  const months = [0, -1, -2].map((n) => addMonths(monthOf(today), n));
  const recentIn = income.filter((r) => r.date && months.includes(monthOf(r.date)));
  const recentOut = expenses.filter((r) => r.date && months.includes(monthOf(r.date)));
  const { earned, spent, savingsRate } = totals(recentIn, recentOut);
  const scale = (value, bad, good) => Math.round(Math.min(Math.max((value - bad) / (good - bad), 0), 1) * 100);
  const parts = [];
  if (earned > 0) parts.push({ id: "savings", value: savingsRate, score: scale(savingsRate, 0, 30), weight: 40 });
  if (budget > 0 && expenses.length) {
    const used = percent(total(inMonth(expenses, months[0])), budget);
    parts.push({ id: "budget", value: used, score: used <= 100 ? scale(used, 110, 80) : scale(used, 120, 100) * 0.6, weight: 25 });
  }
  if (emergency?.monthly_expense > 0) {
    const covered = emergency.saved / emergency.monthly_expense;
    parts.push({ id: "emergency", value: covered, score: scale(covered, 0, 6), weight: 25 });
  }
  const limit = total(cards, "limit");
  if (limit > 0) {
    const use = percent(total(cards, "used"), limit);
    parts.push({ id: "cards", value: use, score: scale(use, 90, 30), weight: 10 });
  }
  if (!parts.length || (earned === 0 && spent === 0)) return null;
  const weight = parts.reduce((sum, p) => sum + p.weight, 0);
  return { score: Math.round(parts.reduce((sum, p) => sum + p.score * p.weight, 0) / weight), parts };
}

/** What the bell shows. Nothing here is stored; it is worked out from the data each time. */
export function alerts({ expenses, budget, limits = {}, bills, subscriptions, cards, renewals, vehicles, shares, shopping, wishes, today, prefs = {}, ahead = null, higher = [] }) {
  const list = [];
  const month = inMonth(expenses, monthOf(today));
  if (ahead && prefs.budget_alerts !== false) list.push({ ...ahead, id: "ahead", kind: "ahead", limit: ahead.kind, to: "/advisor" });
  if (prefs.budget_alerts !== false) {
    const used = percent(total(month), budget);
    if (budget > 0 && used >= 80) list.push({ id: "budget", kind: used > 100 ? "over" : "near", used, to: "/budget" });
    for (const { name, amount } of byCategory(month))
      if (limits[name] > 0 && amount >= limits[name] * 0.8)
        list.push({ id: `limit-${name}`, kind: amount > limits[name] ? "limitOver" : "limitNear", name, amount, limit: limits[name], to: "/budget" });
  }
  if (prefs.bill_reminders !== false) {
    const due = (id, kind, name, amount, date, to) => {
      const days = date ? daysBetween(today, date) : Infinity;
      if (days <= 3) list.push({ id, kind, name, amount, days, date, to });
    };
    for (const b of bills) if (!b.is_paid) due(`bill-${b.id}`, "bill", b.name, b.amount, b.due_date, b.to || "/bills");
    for (const c of cards) if (c.due_amount > 0) due(`card-${c.id}`, "card", c.card_name, c.due_amount, c.due_date, "/creditcard");
    for (const s of subscriptions) due(`sub-${s.id}`, s.trial_ends > today ? "trial" : "subscription", s.name, s.amount, s.next_date, "/subscriptions");
    for (const r of ending(renewals, today)) list.push({ id: `renewal-${r.id}`, kind: "ends", name: r.name, days: r.left, to: "/renewals" });
    for (const v of services(vehicles, expenses, today)) list.push({ id: `service-${v.id}`, kind: "service", name: v.name, left: v.left, to: "/vehicles" });
    for (const r of lateRefunds(shares, today)) list.push({ id: `refund-${r.id}`, kind: "refund", name: r.person, amount: r.amount, days: r.days, to: "/split" });
    for (const x of runningOut(shopping, expenses, today)) list.push({ id: `again-${x.item.id}`, kind: "again", name: x.item.name, left: x.left, to: "/shopping" });
    for (const r of higher) list.push({ id: `rise-${r.key}`, kind: "rise", fixed: r.kind === "price", name: r.name, amount: r.amount, more: r.more, to: r.to });
    for (const w of sortWishes(wishes, today).over) list.push({ id: `wish-${w.id}`, kind: "wish", name: w.name, to: "/wishes" });
  }
  return list;
}

/**
 * What the phone app reminds of while it is closed: three days before and on the day, at nine in the morning.
 * Subscriptions are booked by themselves, so they are announced only before.
 */
export function reminders({ bills, subscriptions, cards, renewals = [], wishes = [] }, prefs, now) {
  if (prefs.bill_reminders === false) return [];
  const due = [
    ...bills.filter((b) => !b.is_paid).map((b) => ({ name: b.name, date: b.due_date, to: b.to || "/bills", days: [3, 0] })),
    ...cards.filter((c) => c.due_amount > 0).map((c) => ({ name: c.card_name, date: c.due_date, to: "/creditcard", days: [3, 0] })),
    // A free trial has to be cancelled in time, so the day before is announced too.
    ...subscriptions.map((s) => { const trial = Boolean(s.trial_ends) && s.trial_ends === s.next_date; return { name: s.name, date: s.next_date, to: "/subscriptions", days: trial ? [3, 1] : [3], ...(trial && { trial }) }; }),
    ...renewals.map((r) => ({ name: r.name, date: r.end_date, to: "/renewals", days: [30, 7, 1], ends: true })),
    ...wishes.filter((w) => w.state === "waiting").map((w) => ({ name: w.name, date: w.wait_until, to: "/wishes", days: [0], wish: true })),
  ].filter((x) => x.date);
  const list = due.flatMap(({ days, date, ...x }) => days.map((before) => {
    const [year, month, day] = date.split("-").map(Number);
    return { ...x, before, at: new Date(year, month - 1, day - before, 9) };
  }));
  return list.filter((x) => x.at > now).sort((a, b) => a.at - b.at).slice(0, 60); // phones keep a limited number
}

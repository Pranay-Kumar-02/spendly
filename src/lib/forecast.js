// Looks ahead: what this month will probably cost, whether the money lasts, and whether a price fits.
// Plain sums over the person's own entries. Nothing here is a promise, so every result has a range.
import { loan } from "./calculators.js";
import { addDays, addMonths, daysBetween, daysInMonth, monthOf, startOfWeek } from "./dates.js";
import { add, total } from "./money.js";
import { once } from "./once.js";
import { byCategory, inMonth, inRange, totals } from "./summary.js";

const DAYS = 84; // everyday spending is measured over twelve weeks, so each weekday counts equally
const WIDE = 1.3; // about 8 of 10 months end inside the range, see dev/forecast-score.js
export const median = (list) => { const s = [...list].sort((a, b) => a - b); const i = s.length >> 1; return s.length % 2 ? s[i] : (s[i - 1] + s[i]) / 2; };
export const plain = (text) => String(text || "").toLowerCase().replace(/[\d\s.,/_-]+/g, " ").trim();
const on = (month, day) => `${month}-${String(Math.min(day, daysInMonth(month))).padStart(2, "0")}`;

/** Entries that come back once a month with a similar amount: rent, school fees, a salary. */
export const regular = once((rows, today) => {
  const month = monthOf(today);
  const from = addMonths(month, -4);
  const groups = new Map();
  for (const row of rows) {
    if (!row.date || row.date > today || monthOf(row.date) < from) continue;
    const kind = row.category || row.type || "Other";
    const key = `${kind}|${plain(row.description)}`;
    if (!groups.has(key)) groups.set(key, { name: row.description?.trim() || kind, kind, rows: [] });
    groups.get(key).rows.push(row);
  }
  const found = [];
  for (const { name, kind, rows: list } of groups.values()) {
    const months = new Set(list.map((r) => monthOf(r.date)));
    const before = list.filter((r) => monthOf(r.date) < month);
    if (new Set(before.map((r) => monthOf(r.date))).size < 2 || list.length > months.size) continue;
    if (!months.has(month) && !months.has(addMonths(month, -1))) continue; // it has stopped
    const amount = median(before.map((r) => r.amount));
    const days = before.map((r) => +r.date.slice(8));
    const day = Math.round(median(days));
    if (before.some((r) => Math.abs(r.amount - amount) > amount * 0.35) || days.some((d) => Math.abs(d - day) > 6)) continue;
    found.push({ name, kind, amount: Math.round(amount * 100) / 100, day, done: months.has(month), rows: list });
  }
  return found;
});

/** Payments that are already known for the days after today, each counted once. */
function known({ bills = [], subscriptions = [] }, monthly, today, end) {
  const month = monthOf(today);
  const list = [
    ...bills.filter((b) => !b.is_paid && b.due_date && b.due_date <= end).map((b) => ({ name: b.name, amount: b.amount, date: b.due_date < today ? today : b.due_date })),
    ...subscriptions.filter((s) => s.next_date && s.next_date > today && s.next_date <= end).map((s) => ({ name: s.name, amount: s.amount, date: s.next_date })),
  ];
  const names = [...bills, ...subscriptions].map((x) => plain(x.name)).filter(Boolean);
  for (const r of monthly) {
    // One that is more than a week late has probably been skipped or not written down.
    const date = on(month, r.day);
    if (r.done || daysBetween(date, today) > 7 || names.some((n) => plain(r.name).includes(n))) continue;
    list.push({ name: r.name, kind: r.kind, amount: r.amount, date: date <= today ? addDays(today, 1) : date });
  }
  return list.filter((x) => x.date <= end).sort((a, b) => (a.date < b.date ? -1 : 1));
}

/**
 * What the month will probably cost. `limit` is the budget, or else this month's income.
 * Null when there are fewer than two weeks of entries to go by.
 */
export const forecast = ({ rows, budget = 0, today }) => lookAhead(rows, budget, today);
const lookAhead = once((rows, budget, today) => {
  const month = monthOf(today);
  const end = on(month, 31);
  const past = rows.expenses.filter((r) => r.date && r.date <= today);
  const first = past.reduce((min, r) => (r.date < min ? r.date : min), today);
  const days = Math.min(DAYS, daysBetween(first, today));
  if (days < 14 || past.length < 8) return null;
  const monthly = regular(rows.expenses, today);
  const fixed = new Set(monthly.flatMap((r) => r.rows));
  const names = [...(rows.bills || []), ...(rows.subscriptions || [])].map((x) => plain(x.name)).filter(Boolean);
  const start = addDays(today, -days);
  const each = Array(days).fill(0);
  for (const r of past)
    if (r.date >= start && r.date < today && !fixed.has(r) && !names.includes(plain(r.description))) each[daysBetween(start, r.date)] += r.amount;
  // A single huge purchase says little about the days to come, so it counts only in part. The range knows it can happen.
  const usual = each.filter(Boolean).sort((a, b) => a - b);
  const top = usual.length ? usual[Math.floor((usual.length - 1) * 0.95)] * 1.5 : 0;
  const cut = each.map((v) => Math.min(v, top));
  const perDay = cut.reduce((a, b) => a + b, 0) / days;
  const spread = Math.sqrt(each.reduce((a, b) => a + (b - perDay) ** 2, 0) / Math.max(days - 1, 1));

  const spent = total(inMonth(past, month));
  const coming = known(rows, monthly, today, end);
  const left = daysBetween(today, end);
  const range = (n) => WIDE * spread * Math.sqrt(n + (n * n) / days);
  const path = [];
  let sum = 0;
  for (let d = `${month}-01`; d <= end; d = addDays(d, 1)) {
    if (d <= today) {
      sum = add(sum, total(past.filter((r) => r.date === d)));
      path.push({ date: d, expected: sum, low: sum, high: sum });
      continue;
    }
    const n = daysBetween(today, d);
    const due = total(coming.filter((x) => x.date <= d));
    const middle = spent + due + perDay * n;
    path.push({ date: d, expected: Math.round(middle), low: Math.round(Math.max(middle - range(n), spent + due)), high: Math.round(middle + range(n)) });
  }
  const last = path.at(-1);
  const incomes = regular(rows.income, today);
  const pay = add(total(inMonth(rows.income, month).filter((r) => r.date <= today)), total(incomes.filter((r) => !r.done && daysBetween(on(month, r.day), today) <= 7)));
  const limit = budget > 0 ? { kind: "budget", amount: budget } : pay > 0 ? { kind: "income", amount: pay } : null;
  const result = { month, end, spent, coming, perDay: Math.round(perDay), daysLeft: left, path, expected: last.expected, low: last.low, high: last.high, limit, verdict: null, runsOut: null, lessPerDay: 0 };
  if (!limit) return result;
  result.left = add(limit.amount, -last.expected);
  // "over" only when even the low end passes the limit, or the middle does so clearly.
  result.verdict = spent > limit.amount ? "over" : last.expected > limit.amount ? "short" : last.high > limit.amount ? "close" : "lasts";
  if (result.verdict === "short") {
    result.runsOut = path.find((p) => p.expected > limit.amount)?.date ?? end;
    const less = Math.ceil((last.expected - limit.amount) / Math.max(left, 1));
    result.lessPerDay = less <= perDay ? less : 0; // not possible by spending less each day alone
  }
  return result;
});

const EARLY = 5; // in the first days of a month a guess is too rough for a warning
const CLEAR = 1.05; // and it has to be missed by more than a little
/** A warning before the money runs out: { runsOut, kind, lessPerDay }, or null when there is no reason for one. */
export function shortage({ rows, budget = 0, today }) {
  if (+today.slice(8) < EARLY) return null;
  const f = forecast({ rows, budget, today });
  if (f?.verdict !== "short" || f.expected < f.limit.amount * CLEAR || f.runsOut <= today) return null;
  return { runsOut: f.runsOut, kind: f.limit.kind, lessPerDay: f.lessPerDay };
}

/**
 * Payments that come back every month and are not yet under subscriptions or bills.
 * `rise` is how much more the last one was than the one before.
 */
export function repeats({ expenses, subscriptions = [], bills = [] }, today) {
  const names = [...subscriptions, ...bills].map((x) => plain(x.name)).filter(Boolean);
  const month = monthOf(today);
  return regular(expenses.filter((r) => !r.subscription_id && plain(r.description)), today).map((r) => {
    const [last, before] = [...r.rows].sort((a, b) => (a.date < b.date ? 1 : -1));
    const here = on(month, r.day);
    const next = !r.done && here > today ? here : on(addMonths(month, 1), r.day);
    return { key: plain(r.name), name: r.name, category: r.kind, amount: last.amount, day: r.day, next, rise: last.amount > before.amount * 1.02 ? add(last.amount, -before.amount) : 0 };
  }).filter((x) => !names.some((n) => x.key.includes(n) || n.includes(x.key))).sort((a, b) => b.amount - a.amount);
}

/** Last week from Monday to Sunday against the one before, without payments that come back each month. */
export function lastWeek(expenses, today) {
  const start = addDays(startOfWeek(today), -7);
  const fixed = new Set(regular(expenses, today).flatMap((r) => r.rows));
  const own = expenses.filter((r) => !fixed.has(r));
  const [now, before] = [start, addDays(start, -7)].map((from) => inRange(own, from, addDays(from, 6)));
  if (!now.length || !before.length) return null;
  const spent = total(now);
  return {
    start, end: addDays(start, 6), spent, change: add(spent, -total(before)), top: byCategory(now)[0],
    free: 7 - new Set(now.map((r) => r.date)).size, leftOut: inRange([...fixed], start, addDays(start, 6)).length > 0,
  };
}

/** What usually comes in and goes out in a month: the middle of the last three full months. */
export function usualMonth(rows, today) {
  const list = [-1, -2, -3].map((n) => addMonths(monthOf(today), n)).map((m) => totals(inMonth(rows.income, m), inMonth(rows.expenses, m))).filter((x) => x.earned > 0 && x.spent > 0);
  if (!list.length) return null;
  const [income, spending] = [median(list.map((x) => x.earned)), median(list.map((x) => x.spent))];
  return { income, spending, free: add(income, -spending), months: list.length };
}

const COVER = 3; // months of usual spending that stay untouched when something is paid from savings
/**
 * Whether a price fits: now, from savings, later, or in instalments.
 * It is careful: "now" needs room even when the month ends at the high end of the forecast.
 */
export function afford({ price, rows, budget = 0, today, months = 6, rate = 0 }) {
  if (!(price > 0)) return null;
  const month = forecast({ rows, budget, today });
  const usual = usualMonth(rows, today);
  if (!month?.limit && !usual) return { verdict: "unknown" };
  const balance = totals(rows.income.filter((r) => r.date <= today), rows.expenses.filter((r) => r.date <= today)).left;
  const room = month?.limit ? add(month.limit.amount, -month.expected) : 0;
  const safe = month?.limit ? add(month.limit.amount, -month.high) : 0;
  const rest = month ? month.high - month.spent : 0;
  // The balance is only a check when income is recorded; without it there is nothing to compare.
  const paid = rows.income.length === 0 || balance - rest >= price;
  const result = { price, room, safe, usual, balance, cover: usual ? (balance - price) / usual.spending : null };
  if (paid && price <= safe) result.verdict = "now";
  else if (paid && price <= room) result.verdict = "tight";
  else if (usual && result.cover >= COVER) result.verdict = "savings";
  else if (usual?.free > 0) {
    const missing = price - Math.max(Math.min(safe, balance), 0); // what this month leaves over counts already
    const wait = Math.max(1, Math.ceil(missing / usual.free));
    result.verdict = wait <= 36 ? "later" : "far";
    result.wait = wait;
    result.month = addMonths(monthOf(today), wait);
    result.each = Math.ceil(missing / wait);
  } else result.verdict = usual ? "no" : "over";
  const plan = loan(price, rate, months / 12);
  if (plan && usual) result.emi = { ...plan, fits: plan.emi <= usual.free * 0.5 ? "yes" : plan.emi <= usual.free ? "tight" : "no", part: usual.free > 0 ? (plan.emi / usual.free) * 100 : null };
  return result;
}

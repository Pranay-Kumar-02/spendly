// Milk, the newspaper, a maid: they come on most days and are paid once a month. Only the days that were
// different are written down, and the sum for the month follows from them.
import { addDays, addMonths, daysInMonth, monthOf } from "./dates.js";
import { add, total } from "./money.js";
import { once } from "./once.js";

/** Kind: its picture, the category of the payment, and whether it is paid by the month. */
export const KINDS = {
  Milk: ["🥛", "Groceries"], Water: ["💧", "Groceries"], Newspaper: ["📰", "Other"], Tiffin: ["🍱", "Food"], Ironing: ["👕", "Other"], "Other delivery": ["📦", "Other"],
  Maid: ["🧹", "Other", true], Cook: ["🍳", "Other", true], Driver: ["🚗", "Transport", true], Tuition: ["📚", "Education", true], "Other help": ["🤝", "Other", true],
};
export const pictureOf = (kind) => (KINDS[kind] || KINDS["Other help"])[0];
export const categoryOf = (kind) => (KINDS[kind] || KINDS["Other help"])[1];
const PAY_BY = 5; // the day of the next month until which most people pay
const last = (month) => `${month}-${daysInMonth(month)}`;
const usualOf = (h) => (h.monthly ? 1 : h.usual);

/** What came on a day: a number of pieces or litres, or 1, a half or 0 for a person. */
export const cameOn = (h, day) => h.days?.[day] ?? usualOf(h);
/** The days with one of them changed. A day that is as usual again is not kept. */
export function withDay(h, day, value) {
  const { [day]: _old, ...days } = h.days || {};
  return value === usualOf(h) ? days : { ...days, [day]: value };
}

function cost(h, month, first, until) {
  if (first > until) return { came: 0, off: 0, amount: 0 };
  let hundredths = 0, off = 0, count = 0;
  for (let day = first; day <= until; day = addDays(day, 1)) {
    const value = cameOn(h, day);
    hundredths += Math.round(value * 100);
    off += h.monthly ? 1 - Math.min(value, 1) : value === 0 && usualOf(h) > 0 ? 1 : 0;
    count++;
  }
  const came = hundredths / 100;
  if (!h.monthly) return { came, off, amount: add(came * h.amount) };
  // A day is the pay divided by the days of this month. Days off that were agreed cost nothing.
  const days = Math.max(count - Math.max(off - h.free_days, 0), 0);
  return { came, off, amount: Math.round((h.amount * days) / daysInMonth(month)) };
}

/** One month: until today, and as a whole when the rest goes on as usual. Null before the first day. */
export function sheet(h, month, today) {
  const end = last(month);
  if (h.start_date > end) return null;
  const first = h.start_date > `${month}-01` ? h.start_date : `${month}-01`;
  const paid = h.paid?.[month];
  return { month, first, end, now: cost(h, month, first, today < end ? today : end), full: cost(h, month, first, end), paid: paid === undefined ? null : Number(paid), over: today > end };
}

/** The months that are over and not paid, the oldest first. */
export function unpaid(h, today) {
  const list = [];
  for (let month = addMonths(monthOf(today), -1); month >= monthOf(h.start_date) && list.length < 12; month = addMonths(month, -1)) {
    const x = sheet(h, month, today);
    if (x && x.paid === null && x.full.amount > 0) list.unshift(x);
  }
  return list;
}

/** The same rows, with what is owed for past months among the bills. So the budget, the forecast and the reminders know it. */
export const withHelpers = once((rows, today) => {
  const owed = (rows.helpers || []).flatMap((h) => unpaid(h, today).map((x) => ({
    id: `${h.id}-${x.month}`, name: h.name, amount: x.full.amount, category: categoryOf(h.kind), is_paid: false, to: "/helpers", due_date: `${addMonths(x.month, 1)}-0${PAY_BY}`,
  })));
  return owed.length ? { ...rows, bills: [...rows.bills, ...owed] } : rows;
});

/** All of them together: what this month has cost so far, and what is still owed for the months before. */
export function together(helpers, today) {
  const month = monthOf(today);
  const now = helpers.map((h) => sheet(h, month, today)).filter((x) => x && x.paid === null);
  return { soFar: total(now.map((x) => x.now)), whole: total(now.map((x) => x.full)), owed: total(helpers.flatMap((h) => unpaid(h, today).map((x) => x.full))) };
}

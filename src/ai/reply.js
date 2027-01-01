// Answers a question from the person's own entries. Everything is counted here on the device; when nothing fits,
// the answer says so instead of guessing.
import { add, total } from "../lib/money.js";
import { addDays, addMonths, daysBetween, daysInMonth, monthOf } from "../lib/dates.js";
import { isFree, monthlyCost, summarise } from "../lib/advice.js";
import { overview } from "../lib/accounts.js";
import { afford } from "../lib/forecast.js";
import { withHelpers } from "../lib/helpers.js";
import { standing } from "../lib/shares.js";
import { costs } from "../lib/trips.js";
import { CATEGORIES, byCategory, inRange, totals } from "../lib/summary.js";
import { m } from "../i18n/index.js";
import { alike, ask, settleWords } from "./ask.js";
import { wordsOf } from "./features.js";

const A_TRIP = new Set(wordsOf("the my our trip trips holiday tour journey event visit function party to in of and"));
const SURE = 0.65; // the same bar as for new entries
const newest = (a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0);

/** The entries that carry the words: all of them when such entries exist, else any of them. */
function withWords(rows, text) {
  const words = wordsOf(text);
  const has = (row, w) => row.heard.some((x) => alike(x, w));
  const all = rows.filter((r) => words.every((w) => has(r, w)));
  return all.length ? all : rows.filter((r) => words.some((w) => has(r, w)));
}

/** The time before, as long as the one that is asked about. */
function timeBefore(from, to, today) {
  const month = monthOf(from);
  if (from.endsWith("-01-01") && to.slice(0, 4) === from.slice(0, 4) && (to.endsWith("-12-31") || (to === today && monthOf(to) !== month))) {
    const year = +from.slice(0, 4) - 1;
    const last = to.endsWith("-02-29") ? `${year}-02-28` : `${year}${to.slice(4)}`;
    return [`${year}-01-01`, last];
  }
  if (from === `${month}-01` && monthOf(to) === month) {
    const before = addMonths(month, -1);
    const full = to === `${month}-${daysInMonth(month)}`;
    return [`${before}-01`, `${before}-${String(full ? daysInMonth(before) : Math.min(+to.slice(8), daysInMonth(before))).padStart(2, "0")}`];
  }
  const days = daysBetween(from, to) + 1;
  return [addDays(from, -days), addDays(to, -days)];
}

const UNIT = { day: 1, week: 7, month: 365.25 / 12 };
const EACH = { day: m("On average {amount} a day."), week: m("On average {amount} a week."), month: m("On average {amount} a month.") };
export const UNCLEAR = m("That question wasn't understood. Try one like “How much did I spend on food last month?”");

/**
 * Gives { text, values, name, days, rows, sums, to }: a text with gaps, the days it covers, the entries or sums
 * behind it, and where to go on. `own` is a word of the app that has to be translated. Null when it is no question.
 */
export function reply(question, { rows, budget, today, sort }) {
  const all = { expenses: rows.expenses.map((r) => ({ ...r, heard: wordsOf(CATEGORIES.includes(r.category) ? r.description || "" : `${r.description || ""} ${r.category || ""}`) })), income: rows.income.map((r) => ({ ...r, heard: wordsOf(r.description || "") })) };
  let q = ask(question, today);
  if (!q) return { text: UNCLEAR, unclear: true };
  const incoming = Boolean(q.about?.income);
  const side = incoming ? all.income : all.expenses;
  const known = (word) => side.some((r) => r.heard.some((x) => alike(x, word)));
  const words = q.about?.words && wordsOf(q.about.words);
  const trip = words && ["sum", "top", "count"].includes(q.what) && (rows.trips || []).filter((x) => { const name = wordsOf(x.name).filter((w) => !A_TRIP.has(w)); return name.length > 0 && name.every((w) => words.some((y) => alike(w, y))); }).sort((a, b) => (a.start_date < b.start_date ? 1 : -1))[0];
  if (trip) {
    const c = costs(trip, rows.expenses, today);
    if (!c.rows.length) return { text: m("Nothing is recorded for {name} yet."), values: { name: trip.name }, to: "/trips" };
    const more = { sums: c.categories.slice(0, 5).map((g) => ({ own: g.name, amount: g.amount })), to: "/trips" };
    if (c.left === null) return { text: m("{name} cost {amount} so far."), values: { name: trip.name, amount: c.spent }, ...more };
    return { text: c.left < 0 ? m("{name} cost {amount} so far, {left} over its budget.") : m("{name} cost {amount} so far. {left} of its budget is left."), values: { name: trip.name, amount: c.spent, left: Math.abs(c.left) }, ...more };
  }
  q = settleWords(q, known, today);
  const { what, from, to, about } = q;
  const data = { rows, budget, today };
  const s = summarise(data);

  if (what === "safe") return s.safeToday === null ? { text: m("Set a monthly budget to see how much is safe to spend each day."), to: "/budget" } : { text: m("{amount} is safe to spend today. {days} days are left this month."), values: { amount: s.safeToday, days: s.daysLeft } };
  if (what === "budget") {
    if (!s.budget) return { text: m("Set a monthly budget to see how much is safe to spend each day."), to: "/budget" };
    const left = add(s.budget, -s.spending);
    return left >= 0 ? { text: m("{left} of your {budget} budget is left this month."), values: { left, budget: s.budget }, to: "/budget" } : { text: m("You are {amount} over this month's budget. Pause what can wait until next month."), values: { amount: -left }, to: "/budget" };
  }
  if (what === "subscriptions") {
    const list = rows.subscriptions.filter((x) => !isFree(x, today)).sort((a, b) => monthlyCost([b]) - monthlyCost([a]));
    const trials = rows.subscriptions.filter((x) => isFree(x, today));
    if (!list.length && trials.length) return { text: m("Free trials that are running: {count}."), values: { count: trials.length }, sums: trials.slice(0, 5).map((x) => ({ name: x.name, day: x.trial_ends, amount: x.amount })), to: "/subscriptions" };
    return list.length ? { text: m("Your {count} subscriptions cost about {amount} a month."), values: { count: list.length, amount: monthlyCost(list) }, sums: list.slice(0, 5).map((x) => ({ name: x.name, amount: monthlyCost([x]) })), to: "/subscriptions" } : { text: m("No subscription is recorded."), to: "/subscriptions" };
  }
  if (what === "bills") {
    const list = withHelpers(rows, today).bills.filter((b) => !b.is_paid).sort((a, b) => ((a.due_date || "9") < (b.due_date || "9") ? -1 : 1));
    return list.length ? { text: m("Bills to pay: {count}, {amount} in total."), values: { count: list.length, amount: total(list) }, sums: list.slice(0, 5).map((x) => ({ name: x.name, day: x.due_date, amount: x.amount })), to: "/bills" } : { text: m("No bill is waiting."), to: "/bills" };
  }
  if (what === "balance") {
    const { list, sum } = overview(rows, today);
    return list.length ? { text: m("You have {amount} in your accounts."), values: { amount: sum }, sums: list.slice(0, 5).map((a) => ({ name: a.name, amount: a.now })), to: "/accounts" } : { text: m("Add your accounts to see how much money you have."), to: "/accounts" };
  }
  if (what === "owed") {
    const { list, owed, owe } = standing(rows.shares || []);
    if (!about) return list.length ? { text: m("Others owe you {owed}. You owe {owe}."), values: { owed, owe }, sums: list.slice(0, 5).map((x) => ({ name: x.person, amount: x.net })), to: "/split" } : { text: m("Nobody owes anything."), to: "/split" };
    const words = wordsOf(about.person);
    const one = list.find((x) => wordsOf(x.person).some((w) => words.some((y) => alike(w, y))));
    if (!one || one.net === 0) return { text: m("Nothing is open with {name}."), values: { name: one?.person ?? about.person }, to: "/split" };
    return { text: one.net > 0 ? m("{name} owes you {amount}.") : m("You owe {name} {amount}."), values: { name: one.person, amount: Math.abs(one.net) }, to: "/split" };
  }
  if (what === "afford") {
    if (!q.amount) return { text: m("Say the price too, like “Can I afford a phone for 20000?”") };
    return { afford: afford({ price: q.amount, rows: withHelpers(rows, today), budget: budget.total, today }), values: { amount: q.amount }, to: "/advisor" };
  }

  const inside = (list) => inRange(list, from, to);
  const days = { from, to };
  if (what === "saving") {
    const { earned, spent, left } = totals(inside(all.income), inside(all.expenses));
    if (!earned && !spent) return { text: m("Nothing is recorded for this time."), days };
    if (!earned) return { text: m("{spent} went out. Add your income to see how much you save."), values: { spent }, days };
    return { text: left >= 0 ? m("{income} came in and {spent} went out, so {left} is left.") : m("{income} came in and {spent} went out, {left} more than came in."), values: { income: earned, spent, left: Math.abs(left) }, days };
  }
  if (what === "top") {
    const groups = byCategory(inside(all.expenses));
    if (!groups.length) return { text: m("Nothing is recorded for this time."), days };
    return { text: m("Most went to {name}: {amount}, {percent}% of the spending."), own: groups[0].name, values: { amount: groups[0].amount, percent: Math.round(groups[0].share) }, sums: groups.slice(0, 5).map((g) => ({ own: g.name, amount: g.amount })), days };
  }

  // What is left asks about entries: which ones, and what they are called in the answer.
  let list = side;
  let own = about?.category ?? (typeof about?.income === "string" ? about.income : null);
  let name = null;
  let instead = false;
  if (about?.category) list = side.filter((r) => (r.category || "Other") === about.category);
  else if (typeof about?.income === "string") list = side.filter((r) => (r.type || "Other") === about.income);
  if (about?.words) {
    name = about.words;
    if (about.words.split(" ").some((w) => wordsOf(w).some(known))) list = withWords(side, about.words);
    else if (q.loose) return { text: UNCLEAR, unclear: true };
    else {
      // "fuel" when the entries say "petrol": the category helps, and the answer says that it is one.
      const best = sort?.(about.words)[0];
      const label = best?.chance >= SURE && best.label.startsWith("+") === incoming ? best.label.replace("+", "") : null;
      if (!label || what === "last") return { text: m("No entry is called “{name}”."), values: { name } };
      [own, instead] = [label, true];
      list = side.filter((r) => (incoming ? r.type : r.category) === label);
    }
  } else if (q.loose && !own && !q.asked) return { text: UNCLEAR, unclear: true };
  const called = instead ? { own, values: { word: name } } : own ? { own, values: {} } : { values: name ? { name } : {} };
  const put = (text, values, more) => ({ text, ...called, values: { ...called.values, ...values }, ...more });
  const named = Boolean(own || name);

  if (what === "compare") {
    // "less than in October" compares this month with October; everything else with the time before it.
    const now = to < today ? [`${monthOf(today)}-01`, today] : [from ?? `${monthOf(today)}-01`, to];
    const before = to < today ? [from, to] : timeBefore(...now, today);
    const [a, b] = [now, before].map(([x, y]) => total(inRange(list, x, y)));
    const more = add(a, -b);
    const sums = [[now, a], [before, b]].map(([[x, y], amount]) => ({ days: { from: x, to: y }, amount }));
    return put(named ? (more > 0 ? m("{name}: {amount} more than before.") : more < 0 ? m("{name}: {amount} less than before.") : m("{name}: the same as before.")) : more > 0 ? m("{amount} more than before.") : more < 0 ? m("{amount} less than before.") : m("The same as before."), { amount: Math.abs(more) }, { sums });
  }

  const found = inside(list);
  const sum = total(found);
  const shown = [...found].sort(newest).slice(0, 5).map(({ heard: _, ...r }) => r);
  if (!found.length) return put(instead ? m("No entry is called “{word}”.") : named ? m("Nothing is recorded for {name} in this time.") : m("Nothing is recorded for this time."), {}, { days });
  if (what === "last") return { text: m("The last time was on {day}: {amount}."), values: { day: shown[0].date, amount: shown[0].amount }, rows: shown.slice(0, 3) };
  if (what === "biggest") {
    const big = [...found].sort((a, b) => b.amount - a.amount).slice(0, 3).map(({ heard: _, ...r }) => r);
    return { text: m("The biggest was {name}: {amount}."), ...(big[0].description ? { values: { name: big[0].description, amount: big[0].amount } } : { own: big[0].category || big[0].type || "Other", values: { amount: big[0].amount } }), days, rows: big };
  }
  if (what === "average") {
    // Days before the first entry are not counted, or the average would look too small.
    const first = side.reduce((min, r) => (r.date && r.date < min ? r.date : min), to);
    const start = from && from > first ? from : first;
    const count = daysBetween(start, to) + 1;
    const per = count >= UNIT[q.per] ? q.per : "day";
    return put(EACH[per], { amount: Math.round((sum / count) * UNIT[per]) }, { days: { from: start, to }, sums: named ? [{ ...(own ? { own } : { name }), amount: sum }] : undefined });
  }
  const more = { days, rows: shown, count: found.length };
  if (what === "count") return put(named ? m("{name}: {count} entries, {amount} in total.") : m("{count} entries, {amount} in total."), { count: found.length, amount: sum }, more);
  if (instead) return put(m("No entry is called “{word}”. For {name} it was {amount}."), { amount: sum }, more);
  if (incoming) return put(named ? m("You received {amount} from {name}.") : m("You received {amount}."), { amount: sum }, more);
  return put(named ? m("You spent {amount} on {name}.") : m("You spent {amount}."), { amount: sum }, more);
}

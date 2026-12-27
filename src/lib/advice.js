// Tips and answers worked out on the device from the person's own figures. No AI and no network.
import { add, percent, rupees, total } from "./money.js";
import { addMonths, monthOf } from "./dates.js";
import { shortage } from "./forecast.js";
import { byCategory, inMonth, safeToSpend, totals } from "./summary.js";

const PER_MONTH = { Weekly: 52 / 12, Monthly: 1, Quarterly: 1 / 3, Yearly: 1 / 12 };
export const monthlyCost = (subs) => Math.round(subs.reduce((s, x) => s + x.amount * (PER_MONTH[x.cycle] || 1), 0) * 100) / 100;

/** This month's figures, used by the tips and the answers. */
export function summarise({ rows, budget, today }) {
  const month = monthOf(today);
  const { earned, spent, savingsRate } = totals(inMonth(rows.income, month), inMonth(rows.expenses, month));
  const safe = safeToSpend({ budget: budget.total, expenses: rows.expenses, bills: rows.bills, subscriptions: rows.subscriptions, today });
  const fund = rows.emergency[0];
  return {
    month, income: earned, spending: spent, savingsRate, budget: budget.total || null,
    safeToday: safe && Math.max(safe.today, 0), daysLeft: safe?.daysLeft,
    categories: byCategory(inMonth(rows.expenses, month)).slice(0, 10).map(({ name, amount }) => ({ name, amount })),
    goals: rows.goals.slice(0, 5).map(({ name, target, saved }) => ({ name, target, saved })),
    emergencySaved: fund?.saved ?? null, emergencyMonths: fund?.monthly_expense > 0 ? fund.saved / fund.monthly_expense : null,
    cardsUsed: total(rows.creditcards, "used"), cardsLimit: total(rows.creditcards, "limit"),
    billsDue: total(rows.bills.filter((b) => !b.is_paid)), subscriptionsMonthly: monthlyCost(rows.subscriptions),
  };
}

export const RUNS_OUT = { budget: "The budget runs out around {day}.", income: "This month's income runs out around {day}." };
/** Each tip is a text with gaps, so it can be translated, and the values for the gaps. */
export function tips({ rows, budget, today }) {
  const list = [];
  const s = summarise({ rows, budget, today });
  const put = (id, text, values, to) => list.push({ id, text, values, to });
  if (s.budget && s.spending > s.budget) put("over", "You are {amount} over this month's budget. Pause what can wait until next month.", { amount: rupees(add(s.spending, -s.budget)) }, "/budget");
  if (s.income > 0 && s.spending > s.income) put("more", "This month {amount} more went out than came in.", { amount: rupees(add(s.spending, -s.income)) }, "/reports");
  const ahead = shortage({ rows, budget: s.budget || 0, today });
  if (ahead) put("ahead", RUNS_OUT[ahead.kind], { day: ahead.runsOut }, "/advisor");
  const before = byCategory(inMonth(rows.expenses, addMonths(s.month, -1)));
  const jump = s.categories.map((c) => ({ ...c, was: before.find((b) => b.name === c.name)?.amount || 0 })).filter((c) => c.was > 0 && c.amount > c.was * 1.25).sort((a, b) => b.amount - b.was - (a.amount - a.was))[0];
  if (jump) put("jump", "{category} is {amount} higher than in all of last month.", { category: jump.name, amount: rupees(add(jump.amount, -jump.was)) }, "/reports");
  if (s.cardsLimit > 0 && percent(s.cardsUsed, s.cardsLimit) > 30) put("card", "Your cards are {percent}% used. Staying under 30% helps your credit score.", { percent: Math.round(percent(s.cardsUsed, s.cardsLimit)) }, "/creditcard");
  if (s.emergencyMonths !== null && s.emergencyMonths < 3) put("fund", "Your emergency fund covers {months} months. Three to six is a common goal.", { months: s.emergencyMonths.toFixed(1) }, "/emergency");
  if (s.subscriptionsMonthly > 0 && s.income > 0 && percent(s.subscriptionsMonthly, s.income) > 5) put("subs", "Subscriptions cost {amount} a month. Check for one you no longer use.", { amount: rupees(s.subscriptionsMonthly) }, "/subscriptions");
  if (!s.budget && rows.expenses.length) put("budget", "Set a monthly budget to see how much is safe to spend each day.", {}, "/budget");
  if (s.savingsRate >= 20) put("good", "You kept {percent}% of this month's income so far.", { percent: Math.round(s.savingsRate) }, "/reports");
  return list;
}

/** Answers the questions the app itself offers. Null for any other question. */
export function answer(question, data) {
  const q = question.toLowerCase();
  const s = summarise(data);
  const line = (text, values = {}) => ({ text, values });
  if (/safe|today|left to spend/.test(q)) return s.safeToday === null ? line("Set a monthly budget to see how much is safe to spend each day.") : line("{amount} is safe to spend today. {days} days are left this month.", { amount: rupees(s.safeToday), days: s.daysLeft });
  if (/most|top|where|categor/.test(q)) {
    const top = s.categories[0];
    return top ? line("Most went to {category}: {amount}, {percent}% of this month's spending.", { category: top.name, amount: rupees(top.amount), percent: Math.round(percent(top.amount, s.spending)) }) : line("Nothing is recorded as spent this month.");
  }
  if (/subscription/.test(q)) return line("Your {count} subscriptions cost about {amount} a month.", { count: data.rows.subscriptions.length, amount: rupees(s.subscriptionsMonthly) });
  if (/sav/.test(q)) return s.income > 0 ? line("This month {income} came in and {spent} went out, so {left} is left.", { income: rupees(s.income), spent: rupees(s.spending), left: rupees(add(s.income, -s.spending)) }) : line("Add this month's income to see how much you save.");
  return null;
}

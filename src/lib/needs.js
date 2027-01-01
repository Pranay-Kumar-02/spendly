// Where the income of a month goes: needs, wants, and what is kept. A plan is a rule of thumb, not advice.
import { add, percent } from "./money.js";
import { byCategory, inMonth, totals } from "./summary.js";

/** Needs, wants and savings in percent of the income. */
export const PLANS = [[50, 30, 20], [60, 30, 10], [70, 20, 10]];
const NEEDS = ["Groceries", "Rent", "Transport", "Health", "Education", "Utilities", "Kids", "Parents", "Pets"];
/** `own` holds what the person decided differently: { Food: "need" }. */
export const kindOf = (category, own = {}) => own[category] || (NEEDS.includes(category) ? "need" : "want");

/**
 * One month: { income, parts: { need, want, save }, categories }. Each part has { amount, share, plan, over }, where
 * `share` is a percentage of the income and `over` how much it is past the plan; for savings, how much is missing.
 * Without income there is nothing to compare with, so share, plan and over are null.
 */
export function needsOf({ income, expenses }, month, own = {}, plan = PLANS[0]) {
  const { earned, spent, left } = totals(inMonth(income, month), inMonth(expenses, month));
  const categories = byCategory(inMonth(expenses, month)).map(({ name, amount }) => ({ name, amount, kind: kindOf(name, own) }));
  const sum = (kind) => add(...categories.filter((c) => c.kind === kind).map((c) => c.amount));
  const part = (amount, share, less) => {
    if (!(earned > 0)) return { amount, share: null, plan: null, over: null };
    const planned = Math.round(earned * share) / 100;
    return { amount, share: percent(amount, earned), plan: planned, over: less ? add(planned, -amount) : add(amount, -planned) };
  };
  return { income: earned, spent, categories, parts: { need: part(sum("need"), plan[0]), want: part(sum("want"), plan[1]), save: part(left, plan[2], true) } };
}

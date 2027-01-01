// What the widget on the home screen of an Android phone shows. The widget cannot do sums while the app is closed, so
// the app works out every day ahead: with no more spending, each day's share grows.
import { CATEGORIES, inMonth, safeToSpend } from "./summary.js";
import { addDays, monthOf, showMonth } from "./dates.js";
import { withHelpers } from "./helpers.js";
import { total } from "./money.js";

export const DAYS = 40;
const KINDS = 9;
const LATELY = 90;

/** The categories that are used most come first, the others fill up. */
export function firstCategories(expenses, today, most = KINDS) {
  const from = addDays(today, -LATELY);
  const used = new Map();
  for (const { category, date } of expenses) if (category && date >= from && date <= today) used.set(category, (used.get(category) || 0) + 1);
  return [...new Set([...[...used.keys()].sort((a, b) => used.get(b) - used.get(a)), ...CATEGORIES])].slice(0, most);
}

/** `t` translates, `pictureOf` gives a category its picture. The amounts stay numbers, because the widget takes off what is typed there. */
export function widgetData({ user, rows, budget, today, t, pictureOf, hidden = false }) {
  const days = Array.from({ length: DAYS }, (_, i) => {
    const day = addDays(today, i);
    const all = withHelpers(rows, day);
    const safe = safeToSpend({ budget, expenses: all.expenses, bills: all.bills, subscriptions: all.subscriptions, today: day });
    if (!safe) return { day, budget: false, label: t("Spent today"), value: total(inMonth(all.expenses, monthOf(day)).filter((x) => x.date === day)) };
    return {
      day, budget: true, label: t("Safe to spend today"), over: t("Over today's share by"), value: safe.today, left: safe.left, daysLeft: safe.daysLeft,
      note: t("{left} left in {month}", { month: showMonth(safe.month, t.locale, { month: "long" }) }), // the widget fills in {left}
    };
  });
  return {
    user: user.id, hidden, rtl: t.code === "ar", days,
    kinds: firstCategories(rows.expenses, today).map((name) => ({ name, label: t(name), icon: pictureOf(name) })),
    texts: {
      add: t("Add expense"), amount: t("Amount"), note: t("Note"), save: t("Save"), cancel: t("Cancel"), wrong: t("Enter an amount, like 250 or 1,250.50"),
      saved: t("Saved. It joins your entries when Spendly opens."), full: t("Too many expenses are waiting. Open Spendly once, then try again."),
    },
  };
}

/** An expense that was typed on the widget, as the store takes it. */
export const typedRow = ({ id, amount, category, description, date, at }, { account_id, trip_id } = {}) => ({
  id, table: "expenses",
  values: { amount: Number(amount), category, description: description || "", date, created_at: new Date(at).toISOString(), ...(account_id && { account_id }), ...(trip_id && { trip_id }) },
});

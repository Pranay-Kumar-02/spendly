import { useData, useRows } from "../data/index.js";
import { allCategories } from "../lib/categories.js";
import { m } from "../i18n/index.js";

/** The ten categories and the person's own ones. */
export function useCategories() {
  const expenses = useRows("expenses");
  const limits = useData((s) => s.budget.limits);
  return allCategories(expenses, limits);
}
/** The field that asks for a category and lets the person add one. */
export const categoryField = (options, more) => ({ name: "category", label: m("Category"), type: "category", required: true, options, start: "Food", ...more });

// The ten categories that everybody has, and those a person adds. An own category is kept nowhere else: it is there
// as long as an expense or a limit uses it. So every device knows it, and one that nobody uses disappears.
import { CATEGORIES } from "./summary.js";
import { m } from "../i18n/index.js";

/** Names that are offered for a new category. They are translated, so they follow the language of the app. */
export const IDEAS = [m("Pets"), m("Kids"), m("Parents"), m("Gifts"), m("Donations"), m("Travel"), m("Beauty"), m("Fitness")];
export const LONGEST = 30;
/** Names that the app knows in every language. */
export const isOurs = (name) => CATEGORIES.includes(name) || IDEAS.includes(name);

const counted = new WeakMap(); // the entries are a new list after each change, so an old answer is never used
const inUse = (expenses) => {
  if (!counted.has(expenses)) {
    const names = new Map();
    for (const { category } of expenses) if (category && !CATEGORIES.includes(category)) names.set(category, (names.get(category) || 0) + 1);
    counted.set(expenses, names);
  }
  return counted.get(expenses);
};
/** The own ones, the most used first. */
export function ownCategories(expenses, limits = {}) {
  const used = inUse(expenses);
  const names = new Set([...used.keys(), ...Object.keys(limits).filter((x) => !CATEGORIES.includes(x))]);
  return [...names].sort((a, b) => (used.get(b) || 0) - (used.get(a) || 0) || a.localeCompare(b));
}
export const allCategories = (expenses, limits) => [...CATEGORIES, ...ownCategories(expenses, limits)];

/** What was typed, or the category that is there already under this name, also in the language of the app. */
export function tidyName(typed, known, t = (x) => x) {
  // A plus sign in front marks income elsewhere.
  const name = String(typed || "").replace(/\s+/g, " ").trim().replace(/^[+\s]+/, "").slice(0, LONGEST).trim();
  const small = name.toLowerCase();
  return [...known, ...CATEGORIES, ...IDEAS].find((x) => x.toLowerCase() === small || t(x).toLowerCase() === small) ?? name.charAt(0).toUpperCase() + name.slice(1);
}

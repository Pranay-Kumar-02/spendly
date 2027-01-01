// What a new person is asked first, and what Home shows because of the answers. All of it can be changed later.
import { m } from "../i18n/index.js";

/** id, picture, name, the parts of Home that belong to it, and its pages. */
export const USES = [
  ["bills", "📅", m("Bills and subscriptions"), ["upcoming", "forecast"], ["/bills", "/subscriptions"]],
  ["accounts", "🏦", m("Money in the bank and in cash"), ["accounts"], ["/accounts"]],
  ["helpers", "🥛", m("Milk, maid and more"), ["helpers"], ["/helpers"]],
  ["shopping", "🛒", m("Shopping list"), ["shopping"], ["/shopping"]],
  ["family", "🏡", m("One budget for the family"), [], ["/family"]],
  ["friends", "👥", m("Sharing bills with friends"), [], ["/split"]],
  ["goals", "🎯", m("Saving for something"), [], ["/goals"]],
  ["trips", "🧳", m("Trips and events"), ["trip"], ["/trips"]],
  ["cards", "💳", m("Credit cards and loans"), ["upcoming"], ["/creditcard", "/loans"]],
  ["vehicles", "🛵", m("Vehicles and fuel"), [], ["/vehicles"]],
];
export const MOST_PAGES = 8;

/** The uses that were chosen before, seen by their pages among the favourites. */
export const usesOf = (favourites) => USES.filter(([, , , , pages]) => pages.every((p) => favourites.includes(p))).map(([id]) => id);

/** The hidden parts of Home and the favourite pages that fit the chosen uses. Other own choices stay. */
export function homeFor(uses, { hidden = [], favourites = [] } = {}) {
  if (!uses.length) return { hidden, favourites };
  const chosen = USES.filter(([id]) => uses.includes(id));
  const tied = new Set(USES.flatMap(([, , , parts]) => parts));
  const shown = new Set(chosen.flatMap(([, , , parts]) => parts));
  const pages = new Set(USES.flatMap(([, , , , list]) => list));
  const wanted = chosen.flatMap(([, , , , list]) => list);
  const own = favourites.filter((p) => !pages.has(p));
  return {
    hidden: [...hidden.filter((id) => !tied.has(id)), ...[...tied].filter((id) => !shown.has(id))],
    favourites: [...own, ...wanted].slice(0, MOST_PAGES),
  };
}

/** A first budget that keeps a fifth of the income, rounded down to an even amount. Only a beginning to change. */
export function firstBudget(income) {
  if (!(income > 0)) return 0;
  const step = income >= 10000 ? 500 : income >= 1000 ? 100 : 1;
  return Math.floor((income * 0.8) / step) * step;
}

/** True for an account in which nothing was entered yet. */
export const isEmpty = ({ rows, budget }) => !budget.total && !Object.keys(budget.limits).length && Object.values(rows).every((list) => !list.length);

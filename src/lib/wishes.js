// Things a person would like to buy. They wait some days first, because many wishes pass by themselves.
import { total } from "./money.js";

/** How long to wait: the more it costs, the longer. */
export const waitFor = (price) => (price >= 10000 ? 30 : price >= 2000 ? 14 : 7);
export const WAITS = [3, 7, 14, 30, 60];

export function sortWishes(wishes = [], today) {
  const waiting = wishes.filter((w) => w.state === "waiting").sort((a, b) => (a.wait_until < b.wait_until ? -1 : 1));
  const past = wishes.filter((w) => w.state !== "waiting").sort((a, b) => ((a.done_on || "") < (b.done_on || "") ? 1 : -1));
  return { waiting, over: waiting.filter((w) => w.wait_until <= today), past, kept: total(wishes.filter((w) => w.state === "dropped"), "price") };
}

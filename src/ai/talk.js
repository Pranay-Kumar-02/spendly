// "chai 20, auto 150, kal Swiggy 340" becomes entries to check: rules read the amount and the day, the
// model picks the category, and what the person saved before comes first.
import { read } from "./read.js";
import { withLesson } from "./learn.js";

export { learn } from "./learn.js";
export { makeSorter } from "./sort.js";

/** Below this the app asks. Measured on phrases the model had never seen: above it, about 9 in 10 are right. */
export const SURE = 0.65;

export function understand(text, { today, sort, lesson }) {
  // `ideas` are the next best guesses, for one tap.
  return read(text, today).map(({ words, ...entry }) => {
    const first = words.trim() ? sort(words) : [];
    const chances = first.length && lesson ? withLesson(first, words, lesson, sort) : first;
    const best = chances[0] ?? { label: "Other", chance: 0 };
    const sure = best.chance >= SURE;
    return { ...entry, label: best.label, sure, learned: Boolean(best.learned), ideas: sure ? [] : chances.slice(1).filter((c) => c.chance >= 0.12 && c.label.startsWith("+") === best.label.startsWith("+")).slice(0, 3).map((c) => c.label) };
  });
}

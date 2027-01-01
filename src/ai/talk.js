// "chai 20, auto 150, kal Swiggy 340" becomes entries to check: rules read the amount and the day, the
// model picks the category, and what the person saved before comes first.
import { readMessage, readMessages } from "./message.js";
import { read } from "./read.js";
import { withLesson } from "./learn.js";

export { learn } from "./learn.js";
export { makeSorter } from "./sort.js";

/** Below this the app asks. Measured on phrases the model had never seen: above it, about 9 in 10 are right. */
export const SURE = 0.65;

function category(words, { sort, lesson }, income) {
  let first = words.trim() ? sort(words) : [];
  if (income !== undefined) {
    // A bank message says itself whether money came in or went out, so only that side counts. When the
    // words fit the other side better, as a person's name does, the category is not known.
    const side = first.filter((c) => c.label.startsWith("+") === income);
    const all = side.reduce((sum, c) => sum + c.chance, 0);
    const other = income ? "+Other" : "Other";
    first = all >= 0.3 ? side.map((c) => ({ ...c, chance: c.chance / all })) : [{ label: other, chance: 0.3 }, ...side.filter((c) => c.label !== other)];
  }
  const chances = first.length && lesson ? withLesson(first, words, lesson, sort, income) : first;
  const best = chances[0] ?? { label: income ? "+Other" : "Other", chance: 0 };
  const sure = best.chance >= SURE;
  // `ideas` are the next best guesses, for one tap.
  return { label: best.label, sure, learned: Boolean(best.learned), ...(best.partly && { partly: true }), ideas: sure ? [] : chances.slice(1).filter((c) => c.chance >= 0.12 && c.label.startsWith("+") === best.label.startsWith("+")).slice(0, 3).map((c) => c.label) };
}

export const understand = (text, { today, ...ai }) => read(text, today).map(({ words, ...entry }) => ({ ...entry, ...category(words, ai) }));

const filed = ({ income, refund, ...entry }, ai) => ({ ...entry, ...(refund ? { label: "+Other", sure: true, learned: false, ideas: [] } : category(entry.description, ai, income)) });
/** A shared or pasted bank message. Null when the text is something else. */
export function understandMessages(text, { today, ...ai }) {
  const found = readMessages(text, today);
  return found && { skipped: found.skipped, entries: found.entries.map((entry) => filed(entry, ai)) };
}
/** One notification of a bank, a payment app or an SMS. Null when it is no finished payment. */
export function understandNotice(text, { today, payment, ...ai }) {
  const entry = readMessage(text, today, payment)?.entry;
  return entry ? filed(entry, ai) : null;
}

// Learns from what the person has saved. There is no separate memory: the entries themselves are the
// lesson, so a correction counts at once, also on another phone, and disappears with the entry.
import { sound, wordsOf } from "./features.js";
import { EMPTY, UNITS } from "./words.js";
import { ownCategories } from "../lib/categories.js";

const DULL = new Set([...EMPTY, ...UNITS].map(sound));
DULL.delete(sound("tea")); // sounds like "thi", which means "was"
/** The words that carry meaning: "Ramesh ko diya" and "to ramesh" are both "ramesh". */
export const keyWords = (text) => wordsOf(text).filter((w) => !DULL.has(w) && !/^\d+$/.test(w));

const LATEST = 3000; // more would only slow it down

/** Expenses and income as stored, newest first, and the limits of the budget, because an own category may only be there. */
export function learn({ expenses = [], income = [], limits }) {
  const whole = new Map();
  const single = new Map();
  for (const [rows, field, sign] of [[expenses, "category", ""], [income, "type", "+"]]) {
    for (const row of rows.slice(0, LATEST)) {
      if (!row.description || !row[field]) continue;
      const words = keyWords(row.description);
      if (!words.length) continue;
      const label = sign + row[field];
      const key = `${sign}${words.join(" ")}`;
      const known = whole.get(key);
      // The entry written last decides, so one correction is enough.
      if (!known || (row.created_at || "") > known.at) whole.set(key, { label, at: row.created_at || "" });
      for (const word of new Set(words)) {
        const id = sign + word;
        const seen = single.get(id) || single.set(id, new Map()).get(id);
        seen.set(label, (seen.get(label) || 0) + 1);
      }
    }
  }
  // The name of an own category says where it belongs, also when it was never written as a note.
  for (const name of ownCategories(expenses, limits)) {
    const key = keyWords(name).join(" ");
    if (key && !whole.has(key)) whole.set(key, { label: name, at: "" });
  }
  return { whole, single };
}

/** Puts what was learned in front of what the model thinks. Same shape as the model's answer. A bank message knows whether it is `income`. */
export function withLesson(chances, words, { whole, single }, sort, income = chances.reduce((sum, c) => sum + (c.label.startsWith("+") ? c.chance : 0), 0) > 0.5) {
  const sign = income ? "+" : "";
  const keys = keyWords(words);
  const put = (label, chance, partly = false) => [{ label, chance, learned: true, partly }, ...chances.filter((c) => c.label !== label).map((c) => ({ ...c, chance: c.chance * (1 - chance) }))];
  const same = whole.get(sign + keys.join(" "));
  if (keys.length && same) return put(same.label, 0.99);
  if (chances[0].chance >= 0.8 && !/Other$/.test(chances[0].label)) return chances;
  // A word the model knows, such as "petrol", says more than a name next to it.
  const strange = keys.filter((word) => { const [own] = sort(word); return own.chance < 0.6 || /Other$/.test(own.label); });
  if (strange.length < keys.length) return chances;
  for (const word of strange) {
    const seen = single.get(sign + word);
    if (!seen) continue;
    const all = [...seen.values()].reduce((x, y) => x + y, 0);
    const [label, times] = [...seen].sort((x, y) => y[1] - x[1])[0];
    if (times / all >= 0.75) return put(label, 0.85, true); // only one word is the same
  }
  return chances;
}

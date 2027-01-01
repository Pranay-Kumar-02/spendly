// The shopping list: reading what was typed, the last price of each thing, and how long it usually lasts.
import { addDays, daysBetween } from "./dates.js";
import { median, plain } from "./forecast.js";
import { add } from "./money.js";

const UNIT = "(?:kgs?|kilos?|grams?|gms?|g|lit(?:re|er)s?|ltrs?|l|ml|dozens?|packets?|packs?|pcs|pieces?|bottles?|boxes|box|bags?|bunch(?:es)?|किलो|ग्राम|लीटर|पैकेट|दर्जन|కిలోలు|కిలో|గ్రాములు|లీటర్లు|లీటర్|ప్యాకెట్లు|ప్యాకెట్|డజను|கிலோ|லிட்டர்|ಕಿಲೋ|ಕೆಜಿ|ಲೀಟರ್|കിലോ|ലിറ്റർ|लिटर|কেজি|কিলো|লিটার|કિલો|લિટર|ਕਿਲੋ|ਲੀਟਰ|كغ|كجم|كيلو|لتر)";
const SIZE = `\\d+(?:[.,/]\\d+)?\\s*(?:${UNIT}(?![\\p{L}\\p{M}]))?`;
const FIRST = new RegExp(`^(${SIZE})\\s+(?=\\p{L})(.+)$`, "iu");
const AFTER = new RegExp(`^(.*?[\\p{L}\\p{M})])(?:\\s*[:×–-]\\s*|\\s+x\\s*|\\s+)(${SIZE})$`, "iu");
export const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Reads "milk 2, atta 5 kg, 10 eggs", or a list with one thing on each line. */
export function readList(text) {
  const found = [];
  for (const part of String(text || "").split(/[,،;](?!\d)|\n/)) {
    const line = part.replace(/^\s*(?:[-•*☐☑✓✔]|\d+[.)](?!\d))\s*/u, "").replace(/\s+/g, " ").trim();
    if (!/\p{L}/u.test(line)) continue;
    const [first, after] = [FIRST.exec(line), AFTER.exec(line)];
    const [name, quantity] = first ? [first[2], first[1]] : after ? [after[1], after[2]] : [line, ""];
    const one = { name: name.trim().slice(0, 80), quantity: quantity.trim().slice(0, 40) };
    if (!found.some((x) => same(x.name, one.name))) found.push(one);
  }
  return found;
}

/** The days it was bought, the oldest first. An expense with the same name counts too, so the past helps from the start. */
export function daysBought(item, expenses = []) {
  const name = plain(item.name);
  return [...new Set([...Object.keys(item.bought || {}), ...(name ? expenses.filter((r) => r.date && plain(r.description) === name).map((r) => r.date) : [])])].sort();
}

/** How many days it usually lasts, when it is probably used up, and how many days are left. Null until it was bought three times. */
export function lasting(item, expenses, today) {
  const days = daysBought(item, expenses).filter((day) => day <= today).slice(-7);
  if (days.length < 3) return null;
  const every = Math.round(median(days.slice(1).map((day, i) => daysBetween(days[i], day))));
  const until = addDays(days.at(-1), every);
  return { every, until, left: daysBetween(today, until) };
}

const SOON = 3;
/** What is not on the list but is probably used up soon. What was not bought for twice as long as usual is left alone. */
export const runningOut = (items = [], expenses, today) => items.filter((x) => !x.wanted).map((item) => ({ item, ...lasting(item, expenses, today) }))
  .filter((x) => x.every >= 5 && x.left <= SOON && x.left > -x.every).sort((a, b) => a.left - b.left);

/** The change of the price between the last two times, in rupees. 0 when the amount bought was not the same. */
export function priceChange(item) {
  const [now, before] = Object.entries(item.bought || {}).sort(([a], [b]) => (a < b ? 1 : -1)).map(([, x]) => x).filter((x) => x?.price > 0);
  return now && before && same(now.quantity || "", before.quantity || "") ? add(now.price, -before.price) : 0;
}

const KEPT = 12;
/** The item after it was bought: off the list, with the price and the day remembered. */
export function afterBuying(item, price, day) {
  const past = Object.entries(item.bought || {}).filter(([d]) => d !== day).sort(([a], [b]) => (a < b ? -1 : 1)).slice(1 - KEPT);
  return { wanted: false, price: price || item.price, bought: Object.fromEntries([...past, [day, { price: price || 0, quantity: item.quantity }]]) };
}
/** The names for the note of the expense, as many as fit. */
export function namesOf(items, most = 80) {
  let text = "";
  for (const { name } of items) { const next = text ? `${text}, ${name}` : name; if (next.length > most) return `${text || name.slice(0, most)}…`; text = next; }
  return text;
}

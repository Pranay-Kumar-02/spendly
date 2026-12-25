// Turns "chai 20, auto 150, kal Swiggy 340" into entries: amount, day and words. Only fixed rules, no
// guessing: an amount is either written there or there is no entry.
import { addDays, addMonths, daysInMonth, monthOf } from "../lib/dates.js";
import { MAX_AMOUNT } from "../lib/money.js";
import { sound } from "./features.js";
import { AGO, AND, AND_HALF, DAY, DAYS, EMPTY, HUNDRED_AND, LABELS, LAST, LESS_QUARTER, MONEY, MONTHS, ONLY_BEFORE_TIMES, PART, PART_OF_DAY, PLURAL, SMALL, SUFFIX, TIMES, UNITS, WEEKDAYS } from "./words.js";

/** "pachees" and "vandha" are not in the lists, but they sound like words that are. */
const heard = new Map();
for (const list of [SMALL, TIMES, DAYS, WEEKDAYS]) for (const word of list.keys()) if (word.length > 3 && !heard.has(sound(word))) heard.set(sound(word), word);
const NOT_NUMBERS = new Set(["bhara", "thera", "paddy"]);
export const known = (low) => (low.length < 5 || NOT_NUMBERS.has(low) || SMALL.has(low) || TIMES.has(low) || DAYS.has(low) || WEEKDAYS.has(low) ? low : heard.get(sound(low)) ?? low);

const two = (n) => String(n).padStart(2, "0");
const MAX_TEXT = 1000;
const PIECES = /(\d{1,2}[/-]\d{1,2}(?:[/-]\d{2,4})?(?![\d/-]))|(\d{1,2}:\d{2})|(\d{1,3}(?:,\d{2,3})+(?:\.\d+)?|\d+(?:\.\d+)?)|(₹|%)|([\p{L}\p{M}][\p{L}\p{M}\p{N}'’.]*(?:[-&][\p{L}\p{M}\p{N}]+)*)|([,;\n+&।]|\.(?=\s|$))/gu;

/** Digits of other scripts become 0-9, and joining marks that nobody sees are dropped. */
const plain = (text) => String(text ?? "").slice(0, MAX_TEXT).normalize("NFC").replace(/[\u200b-\u200d\ufeff]/g, "")
  .replace(/[\u0966-\u096f\u0c66-\u0c6f]/g, (c) => String(c.codePointAt(0) % 16 - 6)).replace(/\/-|\/=/g, " rs ").replace(/\b(rs|inr)\.?(?=\d)/gi, "$1 ");

const isCount = (p) => p?.kind === "number" || (p?.kind === "word" && (SMALL.has(p.low) || PART.has(p.low)));

function pieces(text) {
  const list = [];
  let match;
  PIECES.lastIndex = 0;
  while ((match = PIECES.exec(text))) {
    const [raw, date, time, digits, sign, , stop] = match;
    if (date) list.push({ raw, low: raw, kind: "date" });
    else if (time) list.push({ raw, low: raw, kind: "word" });
    else if (digits) {
      const tail = /^[\p{L}\p{M}]+/u.exec(text.slice(PIECES.lastIndex))?.[0] ?? "";
      const low = tail.toLowerCase();
      const value = Number(raw.replace(/,/g, ""));
      if (!tail && /^[6-9]\d{9}$|^\d{11,}$|\.\d{3,}$/.test(raw)) list.push({ raw, low: raw, kind: "word" }); // a phone or reference number, or no money
      else if (!tail) list.push({ raw, low: raw, kind: "number", value });
      else {
        PIECES.lastIndex += tail.length;
        if (SUFFIX.has(low)) list.push({ raw: raw + tail, low, kind: "number", value: value * SUFFIX.get(low), money: true });
        else if (MONEY.has(low)) list.push({ raw, low: raw, kind: "number", value, money: true });
        else if (UNITS.has(low)) list.push({ raw: raw + tail, low, kind: "word", unit: true });
        else if (/^(st|nd|rd|th)$/.test(low) && value <= 31) list.push({ raw: raw + tail, low, kind: "nth", value });
        else if (tail.length <= 3) list.push({ raw: raw + tail, low: raw + low, kind: "word" }); // 4g, 2bhk, 1mg
        else list.push({ raw, low: raw, kind: "number", value }, { raw: tail, low, kind: "word" }); // chai20auto
      }
    } else if (sign) list.push(sign === "%" ? { raw, low: raw, kind: "word", unit: true } : { raw, low: raw, kind: "money" });
    else if (stop) list.push({ raw, low: raw, kind: "stop" });
    else {
      const clean = raw.replace(/\.+$/, "");
      const low = clean.toLowerCase();
      const glued = /^([\p{L}\p{M}]{3,}?)(\d+(?:\.\d+)?)$/u.exec(clean); // chai20
      if (glued && !/^(gate|plan|class|sem|part)$/i.test(glued[1])) list.push({ raw: glued[1], low: glued[1].toLowerCase(), kind: "word" }, { raw: glued[2], low: glued[2], kind: "number", value: Number(glued[2]) });
      else {
        const like = known(low);
        list.push({ raw: clean, low: like !== low && PLURAL.has(like) && !isCount(list.at(-1)) ? low : like, kind: MONEY.has(low) ? "money" : "word" });
      }
    }
  }
  return list;
}

/** "do sau pachas" becomes one number. Lone small words such as "do" stay words. */
function numberWords(list) {
  const out = [];
  for (let i = 0; i < list.length;) {
    let total = 0;
    let part = null;
    let used = 0;
    let times = false;
    let half = 0;
    for (let k = i; k < list.length; k++) {
      const { low, kind, value } = list[k];
      if (kind === "number" && k === i && TIMES.has(list[k + 1]?.low)) part = value; // 2 lakh, 5 hazaar
      else if (kind !== "word") break;
      else if (HUNDRED_AND.has(low) && part === null) { part = 100; times = true; }
      else if (AND_HALF.has(low) && part === null) half = 0.5;
      else if (LESS_QUARTER.has(low) && part === null) half = -0.25;
      else if (PART.has(low) && part === null) part = PART.get(low);
      else if (PLURAL.has(low) && part === null && !half) break;
      else if (TIMES.has(low)) {
        const size = TIMES.get(low);
        const n = (part ?? (total ? 0 : 1)) + half;
        half = 0;
        if (size === 100) part = n * 100; else { total += n * size; part = null; }
        times = true;
      } else if (SMALL.has(low)) {
        const small = SMALL.get(low);
        const next = list[k + 1]?.low;
        if (ONLY_BEFORE_TIMES.has(low) && !TIMES.has(next) && !times && !half) break;
        if (part === null) part = small;
        else if (part >= 100 && part % 100 === 0) part += small;
        else if (part >= 20 && part < 100 && part % 10 === 0 && small < 10) part += small;
        else break;
      } else if (low === "and" && times && SMALL.has(list[k + 1]?.low)) { used++; continue; }
      else break;
      used++;
    }
    const value = total + (part ?? 0);
    if (used && value > 0 && !half) {
      const raw = list.slice(i, i + used).map((x) => x.raw).join(" ");
      out.push({ raw, low: raw.toLowerCase(), kind: "number", value, words: true, money: times });
      i += used;
    } else out.push(list[i++]);
  }
  return out;
}

const month = (today, n) => { const m = `${today.slice(0, 4)}-${two(n)}`; return m > monthOf(today) ? `${+today.slice(0, 4) - 1}-${two(n)}` : m; };
const dayIn = (m, d) => (d >= 1 && d <= daysInMonth(m) ? `${m}-${two(d)}` : null);
/** The latest day with this number that is not in the future. */
function dayAndMonth(today, d, n) {
  const found = dayIn(month(today, n), d);
  return found && found > today ? dayIn(`${+found.slice(0, 4) - 1}-${two(n)}`, d) : found;
}
function dayOnly(today, d) {
  for (let back = 0; back < 3; back++) { const found = dayIn(addMonths(monthOf(today), -back), d); if (found && found <= today) return found; }
  return null;
}
function slashed(today, raw) {
  const [d, n, y] = raw.split(/[/-]/).map(Number);
  if (n < 1 || n > 12) return null;
  if (!y) return dayAndMonth(today, d, n);
  const found = dayIn(`${y < 100 ? 2000 + y : y}-${two(n)}`, d);
  return found && found <= today ? found : null;
}

/** Replaces the words for a day by one piece that holds the day. */
function days(list, today) {
  const out = [];
  const weekday = new Date(`${today}T00:00:00Z`).getUTCDay();
  for (let i = 0; i < list.length;) {
    const at = (k) => list[i + k] ?? { low: "", kind: "" };
    const here = at(0);
    let day = null;
    let used = 0;
    const whole = (p) => (p.kind === "number" || p.kind === "nth") && !p.money && Number.isInteger(p.value) && p.value >= 1 && p.value <= 31;
    if (here.low === "day" && at(1).low === "before" && at(2).low === "yesterday") [day, used] = [addDays(today, -2), 3];
    else if (LAST.has(here.low) && WEEKDAYS.has(at(1).low)) [day, used] = [addDays(today, -((weekday - WEEKDAYS.get(at(1).low) + 6) % 7) - 1), 2];
    else if (here.low === "last" && at(1).low === "night") [day, used] = [addDays(today, -1), 2];
    else if (DAYS.has(here.low)) [day, used] = [addDays(today, DAYS.get(here.low)), 1];
    else if (WEEKDAYS.has(here.low) && here.kind === "word") [day, used] = [addDays(today, -((weekday - WEEKDAYS.get(here.low) + 7) % 7)), 1];
    else if ((whole(here) || SMALL.has(here.low)) && DAY.has(at(1).low) && AGO.has(at(2).low)) [day, used] = [addDays(today, -(here.value ?? SMALL.get(here.low))), 3];
    else if (whole(here) && MONTHS.has(at(1).low)) [day, used] = [dayAndMonth(today, here.value, MONTHS.get(at(1).low)), 2];
    else if (MONTHS.has(here.low) && at(1).kind === "nth") [day, used] = [dayAndMonth(today, at(1).value, MONTHS.get(here.low)), 2];
    else if (MONTHS.has(here.low) && here.low !== "may" && here.low !== "mar" && whole(at(1)) && list.slice(i + 2).concat(list.slice(0, i)).some((p) => p.kind === "number")) [day, used] = [dayAndMonth(today, at(1).value, MONTHS.get(here.low)), 2];
    else if (here.kind === "nth") [day, used] = [dayOnly(today, here.value), 1];
    else if (here.kind === "date") [day, used] = [slashed(today, here.raw), 1];
    if (used && !day && here.kind !== "date" && here.kind !== "nth") { // 31 November
      out.push({ raw: `${here.raw} ${at(1).raw}`, low: "", kind: "word", unit: true });
      i += used;
    } else if (day) {
      out.push({ raw: "", low: "", kind: "day", day });
      i += used;
      while (PART_OF_DAY.has(at(0).low)) i++;
    } else { out.push(here.kind === "nth" || here.kind === "date" ? { ...here, kind: "word" } : here); i++; }
  }
  return out;
}

/** Joins the rupee sign to its number and "5 kg" to the words around it. */
function money(list) {
  const out = [];
  for (let i = 0; i < list.length; i++) {
    const p = list[i];
    if (p.kind === "money") {
      const last = out.at(-1);
      const next = list[i + 1];
      if (next?.kind === "number" && /^(₹|rs|re|inr|रु|రూ)$/.test(p.low) && !(last?.kind === "number" && !last.money)) next.money = true;
      else if (last?.kind === "number") last.money = true;
    } else if (p.kind === "number" && !p.money && UNITS.has(list[i + 1]?.low)) { out.push({ raw: `${p.raw} ${list[i + 1].raw}`, low: "", kind: "word", unit: true }); i++; }
    else if (p.kind === "number" && (p.value <= 0 || p.value > MAX_AMOUNT)) out.push({ ...p, kind: "word" });
    else out.push(p);
  }
  return out;
}

const isWord = (p) => p.kind === "word" && !EMPTY.has(p.low);
const hasNumber = (part) => part.some((p) => p.kind === "number");
const startsWithNumber = (part) => part.find((p) => p.kind === "number" || isWord(p))?.kind === "number";
const endsWithNumber = (part) => part.findLast((p) => p.kind === "number" || isWord(p))?.kind === "number";

/** "2 coffees 380", "200 for 2 tickets", "room 204 rent 5000": numbers that are no amounts become words. */
function quantities(list) {
  const out = [...list];
  const real = (p) => p.kind === "number" || isWord(p);
  for (let i = 0; i < out.length; i++) {
    const p = out[i];
    if (p.kind !== "number" || p.money || out.filter((x) => x.kind === "number").length < 2) continue;
    const before = out[i - 1];
    let count = before?.kind === "word" && LABELS.has(before.low);
    if (!count && p.value <= 24 && Number.isInteger(p.value)) {
      const next = out.slice(i + 1).findIndex((x) => x.kind === "number");
      const last = out.slice(0, i).findLast(real);
      if (next < 0) count = /^(for|of|x|per)$/.test(before?.low) && out.slice(i + 1).some(isWord);
      else if (out[i + 1 + next].value > p.value) count = !out.slice(i + 1, i + 1 + next).some(isWord) || ((!last || last.kind === "number") && endsWithNumber(out));
    }
    if (count) out[i] = { ...p, kind: "word", unit: true };
  }
  return out;
}

/** Splits at a comma, and puts parts without an amount back to the part they belong to. */
function groups(list) {
  const parts = [[]];
  for (const p of list) if (p.kind === "stop") parts.push([]); else parts.at(-1).push(p);
  const out = [];
  let open = [];
  for (const part of parts.filter((x) => x.length)) {
    if (hasNumber(part)) { out.push([...open, ...part]); open = []; }
    else if (out.length && startsWithNumber(out.at(-1)) && !endsWithNumber(out.at(-1)) && part.some(isWord) && !open.length && parts.at(-1) === part) out.at(-1).push(...part);
    else open.push(...part);
  }
  if (open.length && out.length) out.at(-1).push(...open);
  return out;
}

/** "bread and butter 45" is one entry, "metro 40 and tea 20" is two. */
function splitAtAnd(part) {
  const out = [[]];
  part.forEach((p, i) => {
    if (AND.has(p.low) && p.kind === "word" && hasNumber(out.at(-1)) && hasNumber(part.slice(i + 1))) {
      const rest = part.slice(i + 1);
      const stop = rest.findIndex((x) => AND.has(x.low));
      if (hasNumber(stop < 0 ? rest : rest.slice(0, stop)) || !startsWithNumber(out.at(-1))) { out.push([]); return; }
    }
    out.at(-1).push(p);
  });
  return out;
}

/** Gives each amount its words. */
function pairs(list) {
  const out = [];
  const first = startsWithNumber(list) && !endsWithNumber(list);
  let open = [];
  let last = null;
  for (const p of list) {
    if (p.kind === "number") {
      if (first) { last = { number: p, words: last ? [] : [...open] }; out.push(last); open = []; }
      else { last = { number: p, words: open }; out.push(last); open = []; }
    } else if (first && last) last.words.push(p);
    else if (last && !open.some(isWord) && !isWord(p) && p.kind === "word") last.words.push(p); // "300 diya auto 150"
    else open.push(p);
  }
  if (open.length && last) last.words.push(...open);
  return out;
}

const tidy = (words) => {
  const list = [...words];
  while (list.length && EMPTY.has(list[0].low)) list.shift();
  while (list.length && EMPTY.has(list.at(-1).low)) list.pop();
  const text = list.map((p) => p.raw).join(" ").slice(0, 200);
  return text && text[0].toUpperCase() + text.slice(1);
};

/**
 * Returns { amount, date, description, words }. `words` is everything that was said about this amount,
 * without numbers and days: that is what the category is guessed from.
 */
export function read(text, today) {
  const list = money(days(numberWords(pieces(plain(text))), today));
  const out = [];
  let day = today;
  let started = false;
  for (const group of groups(list).map(quantities)) {
    // A day at the very start holds until another day is said. After entries without a day it is only for its own part.
    const first = group.findIndex((p) => p.kind === "number" || p.kind === "day" || isWord(p));
    const own = group[first]?.kind === "day" ? group[first].day : null;
    if (own && (!started || day !== today)) day = own;
    started = true;
    for (const part of splitAtAnd(group)) for (const { number, words } of pairs(part)) {
      const amount = Math.round(number.value * 100) / 100;
      const date = words.findLast((p) => p.kind === "day")?.day ?? own ?? day;
      const said = words.filter((p) => p.kind === "word");
      if (amount > 0 && amount <= MAX_AMOUNT) out.push({ amount, date, description: tidy(said), words: said.map((p) => p.low || p.raw.toLowerCase()).join(" ") });
    }
  }
  return out;
}

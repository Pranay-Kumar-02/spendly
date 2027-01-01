// A day is always the text "2026-12-25". Money belongs to a calendar day, not to a moment in time,
// so days are never turned into UTC timestamps and back.
const two = (n) => String(n).padStart(2, "0");
export const dayOf = (date) => `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
export const today = () => dayOf(new Date());

/** Reads a stored date. The first version saved some days as midnight UTC and some as a moment. */
export function toDay(value) {
  if (!value) return null;
  const text = String(value);
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text;
  const date = new Date(text);
  if (Number.isNaN(date.getTime())) return null;
  return date.getTime() % 86400000 === 0 ? date.toISOString().slice(0, 10) : dayOf(date);
}

// The same few days are asked for thousands of times while a page is drawn.
const numbers = new Map();
const texts = new Map();
const number = (day) => {
  let n = numbers.get(day);
  if (n === undefined) numbers.set(day, (n = Date.parse(`${day}T00:00:00Z`) / 86400000));
  return n;
};
export const addDays = (day, count) => {
  const n = number(day) + count;
  let text = texts.get(n);
  if (text === undefined) texts.set(n, (text = new Date(n * 86400000).toISOString().slice(0, 10)));
  return text;
};
export const daysBetween = (from, to) => number(to) - number(from);
export const monthOf = (day) => day.slice(0, 7);
export const daysInMonth = (month) => new Date(Date.UTC(+month.slice(0, 4), +month.slice(5, 7), 0)).getUTCDate();
export const addMonths = (month, count) => {
  const date = new Date(Date.UTC(+month.slice(0, 4), +month.slice(5, 7) - 1 + count, 1));
  return date.toISOString().slice(0, 7);
};
export const startOfWeek = (day) => addDays(day, -((number(day) + 3) % 7)); // Monday

/** The next payment day. A payment on the 31st falls on the last day of a shorter month. */
export function nextDue(day, cycle, billingDay = +day.slice(8)) {
  if (cycle === "Weekly") return addDays(day, 7);
  const month = addMonths(monthOf(day), { Yearly: 12, Quarterly: 3 }[cycle] || 1);
  return `${month}-${two(Math.min(billingDay, daysInMonth(month)))}`;
}

const formats = new Map();
const formatter = (locale, options) => {
  const key = locale + JSON.stringify(options);
  if (!formats.has(key)) formats.set(key, new Intl.DateTimeFormat(locale, { timeZone: "UTC", ...options }));
  return formats.get(key);
};
// Chrome has no Punjabi names and would write "M12 6"; the names are those of the Unicode locale data.
const PUNJABI = {
  long: ["ਜਨਵਰੀ", "ਫ਼ਰਵਰੀ", "ਮਾਰਚ", "ਅਪ੍ਰੈਲ", "ਮਈ", "ਜੂਨ", "ਜੁਲਾਈ", "ਅਗਸਤ", "ਸਤੰਬਰ", "ਅਕਤੂਬਰ", "ਨਵੰਬਰ", "ਦਸੰਬਰ"],
  short: ["ਜਨ", "ਫ਼ਰ", "ਮਾਰਚ", "ਅਪ੍ਰੈ", "ਮਈ", "ਜੂਨ", "ਜੁਲਾ", "ਅਗ", "ਸਤੰ", "ਅਕਤੂ", "ਨਵੰ", "ਦਸੰ"],
  weekday: ["ਐਤ", "ਸੋਮ", "ਮੰਗਲ", "ਬੁੱਧ", "ਵੀਰ", "ਸ਼ੁੱਕਰ", "ਸ਼ਨੀ"],
};
export const showDay = (day, locale = "en-IN", options = { day: "numeric", month: "short", year: "numeric" }) => {
  if (!day) return "";
  const date = new Date(`${day}T00:00:00Z`);
  if (locale.startsWith("pa")) return [options.weekday && PUNJABI.weekday[date.getUTCDay()], options.day && date.getUTCDate(), options.month && PUNJABI[options.month][date.getUTCMonth()], options.year && date.getUTCFullYear()].filter(Boolean).join(" ");
  // The browser writes "6, డిసెం 2026" and "ಡಿಸೆಂ 6,2026" here.
  if (/^(te|kn)/.test(locale) && options.day && options.year) return formatter(locale, options).formatToParts(date).filter((x) => x.type !== "literal").sort((a, b) => ORDER.indexOf(a.type) - ORDER.indexOf(b.type)).map((x) => x.value).join(" ");
  return formatter(locale, options).format(date);
};
const ORDER = ["day", "month", "year"];
export const showMonth = (month, locale = "en-IN", options = { month: "long", year: "numeric" }) =>
  showDay(`${month}-01`, locale, options);

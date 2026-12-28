// Reads a bank or UPI message that the person shared or pasted. Rules only: the amount is the one that
// moved, never the balance, a limit or a code. Whatever is not a finished payment gives no entry.
import { parseDate } from "../lib/statement.js";
import { daysBetween } from "../lib/dates.js";
import { MAX_AMOUNT } from "../lib/money.js";

const MONEY = /(?:\b(?:rs|inr)\.?|₹|रु\.?|రూ\.?)\s*:?\s*([\d,]+(?:\.\d{1,2})?)|\b(?:debited|credited)\s+(?:by|for|with)\s+([\d,]+(?:\.\d{1,2})?)/gi;
const BANK = /\ba\/?c\b|\bacct?\b|\baccount\b|\bcard\b|\bupi\b|\bvpa\b|\bbank\b|\bwallet\b|[x*]{1,}\d{3,}|\bref(?:no)?\b|\b(?:avl|bal)\b|खाते|ఖాతా/i;
const OUT = /\bdebited\b|\bspent\b|\bpaid\b|\bsent\b|\bwithdrawn\b|\bwithdrawal\b|\bdeducted\b|\bpurchase\b|\bcharged\b|\btransferred\b|\bthank you for using\b|\bused\b|\btrf\b|\bcleared\b|\bpaying\b|\bloaded to\b|\bpayment (?:of|for)\b|\b(?:a )?debit by\b|\bdebit of\b|डेबिट|డెబిట్/i;
const IN = /\bcredited\b|\breceived\b|\bdeposited\b|\brefund(?:ed)?\b|\bcredit of\b|\b(?:a )?credit by\b|क्रेडिट|జమ|జమా|जमा/i;
const MAYBE = /\btxn\b|\btransaction of\b/i; // only when nothing says the direction more clearly
const NOT = [
  ["otp", /\botp\b|one.?time.?(?:password|pin)|verification code|\bcode is\b|\bis your .{0,20}(?:code|password)/i],
  ["failed", /\bdeclined\b|\bfailed\b|\bunsuccessful\b|not (?:been )?(?:processed|completed)|could not be|\bcancelled\b|\brejected\b/i],
  ["due", /will be (?:auto.?)?(?:debited|deducted|charged|paid)|\bis due\b|\bdue (?:on|date|by)\b|\bpayable\b|\breminder\b|\bscheduled\b|\bupcoming\b|\bto be debited\b|\bbill\b.{0,40}\bgenerated\b|\bpay by\b|\bmandate\b.{0,40}\b(?:created|registered|set up)\b/i],
  ["other", /\bpending\b|\bin (?:process|progress)\b|\bunder process\b|\bpayment\b.{0,60}\breceived\b.{0,60}\bcard\b|\brequest(?:ed|ing|s)?\b|pre.?approved|\bapply (?:now|here)\b|\bcongratulations\b|\beligible\b|\bwin\b|\bup ?to rs\b|\boffer\b/i],
];
const REST = String.raw`(?=\s+(?:was|has|is|with|in your|on|via|ref|refno|upi|avl|avbl|bal|using|not|if|info|from|through|dated?|at|txn|bill|autopay|for upi|thru|by upi|towards|call|to your|to a\/c)\b|\s*[.;,(|]\s|\s*[;,(]|\.\s*$|\.$|\s+\d{1,2}[-/ ]?(?:\d{1,2}|[a-z]{3})[-/ ]?\d{2,4}|\s*$|\s+(?:को|से|లో|కు)(?=\s|$))`;
const NAME = String.raw`([\p{L}\p{M}\d&@'._*/ -]{2,60}?)`;
const near = (before) => new RegExp(before + NAME + REST, "iu");
const AFTER_OUT = [near(String.raw`\d;\s*`), near(String.raw`\b(?:trf|transfer(?:red)?|paid|sent)\s+to\s+`), near(String.raw`\bat\s+`), near(String.raw`\btowards\s+`), near(String.raw`\bto\s+(?:vpa\s+)?`), near(String.raw`\bfor\s+`), near(String.raw`\bbeneficiary\s+`), near(String.raw`\bpayee:?\s+`), near(String.raw`\d:\d\d:\d\d\s+`), near(String.raw`\bas\s+`), near(String.raw`\binfo:?\s+`), near(String.raw`को\s+`)];
const AFTER_IN = [/!\s*([\p{L} .]{2,60}?)\s+(?:has )?sent you\b/iu, near(String.raw`\bmobile\s+[\dx]+\s*-\s*`), near(String.raw`\bfrom\s+(?:vpa\s+)?`), near(String.raw`\bby\s+`), near(String.raw`\btowards\s+`), near(String.raw`\bfor\s+`), near(String.raw`\binfo:?\s+`)];
// Words that stand where a name could be, but are none.
const NO_NAME = /^(?:your|you|a\/?c|acct?|account|the|rs|inr|₹|upi|card|bank|an?|any|avoid|pay|dispute|using|txn|transaction|hdfc bank|on|by|via|not|call|atm|loan|neft|imps|rtgs|beneficiary)\b|\ba\/c\b|^[\d\s,.x*/-]+$/i;

const tidy = (raw) => {
  let name = raw.trim();
  const vpa = /^([\w.-]+)@[\w.]+$/.exec(name);
  if (vpa) name = vpa[1].replace(/[._-]+/g, " ").replace(/\b\d{4,}\b/g, "");
  name = name.replace(/\s*\b(?:not you|if not|ref no|refno|sms block|call|avl|avlbl|total bal)\b.*$/i, "").replace(/^(?:(?:neft|imps|rtgs|upi)[\s/-]+|(?:cr|dr)[/-]+)+/i, "");
  name = name.replace(/\s*\b(?:credited|debited|bill|autopay|paid)\b.*$/i, "").replace(/[\s.*_/-]+$/g, "").replace(/\s+/g, " ").trim();
  if (name === name.toUpperCase() || vpa) name = name.toLowerCase().replace(/(^|[\s&.-])(\p{L})/gu, (_, a, b) => a + b.toUpperCase());
  return name.slice(0, 80);
};
function nameIn(text, out) {
  if (/\batm\b|\bcash (?:withdrawal|wdl)\b|\bwithdrawn\b/i.test(text)) return "Cash withdrawal";
  const inside = /@[\w.]+\s*\(([^)]{2,60})\)/.exec(text);
  if (inside) return tidy(inside[1]);
  // UPI/P2M/635912345/BOOKMYSHOW/..., IMPS/635912345/DIVYA RAO
  const parts = /\b(?:upi|imps|neft|rtgs)\/(.{1,120})/i.exec(text)?.[1].split(/\.\s|\s+(?:on|bal|avl)\s/i)[0].split("/") ?? [];
  const slot = parts.find((x) => /\p{L}{3}/u.test(x) && !/^(?:p2[mp]|dr|cr|upi|ok\w+)$/i.test(x.trim()));
  if (slot && tidy(slot)) return tidy(slot);
  if (out && /\bemi\b/i.test(text)) return "EMI";
  if (!out && /\binterest\b/i.test(text)) return "Interest";
  for (const test of out ? AFTER_OUT : AFTER_IN)
    for (const found of text.matchAll(new RegExp(test.source, "giu"))) {
      const name = tidy(found[1]);
      if (name.length > 1 && !NO_NAME.test(name)) return name;
    }
  return "";
}
function dayIn(text, today) {
  for (const [found] of text.matchAll(/\b\d{4}-\d{2}-\d{2}\b|\b\d{1,2}[-/. ]?(?:\d{1,2}|[a-z]{3,9})[-/., ]{0,2}(?:\d{4}|\d{2})\b/gi)) {
    const day = parseDate(found);
    if (day && day <= today && daysBetween(day, today) < 400) return day;
  }
  // "On 22-12": the last such day.
  const short = /\bon (\d{1,2})[-/](\d{1,2})(?![-/\d])/i.exec(text);
  const year = +today.slice(0, 4);
  if (short) for (const y of [year, year - 1]) { const day = parseDate(`${short[1]}-${short[2]}-${y}`); if (day && day <= today) return day; }
  return today;
}

const ACCOUNT = /\b(?:a\/?c|acct?|account)\b(?:\s*(?:no|number|ending|ends)\b)?[\s.:-]*(?:(?:with|in|no)\s+)?[x*.•]*\s?(\d{3,})\b/gi;
const BALANCE = /(\S+\s+\S+\s+|\S+\s+)?\bbal(?:ance)?\b\.?((?:(?!\.\s|₹).){0,70}?)(?:(?:rs|inr)\b\.?|₹)\s*:?\s*(-?)\s*([\d,]+(?:\.\d{1,2})?)|\bbal(?:ance)?\b[\s.:-]{1,3}([\d,]+\.\d{2})\b/gi;
/** A balance that is a rule, a debt or a prize, not what is in the account. */
const NOT_THERE = /\b(?:min(?:imum)?|average|avg|monthly|maintain|outstanding|loan|due|unpaid|unbilled|reward|points?|low|insufficient|below|limit|yesterday)\b/i;

/** The last digits of the accounts in a message, in the order of the text. Digits of cards are left out. */
export const tailsIn = (text) => [...new Set([...text.matchAll(ACCOUNT)].map((m) => m[1].slice(-4)))];
/** What the bank says is in the account now, or null. */
export function balanceIn(raw) {
  const text = raw.replace(/\s+/g, " ");
  const found = [...text.matchAll(BALANCE)].filter((m) => !NOT_THERE.test(`${m[1] || ""} ${m[2] || ""}`));
  if (found.length !== 1) return null; // none, or it is not clear which one
  const [, , , minus, one, two] = found[0];
  const value = Number((one || two).replace(/,/g, "")) * (minus ? -1 : 1);
  return Number.isFinite(value) && Math.abs(value) <= MAX_AMOUNT ? value : null;
}

/** Null when the text is not a bank message at all, else { entry } or { skip: why }. `payment` says that it surely is one. */
export function readMessage(raw, today, payment = false) {
  const text = raw.replace(/\s+/g, " ").trim();
  // "credit card" and "debit card" say nothing about the direction.
  const plain = text.replace(/\b(credit|debit) (card|limit)/gi, "$2");
  // "Rs 15 + GST Rs 2.70" left the account as one sum.
  const amounts = [...plain.matchAll(MONEY)].filter((m) => !/\b(?:avl|avbl|avail(?:able)?|bal(?:ance)?|lmt|limit|total due|min(?:imum)? due)\b[^\d₹]{0,22}$/i.test(plain.slice(0, m.index)));
  const some = plain.search(MONEY) >= 0;
  if (!payment && !BANK.test(plain)) return null;
  if (!some) return /[x*]{2,}\s?\d{3,}/i.test(plain) ? { skip: "other" } : null; // a notice from the bank, without money
  const inn = plain.search(IN);
  const out = plain.search(OUT) >= 0 || inn >= 0 ? plain.search(OUT) : plain.search(MAYBE);
  const why = NOT.find(([, test]) => test.test(plain))?.[0];
  // A person's own words ("paid rs 500 for the card") have no account number, reference or balance.
  if (!payment && plain.length < 70 && !/[x*]+\s?\d{3,}|\bcard (?:ending |no\.? ?)?\d{4}\b|\bupi (?:ref |transaction )|\bref\b|\brefno\b|\bupi[:/]|\bavl\b|\bdebited\b|\bcredited\b|\ba\/c\b|डेबिट|క్రెడిట్|డెబిట్/i.test(plain) && !why) return null;
  if (why) return { skip: why };
  if ((out < 0 && inn < 0) || !amounts.length) return { skip: "other" };
  const spent = !/\brefund/i.test(plain) && out >= 0 && (inn < 0 || out < inn);
  // With several amounts, the one next to "credited" or "debited" moved, and the person is asked to check it.
  const word = spent ? out : inn >= 0 ? inn : out;
  const far = (m) => (m.index > word ? m.index - word : word - m.index - m[0].length);
  const value = (m) => Number((m[1] || m[2]).replace(/,/g, ""));
  const plus = amounts.length === 2 && /^\s*\+\s*(?:gst|tax|fee|charges?)?\s*$/i.test(plain.slice(amounts[0].index + amounts[0][0].length, amounts[1].index));
  const amount = plus ? Math.round((value(amounts[0]) + value(amounts[1])) * 100) / 100 : value(amounts.reduce((a, b) => (far(b) < far(a) ? b : a)));
  const doubt = new Set(amounts.map(value)).size > 1;
  if (!(amount > 0) || amount > MAX_AMOUNT) return { skip: "other" };
  return { entry: { tails: tailsIn(text), balance: balanceIn(text), amount, doubt, date: dayIn(text, today), description: nameIn(text, spent), income: !spent, refund: !spent && /\b(?:refund|revers|cashback)/i.test(plain) } };
}

/** Several messages can be shared together, one on each line or with an empty line between them. */
export function readMessages(text, today) {
  const whole = readMessage(text, today);
  if (!whole) return null;
  const parts = text.split(/\n\s*\n|\n/).map((x) => x.trim()).filter(Boolean);
  const read = parts.map((x) => readMessage(x, today));
  // One message can also be broken over several lines; then only the whole makes sense.
  const list = parts.length > 1 && (read.filter((x) => x?.entry).length > 1 || read.every(Boolean)) ? read.filter(Boolean) : [whole];
  return { entries: list.filter((x) => x.entry).map((x) => x.entry), skipped: list.filter((x) => x.skip).map((x) => x.skip) };
}

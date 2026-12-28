// Reads a bank statement, from CSV or from the table of a PDF. Everything happens on the device; the file is not uploaded.
import { MAX_AMOUNT, toPaise } from "./money.js";
import { daysInMonth } from "./dates.js";

export function parseCsv(text) {
  const clean = text.replace(/^\uFEFF/, "");
  const head = clean.slice(0, 5000);
  const mark = [",", ";", "\t", "|"].map((m) => [m, head.split(m).length]).sort((a, b) => b[1] - a[1])[0][0];
  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < clean.length; i++) {
    const c = clean[i];
    if (quoted) {
      if (c === '"' && clean[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"' && !cell.trim()) { quoted = true; cell = ""; }
    else if (c === mark) { row.push(cell.trim()); cell = ""; }
    else if (c === "\n") { row.push(cell.trim()); rows.push(row); row = []; cell = ""; }
    else if (c !== "\r") cell += c;
  }
  if (cell || row.length) { row.push(cell.trim()); rows.push(row); }
  return rows.filter((r) => r.some(Boolean));
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
/** Indian statements write the day first: 05/12/2026 is 5 December. */
export function parseDate(text) {
  const t = String(text).trim();
  let y, m, d;
  let found;
  if ((found = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/.exec(t))) [, y, m, d] = found;
  else if ((found = /^(\d{1,2})[-/. ](\d{1,2})[-/. ](\d{4}|\d{2})(?!\d)/.exec(t))) [, d, m, y] = found;
  else if ((found = /^(\d{1,2})[-/. ]?([A-Za-z]{3})[A-Za-z]*[-/., ]*(\d{4}|\d{2})(?!\d)/.exec(t))) {
    [, d, m, y] = found;
    m = MONTHS.indexOf(m.toLowerCase()) + 1;
  } else if ((found = /^([A-Za-z]{3})[a-z]*\.? (\d{1,2}),? (\d{4})/.exec(t))) {
    [, m, d, y] = found;
    m = MONTHS.indexOf(m.toLowerCase()) + 1;
  } else return null;
  y = String(y).length === 2 ? 2000 + Number(y) : Number(y);
  m = Number(m);
  d = Number(d);
  if (m < 1 || m > 12 || d < 1) return null;
  const month = `${y}-${String(m).padStart(2, "0")}`;
  return d > daysInMonth(month) ? null : `${month}-${String(d).padStart(2, "0")}`;
}

/** "1,250.00 Dr", "(500)" and "-20" are money out: the sign comes back as -1. */
export function parseMoney(text) {
  const t = String(text ?? "").trim();
  const digits = t.replace(/(?:dr|cr|rs|inr)\b\.?/gi, "").replace(/[^\d.]/g, "").replace(/^\.+/, "");
  if (!digits || !/^\d*\.?\d+$|^\d+\.$/.test(digits)) return null;
  const value = Math.round(Number(digits) * 100) / 100;
  if (!value || value > MAX_AMOUNT) return null;
  const sign = /^\([^a-z]*\)$|^[^\d]*[-−]|\bdr\.?[\s)]*$|\ddr$|debit/i.test(t) ? -1 : /^\+|\bcr\.?[\s)]*$|\dcr$|credit/i.test(t) ? 1 : 0;
  return { value, sign };
}

const FOREIGN = /intl|foreign|\bfcy\b|usd/i;
const COLUMNS = {
  date: /^(txn|tran(saction)?|trans|posting|value|post)?[ .]*(date|dt)\b/i,
  text: /narration|description|particular|remark|details|payee|merchant|^transactions?$/i,
  out: /withdraw|debit|\bdr\b|paid out|money out/i,
  in: /deposit|credit|\bcr\b|paid in|money in/i,
  amount: /amount|\bamt\b/i,
  balance: /balance|\bbal\b/i,
  kind: /^(type|dr ?\/ ?cr|cr ?\/ ?dr|debit ?\/ ?credit|txn type|transaction type)$/i,
};

export function findColumns(row) {
  const find = (test, not = []) => row.findIndex((c, i) => test.test(c) && !not.includes(i));
  const both = row.findIndex((c) => COLUMNS.out.test(c) && COLUMNS.in.test(c)); // "Withdrawal (Dr) / Deposit (Cr)" is one column of amounts
  const kind = find(COLUMNS.kind);
  const date = find(COLUMNS.date);
  const text = find(COLUMNS.text, [date, kind]);
  const balance = find(COLUMNS.balance, [kind, text]);
  const out = find(COLUMNS.out, [kind, text, both, balance]);
  const inn = find(COLUMNS.in, [kind, text, out, both, balance]);
  const amount = both >= 0 && both !== kind ? both : find(COLUMNS.amount, [out, inn, balance, text, ...row.keys()].filter((i, n) => n < 4 || FOREIGN.test(row[i])));
  return date >= 0 && ((out >= 0 && inn >= 0) || amount >= 0) ? { date, text, out, in: inn, amount, kind, balance } : null;
}

const HINTS = [
  ["Groceries", /bigbasket|blinkit|zepto|dmart|d-?mart|grocer|kirana|supermarket|more retail|reliance fresh|jiomart|instamart/i],
  ["Food", /swiggy|zomato|restaurant|cafe|coffee|domino|pizza|kfc|mcdonald|bakery|dhaba|biryani/i],
  ["Transport", /uber|ola\b|rapido|irctc|metro|petrol|fuel|hpcl|bpcl|iocl|indian ?oil|fastag|redbus|indigo|air ?india|parking/i],
  ["Health", /pharma|apollo|medplus|hospital|clinic|1mg|netmeds|diagnostic/i],
  ["Entertainment", /netflix|spotify|hotstar|prime video|bookmyshow|pvr|inox|youtube|sony ?liv/i],
  ["Education", /school|college|university|udemy|coursera|tuition|vit\b/i],
  ["Utilities", /electric|power|discom|airtel|jio\b|vodafone|\bvi\b|bsnl|broadband|water bill|gas\b|recharge/i],
  ["Shopping", /amazon|flipkart|myntra|ajio|meesho|nykaa|decathlon|croma/i],
  ["Rent", /\brent\b/i],
];
export const guessCategory = (text) => HINTS.find(([, test]) => test.test(text))?.[0] || "Other";
export const guessIncome = (text) => (/salary|payroll/i.test(text) ? "Salary" : /dividend|interest|\bint\b|mutual/i.test(text) ? "Investment" : "Other");

const CODES = /^(?:upi\w*|dr|cr|debit|credit|p2[amv]|pos|ecom|purchase|neft|imps|rtgs|mmt|ach|nach|inb|mob|mbk|ibl?|tpt|ft|ref|no|by|to|from|transfer|trf|tfr|wdl|dep|payment|paid|pay|sent|using|via|bank|india|in|ltd|on|upiintent|collect|na|null|self|merchant|other|others|oth|card|visa|rupay|vps|ybl|axl|ok\w+|limited|yes|ph|phone|phonepe|gpay|google|paytm|ptys|apl|icici?|hdfc|sbin?|utib|yesb|kkbk|punb|barb|cnrb|ubin|idib|fdrl|idfb|ioba|airp|jiop|axis|kotak|canara|[a-z]{4}0\w{3,7})$/i;
const title = (text) => text.toLowerCase().replace(/(^|[\s&.])(\p{L})/gu, (_, x, y) => x + y.toUpperCase());
/** "UPI-SWIGGY-swiggy@ybl-YESB0000001-634512345678-PAYMENT" is Swiggy. A text of another kind stays as it is. */
export function payeeOf(text) {
  const whole = text.replace(/\s+/g, " ").trim();
  if (/^(?:atm|nwd|eaw|atw|cash wdl|csh)\b|\batm (?:wdl|cash|withdrawal)/i.test(whole)) return "Cash withdrawal";
  const app = /^(?:paid|sent|money sent|payment|transferred) to (.+?)(?= transaction id| utr| upi (?:id|ref|transaction)| paid by| on |$)|^(?:received|money received) from (.+?)(?= transaction id| utr| upi (?:id|ref|transaction)| credited to| on |$)/i.exec(whole);
  if (app) return (app[1] || app[2]).trim().replace(/^[^\p{Ll}]+$/u, title).slice(0, 200);
  if (!/\b(?:upi\w*|neft|imps|rtgs|pos|mmt|ach|nach)\b/i.test(whole)) return whole.slice(0, 200);
  const parts = whole.split(/[/|:*]|\s*-\s*|\s{2,}/).map((x) => x.replace(/^(?:(?:upi|neft|imps|rtgs|pos|mmt|by|to|from|transfer|dr|cr|\d[\dx]{5,})\s+)+/i, "").trim());
  const name = parts.find((x) => /\p{L}{3}/u.test(x) && !/@|\d{4}/.test(x) && !x.split(" ").every((w) => CODES.test(w)));
  if (!name) return whole.slice(0, 200);
  const clean = name.replace(/\b\d{5,}\b/g, "").replace(/\s+/g, " ").trim();
  return (clean === clean.toUpperCase() || clean === clean.toLowerCase() ? title(clean) : clean).slice(0, 200);
}
/** Cash taken out, a paid card bill and the own account are no spending. They are shown, but not ticked. */
const NOT_SPENT = /\b(?:cc|credit card|card) ?(?:bill)? ?(?:payment|pymt|pmt)\b|\bcred(?:\.club)?\b|\bbillpay\b.*\bcard\b|\b(?:self|own) (?:transfer|account|a\/c)\b|\bpayment received\b|\bsweep\b|\bfd (?:booking|through)\b/i;

const keyOf = (kind, row) => `${kind}|${row.date}|${toPaise(row.amount)}`;
const same = (a, b) => Math.abs(toPaise(a) - toPaise(b)) < 1;

/** Follows the balance from line to line. It shows the direction where the bank does not say it, and finds what was read wrong. */
function follow(lines) {
  const known = lines.filter((x) => x.balance !== null).length > lines.length * 0.7 && lines.length > 1;
  if (!known) return null;
  const try_ = (step) => lines.map((x, i) => {
    const before = lines[i + step]?.balance;
    if (x.balance === null || before === undefined || before === null) return 0;
    const change = x.balance - before;
    return same(change, x.amount) ? 1 : same(change, -x.amount) ? -1 : null;
  });
  const [down, up] = [try_(-1), try_(1)]; // oldest first, or newest first
  const right = (list) => list.filter((x) => x).length;
  const best = right(up) > right(down) ? up : down;
  return right(best) > lines.length / 2 ? best : null;
}

/** Returns the entries found, each marked when the same day and amount is already recorded. */
export const readStatement = (text, existing) => readRows(parseCsv(text), existing);

/** The same for rows of cells, with the names of the columns somewhere at the top. */
export function readRows(rows, existing = { expenses: [], income: [] }) {
  const top = rows.findIndex((row) => findColumns(row));
  if (top < 0) return { entries: [], skipped: 0, problem: "columns" };
  const at = findColumns(rows[top]);
  const seen = new Map();
  for (const kind of ["expenses", "income"])
    for (const row of existing[kind]) seen.set(keyOf(kind, row), (seen.get(keyOf(kind, row)) || 0) + 1);

  let skipped = 0;
  const lines = [];
  for (const row of rows.slice(top + 1)) {
    const date = parseDate(row[at.date] ?? "");
    const out = at.out >= 0 ? parseMoney(row[at.out]) : null;
    const inn = at.in >= 0 ? parseMoney(row[at.in]) : null;
    let sign = out && !inn ? -1 : inn && !out ? 1 : 0;
    let amount = sign ? (out || inn).value : undefined;
    if (!sign && at.amount >= 0) {
      const money = parseMoney(row[at.amount]);
      const said = at.kind >= 0 ? row[at.kind] : "";
      if (money) { amount = money.value; sign = /^(dr|debit|d|withdrawal)/i.test(said) ? -1 : /^(cr|credit|c|deposit)/i.test(said) ? 1 : money.sign; }
    }
    if (!date || !amount) { skipped++; continue; }
    const words = (at.text >= 0 ? row[at.text] : "").replace(/\s+/g, " ").trim();
    if (!sign && at.balance < 0) sign = /^(?:paid|sent|money sent|transferred) to\b/i.test(words) ? -1 : /^(?:received|money received) from\b/i.test(words) ? 1 : 0;
    const left = at.balance >= 0 ? parseMoney(row[at.balance]) : null;
    const zero = at.balance >= 0 && /^[^\d]*0+(?:\.0+)?[^\d]*$/.test(row[at.balance] ?? "");
    lines.push({ date, amount, sign, balance: left ? left.value * (left.sign < 0 ? -1 : 1) : zero ? 0 : null, words });
  }
  const signs = follow(lines);
  // The statement of a card marks only what was paid back.
  const card = !signs && lines.some((x) => x.sign > 0) && !lines.some((x) => x.sign < 0) && lines.some((x) => !x.sign);
  let odd = 0;
  const entries = [];
  lines.forEach((line, i) => {
    const plain = signs?.[i] || line.sign || (card ? -1 : 0);
    // Only the oldest line can stay without a direction here. It is shown, but the person has to look at it.
    const wrong = signs && (signs[i] === null || !plain);
    if (wrong) odd++;
    const sign = plain || (signs ? (guessIncome(line.words) === "Other" ? -1 : 1) : 0);
    if (!sign) { skipped++; return; }
    const kind = sign < 0 ? "expenses" : "income";
    const description = payeeOf(line.words);
    const entry = { kind, date: line.date, amount: line.amount, description };
    const words = `${description} ${line.words}`;
    if (kind === "expenses") entry.category = guessCategory(words);
    else entry.type = guessIncome(words);
    const key = keyOf(kind, entry);
    entry.duplicate = (seen.get(key) || 0) > 0;
    if (entry.duplicate) seen.set(key, seen.get(key) - 1);
    if ((card && sign > 0) || NOT_SPENT.test(line.words)) entry.moved = true;
    if (wrong) entry.odd = true;
    entries.push(entry);
  });
  return { entries, skipped, checked: Boolean(signs), odd, problem: entries.length ? null : "empty" };
}

/** Text that starts like a formula is quoted, so a spreadsheet does not run it. */
export function toCsv(rows) {
  const cell = (value) => {
    const text = String(value ?? "");
    const safe = typeof value !== "number" && /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
    return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  return `\uFEFF${rows.map((row) => row.map(cell).join(",")).join("\r\n")}`;
}

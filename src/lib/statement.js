// Reads a bank statement saved as CSV. Everything happens on the device; the file is not uploaded.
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
  } else return null;
  y = String(y).length === 2 ? 2000 + Number(y) : Number(y);
  m = Number(m);
  d = Number(d);
  if (m < 1 || m > 12 || d < 1) return null;
  const month = `${y}-${String(m).padStart(2, "0")}`;
  return d > daysInMonth(month) ? null : `${month}-${String(d).padStart(2, "0")}`;
}

/** "1,250.00 Dr", "(500)" and "-20" are money out: the sign comes back as -1. */
function parseMoney(text) {
  const t = String(text ?? "").trim();
  const digits = t.replace(/[^\d.]/g, "").replace(/^\.+/, "");
  if (!digits || !/^\d*\.?\d+$|^\d+\.$/.test(digits)) return null;
  const value = Math.round(Number(digits) * 100) / 100;
  if (!value || value > MAX_AMOUNT) return null;
  const sign = /^\(.*\)$|^[^\d]*[-−]|dr\.?$|debit/i.test(t) ? -1 : /^\+|cr\.?$|credit/i.test(t) ? 1 : 0;
  return { value, sign };
}

const COLUMNS = {
  date: /^(txn|tran(saction)?|trans|posting|value|post)?[ .]*(date|dt)\b/i,
  text: /narration|description|particular|remark|details|payee|merchant/i,
  out: /withdraw|debit|\bdr\b|paid out|money out/i,
  in: /deposit|credit|\bcr\b|paid in|money in/i,
  amount: /amount|\bamt\b/i,
  kind: /^(type|dr ?\/ ?cr|cr ?\/ ?dr|debit ?\/ ?credit|txn type|transaction type)$/i,
};

function findColumns(row) {
  const find = (test, not = []) => row.findIndex((c, i) => test.test(c) && !not.includes(i));
  const kind = find(COLUMNS.kind);
  const date = find(COLUMNS.date);
  const text = find(COLUMNS.text, [date, kind]);
  const out = find(COLUMNS.out, [kind, text]);
  const inn = find(COLUMNS.in, [kind, text, out]);
  const amount = find(COLUMNS.amount, [out, inn]);
  return date >= 0 && ((out >= 0 && inn >= 0) || amount >= 0) ? { date, text, out, in: inn, amount, kind } : null;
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

const keyOf = (kind, row) => `${kind}|${row.date}|${toPaise(row.amount)}`;

/** Returns the entries found, each marked when the same day and amount is already recorded. */
export function readStatement(text, existing = { expenses: [], income: [] }) {
  const rows = parseCsv(text);
  const top = rows.findIndex((row) => findColumns(row));
  if (top < 0) return { entries: [], skipped: 0, problem: "columns" };
  const at = findColumns(rows[top]);
  const seen = new Map();
  for (const kind of ["expenses", "income"])
    for (const row of existing[kind]) seen.set(keyOf(kind, row), (seen.get(keyOf(kind, row)) || 0) + 1);

  const entries = [];
  let skipped = 0;
  for (const row of rows.slice(top + 1)) {
    const date = parseDate(row[at.date] ?? "");
    const out = at.out >= 0 ? parseMoney(row[at.out]) : null;
    const inn = at.in >= 0 ? parseMoney(row[at.in]) : null;
    let kind = out && !inn ? "expenses" : inn && !out ? "income" : null;
    let amount = (out || inn)?.value;
    if (!kind && at.amount >= 0) {
      const money = parseMoney(row[at.amount]);
      const said = at.kind >= 0 ? row[at.kind] : "";
      const sign = /^(dr|debit|d|withdrawal)/i.test(said) ? -1 : /^(cr|credit|c|deposit)/i.test(said) ? 1 : money?.sign;
      if (money && sign) { kind = sign < 0 ? "expenses" : "income"; amount = money.value; }
    }
    if (!date || !kind || !amount) { skipped++; continue; }
    const description = (at.text >= 0 ? row[at.text] : "").replace(/\s+/g, " ").slice(0, 200);
    const entry = { kind, date, amount, description };
    if (kind === "expenses") entry.category = guessCategory(description);
    else entry.type = guessIncome(description);
    const key = keyOf(kind, entry);
    entry.duplicate = (seen.get(key) || 0) > 0;
    if (entry.duplicate) seen.set(key, seen.get(key) - 1);
    entries.push(entry);
  }
  return { entries, skipped, problem: entries.length ? null : "empty" };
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

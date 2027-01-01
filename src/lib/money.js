// Sums are made in whole paise, so 0.1 + 0.2 is 0.3 and long lists do not drift.
export const toPaise = (value) => Math.round((Number(value) || 0) * 100);

export const add = (...values) => values.reduce((sum, v) => sum + toPaise(v), 0) / 100;

export const total = (rows, field = "amount") => rows.reduce((sum, row) => sum + toPaise(row[field]), 0) / 100;

export const MAX_AMOUNT = 1e11;

/** Reads what a person typed. Returns null for anything that is not a usable amount. */
export function parseAmount(text, { zero = false } = {}) {
  const clean = String(text ?? "").replace(/[₹,\s]/g, "").replace(/^(rs\.?|inr)/i, "");
  if (!/^\d+(\.\d+)?$|^\.\d+$/.test(clean)) return null;
  const value = Math.round(Number(clean) * 100) / 100;
  return value > MAX_AMOUNT || (value === 0 && !zero) ? null : value;
}

const whole = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });
const exact = new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** ₹1,23,456 or ₹1,23,456.50. A minus sign goes before the rupee sign. */
export function rupees(value) {
  const paise = toPaise(value);
  const text = (paise % 100 === 0 ? whole : exact).format(Math.abs(paise) / 100);
  return `${paise < 0 ? "−" : ""}₹${text}`;
}

/** 21,100 or 1.5: a number that is not money. */
export const number = (value, digits = 0) => new Intl.NumberFormat("en-IN", { maximumFractionDigits: digits }).format(value);

/** Short form for chart axes: ₹950, ₹12k, ₹1.5L, ₹2Cr. */
export function shortRupees(value) {
  const size = Math.abs(value);
  const trim = (n) => String(Number(n.toFixed(1)));
  const text = size >= 1e7 ? `${trim(size / 1e7)}Cr` : size >= 1e5 ? `${trim(size / 1e5)}L` : size >= 1e3 ? `${trim(size / 1e3)}k` : trim(size);
  return `${value < 0 ? "−" : ""}₹${text}`;
}

export const percent = (part, whole_) => (whole_ > 0 ? (part / whole_) * 100 : 0);

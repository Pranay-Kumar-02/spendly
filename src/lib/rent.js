// Rent receipts for the employer, and the part of the house rent allowance (HRA) that is free of tax.
import { addMonths, daysInMonth, monthOf } from "./dates.js";
import { add, total } from "./money.js";

/** The tax year of a day begins in April: "2026-04" for December 2026 and for March 2027. */
export const yearOf = (day) => (+day.slice(5, 7) >= 4 ? `${day.slice(0, 4)}-04` : `${+day.slice(0, 4) - 1}-04`);
export const yearName = (first) => `${first.slice(0, 4)}-${String((+first.slice(2, 4) + 1) % 100).padStart(2, "0")}`;

/** The months of a tax year that have begun, with the rent that is recorded for each. */
export function rentMonths(expenses, first, today) {
  const months = Array.from({ length: 12 }, (_, i) => addMonths(first, i)).filter((x) => x <= monthOf(today));
  const rent = expenses.filter((r) => r.category === "Rent" && r.date);
  return months.map((month) => { const rows = rent.filter((r) => monthOf(r.date) === month); return { month, paid: total(rows), day: rows.map((r) => r.date).sort().at(-1) ?? null }; });
}

export const PAN = /^[A-Z]{5}\d{4}[A-Z]$/;
export const PAN_ABOVE = 100000; // a year's rent above this needs the landlord's PAN

/**
 * The tax-free part of the allowance: the least of the allowance, the rent above a tenth of the salary, and
 * half of the salary in the big cities or 40% elsewhere. All values are for a month, the answer is for a year.
 */
export function hra({ salary, allowance, rent, big }) {
  if (!(salary > 0) || !(allowance > 0) || !(rent > 0)) return null;
  const limits = { allowance: allowance * 12, rent: Math.max(rent - salary * 0.1, 0) * 12, salary: salary * (big ? 0.5 : 0.4) * 12 };
  const [least] = Object.keys(limits).sort((a, b) => limits[a] - limits[b]);
  const free = Math.round(limits[least]);
  return { free, taxed: add(allowance * 12, -free), least, limits: Object.fromEntries(Object.entries(limits).map(([k, v]) => [k, Math.round(v)])) };
}

const ONES = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(" ");
const TENS = "- - twenty thirty forty fifty sixty seventy eighty ninety".split(" ");
/** 116050 becomes "one lakh sixteen thousand fifty". */
export function inWords(value) {
  const n = Math.floor(value);
  if (n < 20) return ONES[n];
  if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? `-${ONES[n % 10]}` : "");
  for (const [size, name] of [[1e7, "crore"], [1e5, "lakh"], [1000, "thousand"], [100, "hundred"]])
    if (n >= size) return `${inWords(Math.floor(n / size))} ${name}${n % size ? ` ${inWords(n % size)}` : ""}`;
}
export const lastDay = (month) => `${month}-${daysInMonth(month)}`;

/** A PDF of whole-page pictures, one on each A4 page. Pictures keep every script readable without adding fonts. */
export function pdfOf(pictures) {
  const text = new TextEncoder();
  const parts = [];
  const at = [];
  let size = 0;
  const put = (x) => { const bytes = typeof x === "string" ? text.encode(x) : x; parts.push(bytes); size += bytes.length; };
  const object = (n, head, stream) => {
    at[n] = size;
    put(`${n} 0 obj\n${head}\n`);
    if (stream) { put("stream\n"); put(stream); put("\nendstream\n"); }
    put("endobj\n");
  };
  put("%PDF-1.4\n");
  object(1, "<< /Type /Catalog /Pages 2 0 R >>");
  object(2, `<< /Type /Pages /Count ${pictures.length} /Kids [${pictures.map((_, i) => `${3 + i * 3} 0 R`).join(" ")}] >>`);
  pictures.forEach(({ bytes, width, height }, i) => {
    const n = 3 + i * 3;
    const draw = text.encode("q 595 0 0 842 0 0 cm /P Do Q");
    object(n, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /P ${n + 2} 0 R >> >> /Contents ${n + 1} 0 R >>`);
    object(n + 1, `<< /Length ${draw.length} >>`, draw);
    object(n + 2, `<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${bytes.length} >>`, bytes);
  });
  const start = size;
  put(`xref\n0 ${at.length}\n0000000000 65535 f \n${at.slice(1).map((x) => `${String(x).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size ${at.length} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF\n`);
  return new Blob(parts, { type: "application/pdf" });
}

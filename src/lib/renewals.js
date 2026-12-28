// Papers and promises with a last day: an insurance, a pollution certificate, a warranty, a fixed deposit.
import { addMonths, daysBetween, daysInMonth, monthOf } from "./dates.js";

/** Kind: its picture, and the category when renewing it costs money. Without a category it is not paid for. */
export const KINDS = {
  Insurance: ["🛡️", "Other"], "Pollution certificate": ["🌿", "Transport"], "Driving licence": ["🪪", "Transport"], "Vehicle registration": ["🚗", "Transport"], Passport: ["🛂", "Other"],
  Membership: ["🎫", "Other"], Warranty: ["🧰"], "Fixed deposit": ["🏦"], Other: ["📄", "Other"],
};
export const pictureOf = (kind) => (KINDS[kind] || KINDS.Other)[0];
export const costsOf = (kind) => (KINDS[kind] || KINDS.Other)[1] ?? null;
const SOON = 30;

/** The ones to think of now: a month before the last day. An old warranty is only history. */
export const ending = (renewals = [], today, within = SOON) => renewals.map((r) => ({ ...r, left: daysBetween(today, r.end_date) })).filter((r) => r.left <= within && (r.left >= 0 || r.kind !== "Warranty")).sort((a, b) => a.left - b.left);

/** The same day a year later. The 29th of February becomes the 28th. */
export function yearAfter(day) {
  const month = addMonths(monthOf(day), 12);
  return `${month}-${String(Math.min(+day.slice(8), daysInMonth(month))).padStart(2, "0")}`;
}

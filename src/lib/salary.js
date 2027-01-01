// From the yearly package (CTC) to what reaches the bank each month.
// PF: 12% of the basic pay, for the employee and again for the employer. Since 17 September 2026 the law asks for it
// on at most ₹25,000 a month (S.O. 5109(E)); before, it was ₹15,000. Many employers pay on the whole basic pay.
// Gratuity: 15 days of basic pay for a year of work, a month counted as 26 days.
import { incomeTax } from "./tax.js";

export const PF_LIMIT = 25000;
export const PF_KINDS = ["full", "limit", "none"];
export const MOST_PROFESSIONAL = 2500; // a year, the most a state may ask for

/** `basic` is a share of the package in percent. `variable` is paid apart, once a year. All but `other` are for a year. */
export function inHand({ ctc, basic = 50, variable = 0, pf = "full", gratuity = true, professional = 0, other = 0 }) {
  if (!(ctc > 0) || !(basic > 0 && basic <= 100) || !(variable >= 0) || !(professional >= 0) || !(other >= 0)) return null;
  const pay = (ctc * basic) / 1200; // basic pay of a month
  const own = pf === "none" ? 0 : Math.round(0.12 * (pf === "limit" ? Math.min(pay, PF_LIMIT) : pay));
  const kept = gratuity ? Math.round((pay * 15) / 26) : 0;
  const gross = ctc - own * 12 - kept;
  if (gross <= variable) return null;
  const tax = incomeTax({ income: gross, regime: "new" }).total;
  const month = Math.round((gross - variable - professional - tax) / 12 - own - other);
  if (month <= 0) return null;
  return { month, year: month * 12, gross, tax, variable, employer: own * 12, gratuity: kept, pf: own * 12, professional, other: other * 12, share: ((month * 12 + variable) / ctc) * 100 };
}

// Income tax for a resident individual under 60 with ordinary income (no capital gains or lottery).
// Slabs, rebate, surcharge and cess: incometax.gov.in, "Salaried Individuals for AY 2026-27", read 2026-12-25.
// The Budget of 2026 left the slabs unchanged for the year 2026-27.
export const TAX_YEARS = ["2026-27", "2025-26"];

const LAKH = 100000;
const RULES = {
  new: {
    slabs: [[4, 0], [8, 0.05], [12, 0.1], [16, 0.15], [20, 0.2], [24, 0.25], [Infinity, 0.3]],
    standard: 75000, rebateUpTo: 12 * LAKH, rebate: 60000, reliefAboveRebate: true,
    surcharge: [[200, 0.25], [100, 0.15], [50, 0.1]],
  },
  old: {
    slabs: [[2.5, 0], [5, 0.05], [10, 0.2], [Infinity, 0.3]],
    standard: 50000, rebateUpTo: 5 * LAKH, rebate: 12500, reliefAboveRebate: false,
    surcharge: [[500, 0.37], [200, 0.25], [100, 0.15], [50, 0.1]],
  },
};
export const LIMITS = { section80C: 150000, hra: Infinity, section80D: 25000, homeLoan: 200000, nps: 50000 };

function onSlabs(income, slabs) {
  let tax = 0;
  let from = 0;
  for (const [upTo, rate] of slabs) {
    const to = upTo * LAKH;
    if (income > from) tax += (Math.min(income, to) - from) * rate;
    from = to;
  }
  return tax;
}

const surchargeRate = (income, rules) => rules.surcharge.find(([above]) => income > above * LAKH)?.[1] || 0;

export function incomeTax({ income, regime = "new", salaried = true, deductions = {} }) {
  const rules = RULES[regime];
  if (!(income > 0)) return null;
  const standard = salaried ? Math.min(rules.standard, income) : 0;
  const other = regime === "old"
    ? Object.entries(LIMITS).reduce((sum, [key, most]) => sum + Math.min(Math.max(Number(deductions[key]) || 0, 0), most), 0)
    : 0;
  const taxable = Math.max(income - standard - other, 0);

  const before = onSlabs(taxable, rules.slabs);
  let tax = before;
  if (taxable <= rules.rebateUpTo) tax = Math.max(tax - rules.rebate, 0);
  // Just above the limit, the tax cannot be more than the income above the limit.
  else if (rules.reliefAboveRebate) tax = Math.min(tax, taxable - rules.rebateUpTo);
  const rebate = before - tax;

  const rate = surchargeRate(taxable, rules);
  let surcharge = tax * rate;
  if (rate) {
    const limit = rules.surcharge.find(([above]) => taxable > above * LAKH)[0] * LAKH;
    const atLimit = onSlabs(limit, rules.slabs) * (1 + surchargeRate(limit, rules));
    surcharge = Math.max(Math.min(surcharge, atLimit + (taxable - limit) - tax), 0);
  }
  const cess = (tax + surcharge) * 0.04;
  const totalTax = Math.round(tax + surcharge + cess);
  return {
    regime, taxable: Math.round(taxable), standard, deductions: other,
    slabTax: Math.round(before), rebate: Math.round(rebate), surcharge: Math.round(surcharge), cess: Math.round(cess),
    total: totalTax, monthly: Math.round(totalTax / 12), rate: (totalTax / income) * 100, afterTax: Math.round(income - totalTax),
  };
}

import { add } from "./money.js";

const round = (value) => Math.round(value * 100) / 100;

/** Equal monthly instalments. `years` may be a fraction; the loan then runs whole months. */
export function loan(principal, yearlyRate, years) {
  const months = Math.round(years * 12);
  if (!(principal > 0) || !(yearlyRate >= 0) || !(months > 0)) return null;
  const rate = yearlyRate / 1200;
  const emi = rate === 0 ? principal / months : (principal * rate) / -Math.expm1(-months * Math.log1p(rate));
  const schedule = [];
  let balance = principal;
  for (let month = 1; month <= months; month++) {
    const interest = balance * rate;
    balance -= emi - interest;
    const year = Math.ceil(month / 12);
    const row = (schedule[year - 1] ??= { year, principal: 0, interest: 0, balance: 0 });
    row.principal += emi - interest;
    row.interest += interest;
    row.balance = Math.max(balance, 0);
  }
  return {
    months, emi: round(emi), total: round(emi * months), interest: round(emi * months - principal),
    schedule: schedule.map((r) => ({ year: r.year, principal: round(r.principal), interest: round(r.interest), balance: round(r.balance) })),
  };
}

/** What a loan saves when `extra` is paid on top of every instalment. */
export function payMore(principal, yearlyRate, years, extra) {
  const plan = loan(principal, yearlyRate, years);
  if (!plan || !(extra > 0)) return null;
  const rate = yearlyRate / 1200;
  const each = (rate === 0 ? principal / plan.months : (principal * rate) / -Math.expm1(-plan.months * Math.log1p(rate))) + extra;
  let [balance, interest, months] = [principal, 0, 0];
  while (balance > 0.005) { const due = balance * rate; interest += due; balance += due - each; months++; }
  return { months, sooner: plan.months - months, saved: round(Math.max(plan.interest - interest, 0)) };
}

/** Monthly investment, paid at the start of each month, at a steady return. */
export function sip(monthly, yearlyRate, years) {
  const months = Math.round(years * 12);
  if (!(monthly > 0) || !(yearlyRate >= 0) || !(months > 0)) return null;
  const rate = yearlyRate / 1200;
  const value = (n) => (rate === 0 ? monthly * n : (monthly * Math.expm1(n * Math.log1p(rate)) * (1 + rate)) / rate);
  const growth = [];
  for (let n = 12; n < months + 12; n += 12) {
    const at = Math.min(n, months);
    growth.push({ year: growth.length + 1, invested: round(monthly * at), value: round(value(at)) });
  }
  return { months, invested: round(monthly * months), value: round(value(months)), returns: round(value(months) - monthly * months), growth };
}

/** GST on a price without tax, or taken out of a price that already includes it. */
export function gst(amount, rate, included) {
  if (!(amount > 0) || !(rate >= 0)) return null;
  const net = included ? round(amount / (1 + rate / 100)) : amount;
  const tax = included ? add(amount, -net) : round((amount * rate) / 100);
  const half = Math.floor(tax * 50 + 1e-6) / 100;
  return { net, tax, cgst: half, sgst: add(tax, -half), gross: add(net, tax) };
}

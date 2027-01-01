// What a fixed or a recurring deposit pays at the end. Banks in India add the interest every three months.
import { MAX_AMOUNT } from "./money.js";

const round = (value) => Math.round(value * 100) / 100;
const SHORT = 6; // months; for less, banks usually pay simple interest

/** `tax` is the person's tax rate in percent. The tax is only on the interest. */
function result(paid, value, months, tax) {
  if (value > MAX_AMOUNT) return null;
  const interest = round(value - paid);
  const taken = round((interest * tax) / 100);
  return { months, paid: round(paid), value: round(value), interest, tax: taken, after: round(value - taken) };
}
const usable = (amount, rate, months) => amount > 0 && rate >= 0 && Number.isInteger(months) && months > 0;

/** One amount for a number of months. */
export function fixedDeposit(amount, rate, months, tax = 0) {
  if (!usable(amount, rate, months)) return null;
  const value = months < SHORT ? amount * (1 + (rate * months) / 1200) : amount * (1 + rate / 400) ** (months / 3);
  return result(amount, value, months, tax);
}
/** The same amount every month. Each instalment earns from the month in which it is paid. */
export function recurringDeposit(amount, rate, months, tax = 0) {
  if (!usable(amount, rate, months)) return null;
  let value = 0;
  for (let left = months; left > 0; left--) value += amount * (1 + rate / 400) ** (left / 3);
  return result(amount * months, value, months, tax);
}

// Money in the bank, in cash and in wallets. An account holds a balance and the moment at which it was right.
// What was entered for it afterwards is added or taken away, so nothing has to be written twice.
import { add, total } from "./money.js";
import { dayOf } from "./dates.js";

export const KINDS = ["Bank", "Cash", "Wallet"];
const PICTURES = { Bank: "🏦", Cash: "💵", Wallet: "📲" };
export const pictureOf = (kind) => PICTURES[kind] || "🏦";

/** True when the entry is not yet part of the stored balance. */
export function counts(account, row) {
  if (row.account_id !== account.id || !row.date) return false;
  const at = new Date(account.balance_at);
  const day = dayOf(at);
  return row.date > day || (row.date === day && Date.parse(row.created_at) > at.getTime());
}
const open = (account, rows, today) => rows.filter((r) => counts(account, r) && r.date <= today);

export const balanceOf = (account, { income = [], expenses = [] }, today) => add(account.balance, total(open(account, income, today)), -total(open(account, expenses, today)));

/** Every account with what is in it now, the fullest first, and the sum. */
export function overview(rows, today) {
  const list = (rows.accounts || []).map((a) => ({ ...a, now: balanceOf(a, rows, today) })).sort((a, b) => b.now - a.now);
  return { list, sum: total(list, "now") };
}

/** The notes and coins of India in use, and what a purse with so many of each holds. */
export const MONEY = [500, 200, 100, 50, 20, 10, 5, 2, 1];
export const purse = (counts) => add(...MONEY.map((value) => value * (counts[value] || 0)));

/** Finds the account that a bank message speaks of, by the last digits. "XX234" fits an account that ends in 1234. */
export function accountFor(accounts, tails = []) {
  for (const tail of tails) {
    const found = accounts.filter((a) => a.tail && (a.tail.endsWith(tail) || tail.endsWith(a.tail)));
    if (found.length === 1) return found[0];
  }
  return null;
}

/**
 * The balance to store when a message told it at the time `at`. A payment that was typed in by hand after its
 * message arrived is part of the told balance already, so it must not be taken away again.
 */
export function toldBalance(account, { balance, at, amount, income, date }, rows) {
  const next = { ...account, balance, balance_at: new Date(at).toISOString() };
  const typed = amount && rows[income ? "income" : "expenses"].find((r) => r.amount === amount && r.date === date && counts(next, r));
  return { balance: typed ? add(balance, income ? -amount : amount) : balance, balance_at: next.balance_at };
}

// The account that was used last is offered first, on this device.
const KEY = "spendly-account-";
export const lastUsed = (kind, accounts) => { const id = globalThis.localStorage?.getItem(KEY + kind); return accounts.some((a) => a.id === id) ? id : ""; };
export const keepUsed = (kind, id) => { if (id) localStorage.setItem(KEY + kind, id); else localStorage.removeItem(KEY + kind); };

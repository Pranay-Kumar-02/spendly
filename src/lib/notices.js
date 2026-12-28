// Decides what becomes of the payment notifications that the phone has caught: which are payments, which tell of
// the same payment, which are clear enough to be added, and which the person has to look at.
import { balanceIn, tailsIn } from "../ai/message.js";
import { dayOf, daysBetween } from "./dates.js";
import { settles } from "./shares.js";

/** A bank and a payment app tell of the same payment within this time. */
const TOGETHER = 10 * 60000;
const MOST_SEEN = 400;

/** "SBI told me", as banks sign an SMS in India: VM-HDFCBK, AD-SBIINB-S. Or by a name that says bank. */
const FROM_BANK = /^[a-z]{2}-[a-z0-9]{3,}(?:-[a-z])?$|\bbank\b/i;
const NUMBER = /^\+?[\d\s()-]{8,}$/;
/** Prizes and offers use the words of a payment. */
const PROMISE = /\b(?:get|earn|win|won|claim|grab|avail|save|flat|upto|up to)\b.{0,40}(?:₹|\brs\b|\binr\b|%)|scratch ?card|\bvoucher\b|\brefer\b|\boffer\b|\bcashback\b.{0,30}\b(?:on|when|if|up)\b|\bloan\b.{0,40}\b(?:approved|instant|offer)\b/i;

/** Money that only moves: paying a card bill, whose purchases were told one by one, or filling an own account. */
const MOVED = /\bcredit card (?:bill|payment)\b|\bcard bill\b|\b(?:paid|payment|transferred|credited|debited)\b[^.]{0,60}\b(?:to|towards|for)\b[^.]{0,30}\bcredit card\b|\bcred(?: club)?\b(?= via|$|\.| on\b)|\bcred credit\b|\b(?:your )?own (?:account|a\/c)\b|\bself transfer\b/i;
const CARD_USED = /\b(?:spent|used|purchase|swiped)\b/i;
const CASH = /\batm\b|\bcash (?:withdrawal|withdrawn)\b/i;
/** A sum of many payments is not a payment. */
const SUMMARY = /\bspen[dt]s?\b.{0,40}\b(?:this|last|in the) (?:week|month|year)\b/i;

const refOf = (text) => /\b(?:upi|ref|refno|rrn|utr|txn|transaction)[^\d]{0,16}(\d{9,})/i.exec(text)?.[1] ?? /\b\d{12}\b/.exec(text)?.[0] ?? "";

/** The words of a notification as one message, or "" when it cannot be a payment. */
export function wordsOf({ sms, title = "", text = "" }) {
  if (sms) return NUMBER.test(title.trim()) ? "" : text.trim(); // a bank never writes from an ordinary number
  let all = [title, text].map((x) => x.replace(/\s+/g, " ").trim()).filter(Boolean).join(". ");
  if (PROMISE.test(all) || SUMMARY.test(all)) return "";
  // "Ravi paid you ₹500", "Ravi sent ₹500 to you"
  all = all.replace(/^(.{2,60}?) (?:has )?(?:paid|sent) you:? ?((?:₹|rs\.?|inr) ?[\d,.]+)/i, "Received $2 from $1.")
    .replace(/^(.{2,60}?) (?:has )?(?:paid|sent) ((?:₹|rs\.?|inr) ?[\d,.]+) to you\b/i, "Received $2 from $1.");
  return all;
}

const incomeOf = (entry) => entry.label.startsWith("+");
const same = (a, b) => a.amount === b.amount && a.income === b.income && !a.apps.includes(b.app) && Math.abs(a.at - b.at) <= TOGETHER && !(a.ref && b.ref && a.ref !== b.ref);

/**
 * `items` are new notifications, `past` is what is known from before: { seen, ask }.
 * Gives back { seen, ask, add, told }, where `told` are balances of accounts, the newest of each. An entry in `ask` or `add` has an id, which keeps it from being stored twice.
 */
export function sortOut(items, past, { rows, ai, lesson, auto, newId }) {
  const seen = [...past.seen];
  const ask = [...past.ask];
  const add = [];
  const told = new Map();
  for (const item of [...items].sort((a, b) => a.at - b.at)) {
    if (seen.some((x) => x.id === item.id)) continue;
    const words = wordsOf(item);
    const entry = words && ai.understandNotice(words, { today: dayOf(new Date(item.at)), payment: !item.sms, sort: ai.sort, lesson });
    // Only the bank itself knows the balance, and it says so in an SMS.
    const [tail] = item.sms && FROM_BANK.test(item.title || "") ? tailsIn(words) : [];
    const balance = tail && !/\botp\b/i.test(words) ? balanceIn(words) : null;
    if (balance !== null) told.set(tail, { tail, balance, at: item.at, ...(entry && { amount: entry.amount, date: entry.date, income: incomeOf(entry) }) });
    if (!entry) { seen.push({ id: item.id }); continue; }
    const note = { id: item.id, at: item.at, app: item.app, apps: [item.app], amount: entry.amount, date: entry.date, income: incomeOf(entry), ref: refOf(words) };
    const twin = seen.find((x) => x.amount && same(x, note));
    if (twin) {
      // The second one may know the name that the first one did not.
      seen[seen.indexOf(twin)] = { ...twin, apps: [...twin.apps, item.app], ref: twin.ref || note.ref };
      seen.push({ id: item.id });
      for (const list of [ask, add]) {
        const at = list.findIndex((x) => x.notice === twin.id);
        if (at < 0 || list[at].touched) continue;
        const old = list[at];
        if ((!old.description && entry.description) || (!old.sure && entry.sure)) list[at] = { ...old, description: entry.description || old.description, label: entry.label, sure: entry.sure, ideas: entry.ideas, doubt: old.doubt && entry.doubt };
      }
      continue;
    }
    // Typed in by hand before: more such rows than the notifications have made themselves
    const byHand = rows[note.income ? "income" : "expenses"].filter((r) => r.date === entry.date && r.amount === entry.amount).length;
    const byNotice = seen.filter((x) => x.added && x.amount === note.amount && x.date === note.date && x.income === note.income).length;
    // A subscription is booked on its own day, and the bank may take the money a little earlier or later.
    const booked = !note.income && rows.expenses.some((r) => r.subscription_id && r.date && r.amount === entry.amount && Math.abs(daysBetween(r.date, entry.date)) <= 3);
    const known = byHand > byNotice || booked;
    seen.push(note);
    const fromBank = !item.sms || FROM_BANK.test(item.title || "");
    const taken = new Set(ask.flatMap((x) => x.back || []));
    const back = !known && settles({ description: entry.description, amount: entry.amount, income: note.income }, rows.shares || [], taken);
    const moved = MOVED.test(words) && !CARD_USED.test(words);
    const next = { ...entry, id: newId(), notice: item.id, app: item.app, at: item.at, fromBank, ...(CASH.test(words) && { cash: true }), ...(moved && { moved: true, off: true }), ...(back && { back }), ...(known && { known: true, off: true }) };
    ask.push(next);
  }
  if (auto) for (const entry of [...ask]) {
    if (!isClear(entry) || past.ask.some((x) => x.id === entry.id)) continue;
    ask.splice(ask.indexOf(entry), 1);
    add.push(entry);
    const at = seen.findIndex((x) => x.id === entry.notice);
    if (at >= 0) seen[at] = { ...seen[at], added: true };
  }
  return { seen: seen.slice(-MOST_SEEN), ask, add, told: [...told.values()] };
}
/** Only what leaves no question is added without asking. "Tea with Ravi" does not make every payment to Ravi food, and cash may be typed in again when it is spent. */
export const isClear = (e) => Boolean(e.sure && !e.partly && !e.cash && !e.back && !e.doubt && !e.off && e.fromBank && e.description);

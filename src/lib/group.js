// A trip or a flat with friends: everybody pays something, and at the end the fewest payments make it even.
import { toPaise } from "./money.js";

export const ME = "me";
/**
 * `items` are [{ who, amount, among }]: who paid, and for whom (everybody when `among` is empty).
 * Gives { paid, share, net } in rupees for each person. A paisa that cannot be divided goes to a different person each time.
 */
export function balances(people, items) {
  const paid = Object.fromEntries(people.map((p) => [p, 0]));
  const share = { ...paid };
  items.forEach(({ who, amount, among }, turn) => {
    const list = among?.length ? people.filter((p) => among.includes(p)) : people;
    const all = toPaise(amount);
    if (!(who in paid) || !list.length) return;
    paid[who] += all;
    const each = Math.floor(all / list.length);
    const rest = all - each * list.length;
    list.forEach((p, i) => { share[p] += each + ((i + turn) % list.length < rest ? 1 : 0); });
  });
  return Object.fromEntries(people.map((p) => [p, { paid: paid[p] / 100, share: share[p] / 100, net: (paid[p] - share[p]) / 100 }]));
}

/** Who pays whom: [{ from, to, amount }]. First those who fit exactly, then the largest debt to the largest credit, so there are always fewer payments than people. */
export function payments(standing) {
  const open = Object.entries(standing).map(([who, { net }]) => ({ who, net: toPaise(net) })).filter((x) => x.net);
  const list = [];
  const pay = (from, to) => {
    const amount = Math.min(-from.net, to.net);
    from.net += amount; to.net -= amount;
    list.push({ from: from.who, to: to.who, amount: amount / 100 });
  };
  for (const from of open) if (from.net < 0) { const to = open.find((x) => x.net === -from.net); if (to) pay(from, to); }
  for (;;) {
    const [from, to] = [open.reduce((a, b) => (b.net < a.net ? b : a), { net: 0 }), open.reduce((a, b) => (b.net > a.net ? b : a), { net: 0 })];
    if (from.net >= 0 || to.net <= 0) return list;
    pay(from, to);
  }
}

/** What belongs into the own books: the own share as an expense, and what is still open with the others. Nobody both pays and gets. */
export function mine(standing, list) {
  const own = list.filter((x) => x.from === ME || x.to === ME);
  return { share: standing[ME]?.share || 0, toMe: own.some((x) => x.to === ME), others: own.map((x) => ({ person: x.to === ME ? x.from : x.to, amount: x.amount })) };
}

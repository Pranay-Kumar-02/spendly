// How long it takes to be free of debt, and in which order to pay.
const round = (value) => Math.round(value * 100) / 100;
const LONGEST = 600; // months
export const WAYS = ["rate", "small"];

const first = { rate: (a, b) => b.rate - a.rate || a.left - b.left, small: (a, b) => a.left - b.left || b.rate - a.rate };

/**
 * `debts` are { id, left, rate, pay }: what is open, the interest a year in percent, and what is paid each month at least.
 * `extra` is paid on top, and what one debt no longer needs goes to the next. The answer is null when it never ends.
 */
export function plan(debts, { extra = 0, way = "rate", move = true } = {}) {
  const open = debts.filter((d) => d.left > 0).map((d) => ({ ...d }));
  if (!open.length) return null;
  const budget = open.reduce((sum, d) => sum + d.pay, extra);
  const ends = {};
  let [interest, months] = [0, 0];
  while (open.some((d) => d.left > 0)) {
    if (++months > LONGEST) return null;
    for (const d of open) if (d.left > 0) { const due = (d.left * d.rate) / 1200; interest += due; d.left += due; }
    let free = budget;
    for (const d of open) { const now = Math.min(d.pay, d.left); d.left -= now; free -= now; }
    if (move) for (const d of open.filter((x) => x.left > 0).sort(first[way])) { const now = Math.min(free, d.left); d.left -= now; free -= now; }
    for (const d of open) if (d.left < 0.005) { d.left = 0; ends[d.id] ??= months; }
  }
  return { months, interest: round(interest), ends };
}

/** A debt whose monthly payment does not even cover its interest grows for ever. */
export const grows = (d) => d.pay <= (d.left * d.rate) / 1200;

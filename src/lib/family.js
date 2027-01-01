// A budget that several people share. Each member decides which of their own expenses count for it.
import { daysInMonth, monthOf } from "./dates.js";
import { add, percent, total } from "./money.js";
import { byCategory } from "./summary.js";

/** Puts an expense into the family when the person always shares its category. What was bought before they joined stays their own. */
export const shareIt = (family, values) => (!family || "family_id" in values || !family.categories.includes(values.category) || !values.date || values.date < family.since ? values : { ...values, family_id: family.id });

/** One month of the family: `others` is what the server tells about the others, `own` are the person's own expenses. */
export function familyMonth(family, others, own, month, today) {
  const me = family.members.find((x) => x.me)?.id;
  const mine = own.filter((r) => r.family_id === family.id && r.date && monthOf(r.date) === month).map((r) => ({ ...r, member: me }));
  const rows = [...others.filter((r) => r.member !== me && family.members.some((x) => x.id === r.member)), ...mine].sort((a, b) => (a.date === b.date ? (a.created_at < b.created_at ? 1 : -1) : a.date < b.date ? 1 : -1));
  const spent = total(rows);
  const left = family.budget > 0 ? add(family.budget, -spent) : null;
  const days = month === monthOf(today) ? daysInMonth(month) - +today.slice(8) + 1 : 0;
  return {
    rows, spent, left, used: percent(spent, family.budget), days,
    share: left > 0 && days ? Math.floor((left / days) * 100) / 100 : null,
    categories: byCategory(rows),
    members: family.members.map((x) => { const amount = total(rows.filter((r) => r.member === x.id)); return { ...x, amount, part: percent(amount, spent) }; }),
  };
}

/** The code in three parts, easier to read out. */
export const showCode = (code) => code.match(/.{1,4}/g).join("-");

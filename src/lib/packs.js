// Which pack costs less for the same amount: 500 g for ₹48 or 1 kg for ₹90.
import { percent } from "./money.js";

/** Unit: what it measures, and how many of it make one kilogram, one litre or one piece. */
export const UNITS = { g: ["kg", 1000], kg: ["kg", 1], ml: ["l", 1000], l: ["l", 1], pieces: ["pieces", 1] };

/**
 * `packs` are [{ price, size, unit }]. Null until two of them are filled in, `mixed` when grams meet litres.
 * `best` is the place of the cheapest, or null when they cost the same; `less` says by how many percent, against the dearest.
 */
export function comparePacks(packs) {
  const list = packs.map((p, at) => ({ at, ...(p.price > 0 && p.size > 0 && { of: UNITS[p.unit][0], each: (p.price * UNITS[p.unit][1]) / p.size }) })).filter((x) => x.each);
  if (list.length < 2) return null;
  if (list.some((x) => x.of !== list[0].of)) return { mixed: true };
  const sorted = [...list].sort((a, b) => a.each - b.each);
  const less = percent(sorted.at(-1).each - sorted[0].each, sorted.at(-1).each);
  return { of: list[0].of, each: Object.fromEntries(list.map((x) => [x.at, Math.round(x.each * 100) / 100])), best: less < 0.5 ? null : sorted[0].at, less: Math.round(less) };
}

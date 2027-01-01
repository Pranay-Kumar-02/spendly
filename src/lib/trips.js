// A trip or an event, like a holiday or a wedding, with its own days and its own budget. While one is running,
// new everyday expenses belong to it unless the person says otherwise. What the home costs goes on as usual.
import { add, percent, total } from "./money.js";
import { addDays, daysBetween } from "./dates.js";
import { byCategory } from "./summary.js";

const HOME = new Set(["Rent", "Utilities"]);
const within = (trip, day) => Boolean(day) && day >= trip.start_date && day <= trip.end_date;

/** The trip that is on at this day. Of two, the shorter one: a party during a holiday. */
export const runningTrip = (trips = [], day) => trips.filter((x) => within(x, day)).sort((a, b) => daysBetween(a.start_date, a.end_date) - daysBetween(b.start_date, b.end_date))[0] ?? null;
/** The id of the trip that a new expense belongs to, or null. */
export const tripFor = (trips, { date, category }) => (HOME.has(category) ? null : runningTrip(trips, date)?.id ?? null);

/** What a trip has cost so far, and what is left of its budget for each day that is still to come. */
export function costs(trip, expenses, today) {
  const rows = expenses.filter((r) => r.trip_id === trip.id);
  const spent = total(rows);
  const state = today < trip.start_date ? "ahead" : today > trip.end_date ? "over" : "now";
  const days = daysBetween(trip.start_date, trip.end_date) + 1;
  const gone = state === "ahead" ? 0 : state === "over" ? days : daysBetween(trip.start_date, today) + 1;
  // Tickets that were bought before belong to the trip, but not to an average day of it.
  const during = total(rows.filter((r) => within(trip, r.date)));
  const left = trip.budget > 0 ? add(trip.budget, -spent) : null;
  const spentToday = state === "now" ? total(rows.filter((r) => r.date === today)) : 0;
  const daysLeft = days - gone + (state === "now" ? 1 : 0);
  return {
    rows, spent, state, days, daysLeft, left, used: percent(spent, trip.budget),
    perDay: gone > 0 ? Math.round(during / gone) : 0,
    // Today's own spending counts against today, so the share does not shrink twice.
    share: left !== null && state !== "over" ? Math.max(Math.floor(add(left, spentToday) / daysLeft), 0) : null,
    categories: byCategory(rows),
  };
}

/** Running ones first, then what is ahead, then the past, the latest first. */
export function inOrder(trips, today) {
  const rank = (x) => (within(x, today) ? 0 : x.start_date > today ? 1 : 2);
  return [...trips].sort((a, b) => rank(a) - rank(b) || (rank(a) === 1 ? (a.start_date < b.start_date ? -1 : 1) : a.end_date > b.end_date ? -1 : 1));
}

/** Those that an entry of this day can be put into: what is over for a month is not offered any more. */
export const offered = (trips, day, own) => inOrder(trips.filter((x) => x.id === own || x.end_date >= addDays(day, -30)), day);

/** Expenses that may belong to a trip: from two months before, for tickets, to a week after. Those of another trip are left out. */
export const maybe = (trip, expenses, trips) => expenses.filter((r) => !r.waiting && (r.trip_id === trip.id || (!trips.some((x) => x.id === r.trip_id) && r.date >= addDays(trip.start_date, -60) && r.date <= addDays(trip.end_date, 7))));
/** Which of them are ticked at first: those that were spent on its days, without what the home costs. */
export const likely = (trip, rows) => rows.filter((r) => r.trip_id === trip.id || (within(trip, r.date) && !HOME.has(r.category) && !r.subscription_id)).map((r) => r.id);

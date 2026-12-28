import { describe, expect, it } from "vitest";
import { reply } from "../src/ai/reply.js";
import { costs, inOrder, likely, maybe, offered, runningTrip, tripFor } from "../src/lib/trips.js";

const TODAY = "2026-12-28";
const goa = { id: "goa", name: "Goa trip", budget: 10000, start_date: "2026-12-26", end_date: "2026-12-30" };
const party = { id: "party", name: "Party", budget: 0, start_date: "2026-12-28", end_date: "2026-12-28" };
const old = { id: "old", name: "Diwali", budget: 0, start_date: "2026-11-06", end_date: "2026-11-10" };
const next = { id: "next", name: "Wedding", budget: 5000, start_date: "2027-01-10", end_date: "2027-01-10" };
let n = 0;
const row = (date, amount, more = {}) => ({ id: `r${n++}`, date, amount, category: "Food", ...more });

describe("trips", () => {
  it("knows which one is on, the shorter one first", () => {
    expect(runningTrip([goa, old], TODAY)).toBe(goa);
    expect(runningTrip([goa, party], TODAY)).toBe(party);
    expect(runningTrip([goa], "2026-12-31")).toBeNull();
    expect(runningTrip(undefined, TODAY)).toBeNull();
  });
  it("does not take what the home costs, nor other days", () => {
    expect(tripFor([goa], { date: TODAY, category: "Food" })).toBe("goa");
    expect(tripFor([goa], { date: TODAY, category: "Rent" })).toBeNull();
    expect(tripFor([goa], { date: "2026-12-01", category: "Food" })).toBeNull();
  });
  it("works out what a day may still cost, with today's spending counted against today", () => {
    const rows = [row("2026-11-20", 4000, { trip_id: "goa", category: "Transport" }), row("2026-12-26", 1000, { trip_id: "goa" }), row(TODAY, 500, { trip_id: "goa" }), row(TODAY, 999)];
    const c = costs(goa, rows, TODAY);
    expect([c.spent, c.state, c.days, c.daysLeft, c.left, c.share, c.perDay]).toEqual([5500, "now", 5, 3, 4500, 1666, 500]);
    expect(c.categories.map((x) => x.name)).toEqual(["Transport", "Food"]);
    expect(costs(next, rows, TODAY)).toMatchObject({ state: "ahead", share: 5000, perDay: 0, daysLeft: 1 });
    expect(costs(old, rows, TODAY)).toMatchObject({ state: "over", left: null, share: null, daysLeft: 0 });
    expect(costs({ ...goa, budget: 100 }, rows, TODAY).share).toBe(0);
  });
  it("puts them in order and stops offering old ones, except the one an entry has", () => {
    expect(inOrder([old, next, goa], TODAY).map((x) => x.id)).toEqual(["goa", "next", "old"]);
    expect(offered([old, goa], TODAY).map((x) => x.id)).toEqual(["goa"]);
    expect(offered([old, goa], TODAY, "old").map((x) => x.id)).toEqual(["goa", "old"]);
  });
  it("offers tickets from before, and ticks only the days of the trip", () => {
    const ticket = row("2026-11-20", 4000), lunch = row("2026-12-27", 300), rent = row("2026-12-27", 9000, { category: "Rent" }), other = row("2026-12-28", 50, { trip_id: "party" }), lost = row("2026-12-28", 60, { trip_id: "deleted" }), early = row("2026-08-01", 5), mine = row("2026-11-21", 70, { trip_id: "goa" });
    const list = maybe(goa, [ticket, lunch, rent, other, lost, early, mine], [goa, party]);
    expect(list).toEqual([ticket, lunch, rent, lost, mine]);
    expect(likely(goa, list)).toEqual([lunch.id, lost.id, mine.id]);
  });
  it("answers what a trip cost", () => {
    const rows = { expenses: [row(TODAY, 500, { trip_id: "goa" })], income: [], bills: [], subscriptions: [], goals: [], creditcards: [], emergency: [], accounts: [], shares: [], trips: [goa] };
    const ask = (text) => reply(text, { rows, budget: { total: 0, limits: {} }, today: TODAY });
    expect(ask("how much did the goa trip cost")).toMatchObject({ values: { name: "Goa trip", amount: 500, left: 9500 }, to: "/trips" });
    expect(ask("how much did i spend in goa?")).toMatchObject({ values: { amount: 500 } });
    expect(ask("how much did i spend on food").to).toBeUndefined();
  });
});

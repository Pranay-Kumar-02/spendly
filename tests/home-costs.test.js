import { describe, expect, it } from "vitest";
import { calendar } from "../src/lib/calendar.js";
import { forecast } from "../src/lib/forecast.js";
import { cameOn, sheet, together, unpaid, withDay, withHelpers } from "../src/lib/helpers.js";
import { ending, yearAfter } from "../src/lib/renewals.js";
import { alerts, reminders, safeToSpend } from "../src/lib/summary.js";
import { services, usage } from "../src/lib/vehicles.js";

const none = { expenses: [], income: [], bills: [], creditcards: [], subscriptions: [], helpers: [], vehicles: [], renewals: [] };
const milk = { id: "m", name: "Milk", kind: "Milk", monthly: false, amount: 62, usual: 1.5, free_days: 0, start_date: "2026-11-01", days: {}, paid: {} };
const maid = { id: "w", name: "Maid", kind: "Maid", monthly: true, amount: 3000, usual: 1, free_days: 2, start_date: "2026-11-01", days: {}, paid: {} };

describe("milk, maid and more", () => {
  it("adds up what came, and leaves out the days without", () => {
    const h = { ...milk, days: { "2026-12-05": 0, "2026-12-06": 3 } };
    expect(sheet(h, "2026-12", "2026-12-10")).toMatchObject({ now: { came: 15, off: 1, amount: 930 }, full: { came: 46.5, amount: 2883 }, paid: null, over: false });
  });
  it("takes nothing off for the days off that were agreed, then a day's share for each", () => {
    const off = (...days) => sheet({ ...maid, days: Object.fromEntries(days.map((d) => [`2026-11-${d}`, 0])) }, "2026-11", "2026-12-02").full.amount;
    expect([off(), off("03", "04"), off("03", "04", "05"), off("03", "04", "05", "06")]).toEqual([3000, 3000, 2900, 2800]);
    expect(sheet({ ...maid, free_days: 0, days: { "2026-11-03": 0.5 } }, "2026-11", "2026-12-02").full).toMatchObject({ off: 0.5, amount: 2950 });
  });
  it("counts from the first day only", () => {
    expect(sheet({ ...maid, start_date: "2026-11-16" }, "2026-11", "2026-12-02").full.amount).toBe(1500);
    expect(sheet(milk, "2026-10", "2026-12-02")).toBe(null);
    expect(sheet({ ...milk, start_date: "2026-12-20" }, "2026-12", "2026-12-10").now.amount).toBe(0);
  });
  it("counts ironing, where every day is different", () => {
    const h = { ...milk, amount: 8, usual: 0, days: { "2026-12-02": 12, "2026-12-09": 7 } };
    expect(sheet(h, "2026-12", "2026-12-10").now).toEqual({ came: 19, off: 0, amount: 152 });
  });
  it("keeps only the days that were different", () => {
    const h = { ...milk, days: withDay(milk, "2026-12-05", 0) };
    expect([h.days, cameOn(h, "2026-12-05"), cameOn(h, "2026-12-06"), withDay(h, "2026-12-05", 1.5)]).toEqual([{ "2026-12-05": 0 }, 0, 1.5, {}]);
  });
  it("owes the months that are over until they are paid", () => {
    expect(unpaid(milk, "2027-01-02").map((x) => x.month)).toEqual(["2026-11", "2026-12"]);
    expect(unpaid({ ...milk, paid: { "2026-11": 2700 } }, "2027-01-02").map((x) => x.month)).toEqual(["2026-12"]);
    expect(together([milk, maid], "2026-12-10")).toEqual({ soFar: 930 + 968, whole: 2883 + 3000, owed: 2790 + 3000 });
  });
  it("puts what is owed among the bills, so the budget sets it aside", () => {
    const rows = withHelpers({ ...none, helpers: [milk] }, "2026-12-02");
    expect(rows.bills).toMatchObject([{ name: "Milk", amount: 2790, due_date: "2026-12-05", is_paid: false, to: "/helpers" }]);
    expect(safeToSpend({ budget: 10000, expenses: [], bills: rows.bills, today: "2026-12-02" }).due).toBe(2790);
    expect(alerts({ ...rows, budget: 0, cards: [], today: "2026-12-02" })).toMatchObject([{ kind: "bill", to: "/helpers", days: 3 }]);
    expect(reminders({ ...rows, cards: [] }, {}, new Date(2026, 11, 2, 12))).toMatchObject([{ name: "Milk", to: "/helpers", before: 0 }]);
    expect(withHelpers({ ...none, helpers: [{ ...milk, start_date: "2026-12-01" }] }, "2026-12-02").bills).toEqual([]);
  });
  it("counts a payment that is owed once in the forecast, although the same was paid in the months before", () => {
    const expenses = Array.from({ length: 80 }, (_, i) => ({ id: i, date: `2026-${i < 30 ? "09" : i < 60 ? "10" : "11"}-${String((i % 30) + 1).padStart(2, "0")}`, amount: 100, category: "Food", description: "Lunch" }));
    for (const m of ["09", "10", "11"]) expenses.push({ id: `p${m}`, date: `2026-${m}-04`, amount: 1860, category: "Groceries", description: "Milk" });
    const { coming } = forecast({ rows: withHelpers({ ...none, expenses, helpers: [milk] }, "2026-12-02"), today: "2026-12-02" });
    expect(coming.filter((x) => x.name === "Milk")).toHaveLength(1);
  });
});

describe("vehicles", () => {
  const car = { id: "c", name: "Car", kind: "Car", fuel: "Petrol", service_every: 10000, service_at: 20000 };
  const fill = (date, odometer, litres, amount, full_tank = true) => ({ vehicle_id: "c", date, odometer, litres, amount, full_tank });
  const rows = [fill("2026-11-01", 20500, 30, 3000), fill("2026-11-10", 20800, 10, 1000, false), fill("2026-11-20", 21100, 30, 3000)];
  it("measures from one full tank to the next, with what was filled in between", () => {
    const x = usage(car, rows, "2026-12-01");
    expect(x).toMatchObject({ mileage: 15, km: 21100, service: 8900, year: 7000, month: 0, drop: null });
    expect(x.legs).toHaveLength(1);
    expect(x.perKm).toBeCloseTo(4000 / 600);
  });
  it("says nothing before there are two full tanks", () => expect(usage(car, rows.slice(0, 2), "2026-12-01")).toMatchObject({ mileage: null, perKm: null, latest: null }));
  it("does not depend on the order in which the fills were entered", () => expect(usage(car, [rows[2], rows[0], rows[1]], "2026-12-01").mileage).toBe(15));
  it("notices a tank that is far worse than the ones before", () => {
    const list = [20000, 20450, 20900, 21350, 21650].map((km, i) => fill(`2026-11-0${i + 1}`, km, 30, 3000));
    expect(usage(car, list, "2026-12-01").drop).toBe(33);
    expect(usage(car, list.slice(0, 4), "2026-12-01").drop).toBe(null);
  });
  it("counts other costs in the year, but not in the price of a kilometre", () => {
    const x = usage(car, [...rows, { vehicle_id: "c", date: "2026-11-25", amount: 5000 }, { vehicle_id: "other", date: "2026-11-25", amount: 9 }, { date: "2026-11-25", amount: 9 }], "2026-12-01");
    expect([x.year, Math.round(x.perKm * 100) / 100]).toEqual([12000, 6.67]);
  });
  it("announces a service that is close, and one that is late", () => {
    const at = (odometer) => services([car], [fill("2026-11-01", odometer, 30, 3000)], "2026-12-01");
    expect([at(29000), at(29700), at(30200)]).toEqual([[], [{ id: "c", name: "Car", left: 300 }], [{ id: "c", name: "Car", left: -200 }]]);
    expect(services([{ ...car, service_every: 0 }], [], "2026-12-01")).toEqual([]);
  });
});

describe("renewals", () => {
  const r = (kind, end_date) => ({ id: kind, name: kind, kind, end_date, amount: 0 });
  it("shows them a month before, the most urgent first, and forgets an old warranty", () => {
    expect(ending([r("Insurance", "2026-12-20"), r("Passport", "2027-06-01"), r("Warranty", "2026-11-30"), r("Pollution certificate", "2026-11-30")], "2026-12-01").map((x) => [x.kind, x.left])).toEqual([["Pollution certificate", -1], ["Insurance", 19]]);
  });
  it("reminds a month, a week and a day before", () => {
    const list = reminders({ bills: [], subscriptions: [], cards: [], renewals: [r("Insurance", "2027-02-15")] }, {}, new Date(2026, 11, 1));
    expect(list.map((x) => [x.before, x.at.getMonth() + 1, x.at.getDate(), x.ends])).toEqual([[30, 1, 16, true], [7, 2, 8, true], [1, 2, 14, true]]);
  });
  it("goes on for a year", () => expect([yearAfter("2026-12-31"), yearAfter("2028-02-29")]).toEqual(["2027-12-31", "2029-02-28"]));
});

describe("the money calendar", () => {
  const rows = { ...none,
    expenses: [{ date: "2026-12-05", amount: 100.1 }, { date: "2026-12-05", amount: 0.2 }, { date: "2026-11-30", amount: 7 }, { date: null, amount: 9 }], income: [{ date: "2026-12-01", amount: 500 }],
    bills: [{ id: "b", name: "Water", amount: 420, due_date: "2026-12-20" }, { id: "p", name: "Paid", amount: 1, due_date: "2026-12-20", is_paid: true }],
    creditcards: [{ id: "k", card_name: "Card", due_amount: 0, due_date: "2026-12-21" }],
    subscriptions: [{ id: "s", name: "Music", amount: 119, cycle: "Weekly", next_date: "2026-12-10" }, { id: "g", name: "Gym", amount: 900, cycle: "Monthly", next_date: "2026-12-31", billing_day: 31 }],
    renewals: [{ id: "r", name: "Insurance", end_date: "2026-12-24" }] };
  const due = (list) => list.flatMap((d) => d.due.map((x) => [+d.date.slice(8), x.name]));
  it("knows every day of the month", () => {
    const list = calendar(rows, "2026-12", "2026-12-08");
    expect(list).toHaveLength(31);
    expect([list[4].spent, list[0].earned]).toEqual([100.3, 500]);
    expect(due(list)).toEqual([[10, "Music"], [17, "Music"], [20, "Water"], [24, "Music"], [24, "Insurance"], [31, "Music"], [31, "Gym"]]);
  });
  it("looks ahead to the payments of a later month", () => expect(due(calendar(rows, "2027-02", "2026-12-08"))).toEqual([[4, "Music"], [11, "Music"], [18, "Music"], [25, "Music"], [28, "Gym"]]));
});

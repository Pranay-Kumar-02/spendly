import { afterEach, describe, expect, it, vi } from "vitest";
import { addDays, addMonths, daysBetween, nextDue, showDay, startOfWeek, toDay, today } from "../src/lib/dates.js";

process.env.TZ = "Asia/Kolkata";
afterEach(() => vi.useRealTimers());

describe("days", () => {
  it("knows the day in India just after midnight", () => {
    vi.useFakeTimers({ now: new Date("2026-12-25T20:30:00Z") }); // 02:00 on the 26th in India
    expect(today()).toBe("2026-12-26");
  });
  it("reads the ways the first version stored a day", () => {
    expect(toDay("2026-12-25")).toBe("2026-12-25");
    expect(toDay("2026-12-25T00:00:00+00:00")).toBe("2026-12-25");
    expect(toDay("2026-12-25T20:30:00.123Z")).toBe("2026-12-26");
    expect(toDay("nonsense")).toBeNull();
    expect(toDay(null)).toBeNull();
  });
  it("counts", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addMonths("2026-01", -1)).toBe("2025-12");
    expect(daysBetween("2026-12-25", "2027-01-01")).toBe(7);
    expect(startOfWeek("2026-12-27")).toBe("2026-12-21"); // Sunday belongs to the week that began on Monday
    expect(showDay("2026-12-25")).toBe("25 Dec 2026");
  });
});

describe("the next payment day", () => {
  it.each([
    ["2027-01-31", "Monthly", 31, "2027-02-28"], ["2027-02-28", "Monthly", 31, "2027-03-31"],
    ["2028-02-29", "Yearly", 29, "2029-02-28"], ["2026-12-15", "Monthly", 15, "2027-01-15"],
    ["2026-11-30", "Quarterly", 30, "2027-02-28"], ["2026-12-28", "Weekly", 28, "2027-01-04"],
  ])("%s %s → %s", (day, cycle, billing, next) => expect(nextDue(day, cycle, billing)).toBe(next));
});

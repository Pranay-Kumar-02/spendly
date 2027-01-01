import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { USES, firstBudget, homeFor, isEmpty, usesOf } from "../src/lib/welcome.js";

describe("the welcome guide", () => {
  it("only knows parts of Home and pages that exist", () => {
    const parts = [...readFileSync("src/ui/Mine.jsx", "utf8").split("const PARTS")[1].split("const MOST")[0].matchAll(/\["(\w+)", "/g)].map((x) => x[1]);
    const pages = [...readFileSync("src/routes.jsx", "utf8").matchAll(/"(\/[a-z]*)": \(\)/g)].map((x) => x[1]);
    for (const [, , , tied, links] of USES) {
      for (const x of tied) expect(parts).toContain(x);
      for (const x of links) expect(pages).toContain(x);
      expect(links.length).toBeGreaterThan(0);
    }
  });
  it("hides what was not chosen and puts the chosen pages on Home", () => {
    const home = homeFor(["bills", "goals"]);
    expect(home.hidden.sort()).toEqual(["accounts", "helpers", "shopping", "trip"]);
    expect(home.favourites).toEqual(["/bills", "/subscriptions", "/goals"]);
  });
  it("keeps a part that two uses share while one of them is chosen", () => {
    expect(homeFor(["cards"]).hidden).not.toContain("upcoming");
    expect(homeFor(["cards"]).hidden).toContain("forecast");
  });
  it("leaves everything as it is when nothing is chosen", () => {
    const own = { hidden: ["tip"], favourites: ["/tax"] };
    expect(homeFor([], own)).toEqual(own);
  });
  it("keeps other own choices, and can be done again with other answers", () => {
    const first = homeFor(["trips"], { hidden: ["tip"], favourites: ["/tax"] });
    expect(first.favourites).toEqual(["/tax", "/trips"]);
    expect(usesOf(first.favourites)).toEqual(["trips"]);
    const second = homeFor(["shopping"], first);
    expect(second.hidden).toContain("tip");
    expect(second.hidden).toContain("trip");
    expect(second.hidden).not.toContain("shopping");
    expect(second.favourites).toEqual(["/tax", "/shopping"]);
  });
  it("never chooses more pages than fit", () => {
    expect(homeFor(USES.map(([id]) => id)).favourites).toHaveLength(8);
  });
  it("suggests a budget that leaves at least a fifth, in even amounts", () => {
    expect([0, -5, 50000, 62345, 9999, 750].map(firstBudget)).toEqual([0, 0, 40000, 49500, 7900, 600]);
    for (const income of [3, 999, 1000, 9999, 10000, 123456]) expect(firstBudget(income)).toBeLessThanOrEqual(income * 0.8);
  });
  it("knows an account without entries", () => {
    const none = { rows: { expenses: [], income: [] }, budget: { total: 0, limits: {} } };
    expect(isEmpty(none)).toBe(true);
    expect(isEmpty({ ...none, rows: { ...none.rows, income: [{}] } })).toBe(false);
    expect(isEmpty({ ...none, budget: { total: 1, limits: {} } })).toBe(false);
    expect(isEmpty({ ...none, budget: { total: 0, limits: { Food: 5 } } })).toBe(false);
  });
});

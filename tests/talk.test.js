// The category model as it is shipped: how often it is right, how fast it is, and what it learns.
import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import model from "../src/ai/model.json";
import { BUCKETS, sound } from "../src/ai/features.js";
import { SURE, learn, makeSorter, understand } from "../src/ai/talk.js";
import { CATEGORIES, INCOME_TYPES } from "../src/lib/summary.js";
import { score } from "../dev/ai/score.js";

const sort = makeSorter(model);
const today = "2026-12-25";
const say = (text, rows = {}) => understand(text, { today, sort, lesson: learn(rows) });
const row = (description, category, created_at = "2026-12-01T10:00:00Z") => ({ description, category, created_at });

describe("the model", () => {
  it("knows exactly the categories of the app", () => {
    expect([...model.labels].sort()).toEqual([...CATEGORIES, ...INCOME_TYPES.map((x) => `+${x}`)].sort());
    expect(atob(model.weights).length).toBe(BUCKETS * model.labels.length);
  });
  it.each(["tests/data/talk-test.txt", "tests/data/talk-test-hard.txt"])("is right in at least 90 of 100 entries in every language: %s", (file) => {
    for (const [lang, s] of Object.entries(score(file, sort).by)) {
      expect(s.right / s.entries, lang).toBeGreaterThanOrEqual(0.9);
      expect(s.money, lang).toBe(s.sentences);
    }
  });
  it("is small and fast", () => {
    expect(gzipSync(readFileSync("src/ai/model.json")).length).toBeLessThan(400 * 1024);
    say("chai 20");
    const start = performance.now();
    for (let i = 0; i < 200; i++) say("kal office se ghar uber 240, friends ke saath dinner 890 aur doodh 60");
    expect((performance.now() - start) / 200).toBeLessThan(10);
  });
  it("hears the same word in different spellings and scripts", () => {
    expect(new Set(["aata", "atta", "आटा"].map(sound)).size).toBe(1);
    expect(sound("బిర్యానీ")).toBe(sound("biryani"));
  });
  it("says when it is not sure, and offers other ideas", () => {
    const [known, unknown] = say("petrol 500, zorblax 300");
    expect(known).toMatchObject({ label: "Transport", sure: true, ideas: [] });
    expect(unknown.sure).toBe(false);
    expect(unknown.ideas.length).toBeGreaterThan(0);
    expect(unknown.ideas).not.toContain(unknown.label);
    expect(unknown.ideas.every((x) => x.startsWith("+") === unknown.label.startsWith("+"))).toBe(true);
    expect(say("500")[0]).toMatchObject({ amount: 500, label: "Other", sure: false, ideas: [] });
    expect(SURE).toBeGreaterThan(0.5);
  });
});

describe("learning from saved entries", () => {
  it("one correction is enough, also with other words around it", () => {
    expect(say("ramesh 500")[0].label).toBe("Other");
    const rows = { expenses: [row("Ramesh", "Rent")] };
    for (const text of ["ramesh 500", "ramesh ko 500 diya", "paid 500 to Ramesh", "రమేష్ 500"]) expect(say(text, rows)[0], text).toMatchObject({ label: "Rent", sure: true, learned: true });
  });
  it("the newest entry decides, whatever the order of the list", () => {
    const old = row("Ramesh", "Food", "2026-01-01T00:00:00Z");
    const latest = row("Ramesh", "Rent", "2026-12-01T00:00:00Z");
    expect(say("ramesh 500", { expenses: [old, latest] })[0].label).toBe("Rent");
    expect(say("ramesh 500", { expenses: [latest, old] })[0].label).toBe("Rent");
  });
  it("a name is known again inside a longer sentence", () => {
    expect(say("ramesh december 500", { expenses: [row("Ramesh november", "Rent")] })[0].label).toBe("Rent");
  });
  it("does not carry one lesson over to things the model knows", () => {
    const rows = { expenses: [row("Doctor fees", "Health"), row("Ramesh", "Rent")] };
    expect(say("school fees 5000", rows)[0].label).toBe("Education");
    expect(say("suresh ko diya 500", rows)[0].label).toBe("Other");
    expect(say("ramesh ke saath petrol 500", rows)[0].label).toBe("Transport");
  });
  it("keeps income and expenses apart", () => {
    const rows = { expenses: [row("Nani", "Rent")] };
    expect(say("nani ne 1000 bheje", rows)[0].label).toBe("+Other");
    expect(say("nani ko 1000 bheje", rows)[0].label).toBe("Rent");
  });
  it("keeps categories from older versions, and ignores rows without words", () => {
    expect(say("zumba 500", { expenses: [row("Zumba", "Sports")] })[0].label).toBe("Sports");
    expect(() => learn({ expenses: [row("", "Food"), row(null, "Food"), row("500", "Food"), {}], income: [] })).not.toThrow();
  });
  it("stays fast with years of entries", () => {
    const expenses = Array.from({ length: 5000 }, (_, i) => row(`Shop number ${i} thing${i % 700}`, "Shopping"));
    const start = performance.now();
    learn({ expenses });
    expect(performance.now() - start).toBeLessThan(400);
  });
});

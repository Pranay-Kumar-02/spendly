import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { load, reading, wanted } from "../dev/ai/score-questions.js";
import { asks } from "../src/ai/ask.js";
import { read } from "../src/ai/read.js";
import { reply } from "../src/ai/reply.js";
import { makeSorter } from "../src/ai/sort.js";

const TODAY = "2026-12-28";
const files = ["questions", "questions-new", "questions-hard", "questions-last"].map((f) => `tests/data/${f}.txt`);

describe("reading a question", () => {
  it.each(files)("reads every question of %s", (file) => {
    const list = load(file);
    expect(list.length).toBeGreaterThan(40);
    expect(list.filter((x) => reading(x.question, !x.what) !== wanted(x)).map((x) => `${x.question}: ${reading(x.question)}`)).toEqual([]);
  });
  it("never takes an entry for a question", () => {
    const texts = ["dev/ai/tune.txt", "dev/ai/tune-hard.txt", "tests/data/talk-test.txt", "tests/data/talk-test-hard.txt"].flatMap((f) => readFileSync(f, "utf8").split("\n")).map((l) => l.split("|")[0].trim()).filter((x) => x && !x.startsWith("#"));
    expect(texts.length).toBeGreaterThan(400);
    expect(texts.filter((x) => asks(x, read(x, TODAY).length > 0))).toEqual([]);
    expect(asks("chai 20?", true)).toBe(false);
    expect(asks("kya main 15000 ka phone kharid sakta hoon", true)).toBe(true);
  });
  it("survives anything", () => {
    for (const x of ["", "?", "???", "31 february?", "how much on 31/02", "0/0", "last 0 days", "last 999 months how much", "how much ".repeat(80), "\u200d", "🙂 how much?", "between 10 and 5 december how much"]) expect(() => reply(x, { rows: none, budget: { total: 0 }, today: TODAY })).not.toThrow();
  });
});

const none = { expenses: [], income: [], goals: [], bills: [], creditcards: [], subscriptions: [], emergency: [], accounts: [], shares: [] };
describe("the answers", () => {
  let rows, sort;
  const say = (question, more = {}) => reply(question, { rows, budget: { total: 10000 }, today: TODAY, sort, ...more });
  beforeAll(() => {
    sort = makeSorter(JSON.parse(readFileSync("src/ai/model.json", "utf8")));
    let id = 0;
    const out = (date, amount, category, description) => ({ id: ++id, date, amount, category, description });
    rows = {
      ...none,
      expenses: [out("2026-12-05", 340.5, "Food", "Swiggy"), out("2026-11-10", 200, "Food", "Swiggy dinner"), out("2026-11-20", 99.5, "Food", "swiggy"), out("2026-12-27", 1500, "Shopping", "Big Bazaar"), out("2026-10-02", 900, "Transport", "Petrol"), out("2026-12-20", 700, "Transport", "Petrol"), out("2026-12-30", 5000, "Rent", "Rent"), out("2026-06-01", 60, "Food", "")],
      income: [{ id: "i1", date: "2026-12-01", amount: 30000, type: "Salary", description: "" }, { id: "i2", date: "2026-11-01", amount: 28000, type: "Salary", description: "ACME" }],
      accounts: [{ id: "a", name: "Bank", kind: "Bank", balance: 1000, balance_at: "2026-12-01T00:00:00Z", tail: null }],
      shares: [{ id: "s", person: "Ravi Kumar", amount: 300, owed_to_me: true, settled: false }, { id: "t", person: "Meena", amount: 120, owed_to_me: false, settled: false }],
      bills: [{ id: "b", name: "Current", amount: 800, due_date: "2027-01-02", is_paid: false }],
      subscriptions: [{ id: "n", name: "Netflix", amount: 199, cycle: "Monthly" }],
    };
  });
  it("adds up what was asked, for the days that were asked", () => {
    expect(say("How much did I spend on Swiggy last month?")).toMatchObject({ values: { amount: 299.5, name: "swiggy" }, days: { from: "2026-11-01", to: "2026-11-30" }, count: 2 });
    expect(say("pichle mahine swiggy pe kitna kharch hua")).toMatchObject({ values: { amount: 299.5 } });
    expect(say("గత నెల స్విగ్గీకి ఎంత ఖర్చు అయింది?")).toMatchObject({ values: { amount: 299.5 } });
    expect(say("how much on food this month")).toMatchObject({ own: "Food", values: { amount: 340.5 } });
    expect(say("how much did I earn this year")).toMatchObject({ values: { amount: 58000 } });
    expect(say("what was my salary in November?")).toMatchObject({ own: "Salary", values: { amount: 28000 } });
  });
  it("leaves out what lies ahead", () => expect(say("how much did I spend this month").values.amount).toBe(2540.5));
  it("finds a name of two words as a whole", () => expect(say("how much did I spend at Big Bazaar")).toMatchObject({ values: { amount: 1500 }, count: 1 }));
  it("compares the same number of days", () => {
    expect(say("did I spend more on food than last month?")).toMatchObject({ own: "Food", values: { amount: 41 }, sums: [{ amount: 340.5, days: { to: TODAY } }, { amount: 299.5, days: { from: "2026-11-01", to: "2026-11-28" } }] });
  });
  it("answers the other kinds of question", () => {
    expect(say("what was my biggest expense this month?")).toMatchObject({ values: { name: "Big Bazaar", amount: 1500 } });
    expect(say("how many times did I order from swiggy")).toMatchObject({ values: { count: 3, amount: 640 } });
    expect(say("when did I last buy petrol")).toMatchObject({ values: { day: "2026-12-20", amount: 700 } });
    expect(say("where did most of my money go?")).toMatchObject({ own: "Shopping", values: { percent: 59 } });
    expect(say("how much am I saving this month?")).toMatchObject({ values: { income: 30000, spent: 2540.5, left: 27459.5 } });
    expect(say("average spending per day this month").values.amount).toBe(91);
    expect(say("how much money do I have")).toMatchObject({ values: { amount: 1000 }, to: "/accounts" });
    expect(say("how much does Ravi owe me")).toMatchObject({ text: "{name} owes you {amount}.", values: { name: "Ravi Kumar", amount: 300 } });
    expect(say("how much do I owe Meena")).toMatchObject({ text: "You owe {name} {amount}.", values: { amount: 120 } });
    expect(say("which bills are due")).toMatchObject({ values: { count: 1, amount: 800 } });
    expect(say("what do my subscriptions cost")).toMatchObject({ values: { count: 1, amount: 199 } });
    expect(say("how much of my budget is left")).toMatchObject({ values: { left: 2459.5, budget: 10000 } }); // the rent on the 30th is planned already
    expect(say("can I afford a phone for 500").afford.price).toBe(500);
  });
  it("says so when an entry has another name, and names the category instead", () => {
    expect(say("how much did I spend on diesel in december")).toMatchObject({ text: "No entry is called “{word}”. For {name} it was {amount}.", own: "Transport", values: { word: "diesel", amount: 700 } });
    expect(say("how much on qwrtzp")).toMatchObject({ text: "No entry is called “{name}”." });
  });
  it("does not answer what has nothing to do with money", () => {
    for (const x of ["what is the weather today", "who is the prime minister", "tell me a joke", "how old am I", "what is love"]) expect(say(x).unclear, x).toBe(true);
  });
  it("says that nothing is there instead of a zero", () => {
    expect(reply("how much did I spend this month", { rows: none, budget: { total: 0 }, today: TODAY, sort }).text).toBe("Nothing is recorded for this time.");
    expect(reply("how much money do I have", { rows: none, budget: { total: 0 }, today: TODAY, sort }).to).toBe("/accounts");
  });
});

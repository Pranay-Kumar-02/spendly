import { describe, expect, it } from "vitest";
import { people, settles, splitUp, standing } from "../src/lib/shares.js";

describe("splitting a bill", () => {
  it("reads names, some with an amount", () => {
    expect(people("Ravi 500, Asha,  me , ravi; Meena Devi ₹1,250.50")).toEqual([{ person: "Ravi", amount: 500 }, { person: "Asha", amount: null }, { person: "Meena Devi", amount: 1250.5 }]);
    expect(people(" , ")).toEqual([]);
    expect(people("رافي 500، آشا").map((x) => x.amount)).toEqual([500, null]);
  });
  it("gives everybody the same and loses no paisa", () => {
    expect(splitUp(1000, "Ravi, Asha")).toEqual({ mine: 333.34, others: [{ person: "Ravi", amount: 333.33 }, { person: "Asha", amount: 333.33 }], fits: true });
    for (const amount of [0.05, 10, 99.99, 1234.57]) for (const names of ["A", "A,B,C", "A,B,C,D,E,F"]) {
      const { mine, others } = splitUp(amount, names);
      expect(Math.round((mine + others.reduce((s, x) => s + x.amount, 0)) * 100)).toBe(Math.round(amount * 100));
    }
  });
  it("takes fixed amounts off first", () => expect(splitUp(1200, "Ravi 500, Asha")).toMatchObject({ mine: 350, others: [{ amount: 500 }, { amount: 350 }], fits: true }));
  it("says when nothing would be left", () => {
    expect(splitUp(500, "Ravi 500").fits).toBe(false);
    expect(splitUp(500, "Ravi 600, Asha").fits).toBe(false);
    expect(splitUp(500, "")).toBeNull();
    expect(splitUp(null, "Ravi")).toBeNull();
  });
});

const share = (id, person, amount, more) => ({ id, person, amount, owed_to_me: true, settled: false, ...more });
describe("who owes what", () => {
  it("adds up both directions for each person and leaves out what is settled", () => {
    const { list, owed, owe } = standing([share("1", "Ravi", 300), share("2", "ravi ", 100, { owed_to_me: false }), share("3", "Asha", 50, { owed_to_me: false }), share("4", "Asha", 900, { settled: true })]);
    expect(list.map((x) => [x.person, x.net, x.rows.length])).toEqual([["Ravi", 200, 2], ["Asha", -50, 1]]);
    expect([owed, owe]).toEqual([200, 50]);
  });
  it("knows what is still open after a part was paid back", () => {
    const open = [share("1", "Ravi", 500), share("2", "Ravi", 200, { owed_to_me: false, note: "Part payment" })];
    expect(standing(open)).toMatchObject({ owed: 300, owe: 0 });
    const from = (amount) => settles({ description: "Ravi Kumar", amount, income: true }, open);
    expect(from(300)).toEqual(["1", "2"]);
    expect(from(500)).toBeNull();
  });
  it("finds the shares that a payment settles", () => {
    const open = [share("1", "Ravi", 300), share("2", "Ravi", 200), share("3", "Asha", 50, { owed_to_me: false })];
    const from = (description, amount, income = true) => settles({ description, amount, income }, open);
    expect(from("RAVI KUMAR", 200)).toEqual(["2"]);
    expect(from("Ravi Kumar", 500)).toEqual(["1", "2"]);
    expect(from("Asha", 50, false)).toEqual(["3"]);
    expect(from("Ravi Kumar", 250)).toBeNull(); // another amount
    expect(from("Ravindra", 200)).toBeNull(); // another person
    expect(from("Asha", 50)).toBeNull(); // the other direction
    expect(from("", 200)).toBeNull();
    expect(settles({ description: "Ravi", amount: 200, income: true }, open, new Set(["2"]))).toBeNull();
  });
});

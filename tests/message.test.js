import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import model from "../src/ai/model.json";
import { readMessages } from "../src/ai/message.js";
import { learn, makeSorter, understandMessages } from "../src/ai/talk.js";
import { score } from "../dev/ai/score-messages.js";

const today = "2026-12-26";
const sort = makeSorter(model);
const swiggy = "Rs.340.00 debited from A/c XX1234 on 24-12-26 to SWIGGY via UPI Ref 635912345678";
const read = (text) => readMessages(text, today);

describe("bank messages", () => {
  it.each(["tests/data/messages.txt", "tests/data/messages-new.txt"])("reads every payment and leaves the rest alone: %s", (file) => {
    const s = score(file, sort);
    expect([s.amount, s.direction, s.day, s.name, s.left]).toEqual([s.payments, s.payments, s.payments, s.payments, s.others]);
    expect(s.category / s.payments).toBeGreaterThan(0.8);
  });
  it.each(["tests/data/messages-third.txt", "tests/data/messages-fourth.txt"])("offers no wrong amount: %s", (file) => {
    const s = score(file, sort);
    expect([s.amount, s.direction, s.day, s.left, s.misread]).toEqual([s.payments, s.payments, s.payments, s.others, 0]);
    expect(s.name / s.payments).toBeGreaterThan(0.85);
  });
  it("asks to check the amount when a message has several", () => {
    expect(read("Your FD of Rs 50,000 has matured and Rs 53,400 is credited to A/c XX1234").entries).toMatchObject([{ amount: 53400, doubt: true }]);
    expect(read(swiggy).entries).toMatchObject([{ doubt: false }]);
  });
  it("never takes ordinary sentences for a message", () => {
    for (const file of ["tests/data/talk-test.txt", "tests/data/talk-test-hard.txt"])
      for (const line of readFileSync(file, "utf8").split(/\r?\n/)) if (line.split(" | ").length > 2) expect(read(line.split(" | ")[1]), line).toBeNull();
    for (const text of ["", "paid rs 500 for the card", "chai 20 upi", "bank 300"]) expect(read(text), text).toBeNull();
  });
  it("reads several at once, and one that is broken over lines", () => {
    expect(read(`${swiggy}\n\n${swiggy.replace("340", "99").replace("SWIGGY", "UBER")}\n123456 is your OTP for txn of Rs 999.00 on card XX4321`)).toMatchObject({ entries: [{ amount: 340 }, { amount: 99, description: "Uber" }], skipped: ["otp"] });
    expect(read("Sent Rs.500.00\nFrom HDFC Bank A/C *1234\nTo RAMESH KUMAR\nOn 25/12/26\nRef 635911112222").entries).toMatchObject([{ amount: 500, description: "Ramesh Kumar", date: "2026-12-25" }]);
  });
  it("takes the amount that moved, not the balance, and no day in the future", () => {
    expect(read("Avl Bal Rs 9,999.00. A/c XX1234 debited by Rs 12.50 on 24-12-26 to MILK").entries).toMatchObject([{ amount: 12.5 }]);
    expect(read(swiggy.replace("24-12-26", "24-12-27")).entries[0].date).toBe(today);
    expect(readMessages(swiggy.replace("24-12-26", "30-12"), "2027-01-02").entries[0].date).toBe("2026-12-30");
  });
  it("uses what the person taught", () => {
    const text = swiggy.replace("SWIGGY", "RAMESH KUMAR");
    expect(understandMessages(text, { today, sort }).entries[0]).toMatchObject({ label: "Other", sure: false });
    const lesson = learn({ expenses: [{ description: "Ramesh Kumar", category: "Rent", created_at: "2026-12-01" }] });
    expect(understandMessages(text, { today, sort, lesson }).entries[0]).toMatchObject({ label: "Rent", sure: true });
  });
  it("stays quick with a very long text", () => {
    const start = performance.now();
    for (const text of [swiggy.repeat(40), `Rs 5 A/c XX123 to ${"a ".repeat(2000)}`, "Rs 1 ".repeat(800), `XX1234 debited Rs 5 ${"UPI/".repeat(900)}`]) read(text.slice(0, 4000));
    expect(performance.now() - start).toBeLessThan(2000); // about 200 alone; a runaway pattern takes far longer
  });
});

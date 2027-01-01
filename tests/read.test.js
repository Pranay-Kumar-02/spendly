// Amounts and days are read by rules. A wrong amount is the worst mistake this app can make.
import { describe, expect, it } from "vitest";
import { read } from "../src/ai/read.js";
import { load } from "../dev/ai/sentences.js";

const DAY = "2026-12-25"; // a Friday
const short = (text, day = DAY) => read(text, day).map((e) => `${e.amount} ${e.description}${e.date === day ? "" : ` ${e.date}`}`.trim());

describe("amounts", () => {
  it.each([
    ["chai 20, auto 150, kal Swiggy 340", ["20 Chai", "150 Auto", "340 Swiggy 2026-12-24"]],
    ["60 auto 25 chai", ["60 Auto", "25 Chai"]],
    ["petrol 300 and parking 20", ["300 Petrol", "20 Parking"]],
    ["bread and butter 45", ["45 Bread and butter"]],
    ["chai, samosa, 40", ["40 Chai samosa"]],
    ["500", ["500"]],
    ["₹500 rent", ["500 Rent"]], ["Rs.500 rent", ["500 Rent"]], ["rs500 rent", ["500 Rent"]], ["rent 500/-", ["500 Rent"]], ["rent 500rs", ["500 Rent"]], ["INR 500 rent", ["500 Rent"]],
    ["rent 12k", ["12000 Rent"]], ["car 1.5 lakh", ["150000 Car"]], ["flat 1.2cr", ["12000000 Flat"]], ["gold 1,23,456.50", ["123456.5 Gold"]],
    ["दूध २९", ["29 दूध"]], ["పాలు ౬౦", ["60 పాలు"]],
  ])("%s", (text, want) => expect(short(text)).toEqual(want));

  it.each([
    ["do sau pachas ka petrol", 250], ["dedh sau ki chai", 150], ["dhai hazaar", 2500], ["saadhe teen sau", 350], ["pachees hazaar", 25000], ["ek lakh bees hazaar", 120000],
    ["noota yabhai", 150], ["rendu vela aidu vandalu", 2500], ["vandha rupayalu", 100], ["iravai aidu", 25], ["two hundred and fifty", 250], ["twelve thousand five hundred", 12500],
    ["साढ़े चार हज़ार", 4500], ["ఐదు వందల", 500], ["पाँच सौ", 500],
  ])("%s is %d", (text, want) => expect(read(text, DAY).map((e) => e.amount)).toEqual([want]));

  it.each([
    ["2 coffees 380", [380]], ["two coffees and a muffin 540", [540]], ["3 idli 60 2 vada 40", [60, 40]], ["paid 200 for 2 tickets", [200]], ["5 kg onions 200", [200]], ["rice 25 kg 1450", [1450]],
    ["iphone 15 70000", [70000]], ["iphone 15 cover ₹300", [300]], ["room 204 rent 5000", [5000]], ["4g recharge 299", [299]], ["show at 7:30 400", [400]], ["sent 500 to 9876543210", [500]], ["50% off shoes 900", [900]],
    ["nenu ninna cinema ki vella 350", [350]], ["paddy 4000", [4000]], ["do coffee 90", [90]], ["the lunch 90", [90]],
  ])("numbers that are not money are left out: %s", (text, want) => expect(read(text, DAY).map((e) => e.amount)).toEqual(want));

  it.each(["", "   ", "chai", "chai 0", "chai free", ",,,", "vella", "99999999999999999999", null, undefined])("without an amount there is no entry: %s", (text) => expect(read(text, DAY)).toEqual([]));

  it("never makes up an amount: without number words, every amount is written in the text", () => {
    let seed = 7;
    const next = (n) => (seed = (seed * 48271) % 2147483647) % n;
    const bits = ["chai", "auto", "and", ",", "kal", "for", "2", "20", "150", "kg", "₹", "rs", "to", "ka", "12", "dec", ".", "5", "1,200", "on", "monday", "-", "x", "ki", "3rd", "room", "99.50", "/", "%", "\n"];
    for (let i = 0; i < 4000; i++) {
      const text = Array.from({ length: 1 + next(12) }, () => bits[next(bits.length)]).join(next(4) ? " " : "");
      const digits = text.replace(/,(?=\d)/g, "");
      for (const e of read(text, DAY)) {
        expect(digits, text).toContain(String(e.amount).replace(/\.0$/, ""));
        expect(e.date <= DAY && /^\d{4}-\d{2}-\d{2}$/.test(e.date), text).toBe(true);
      }
    }
  });
  it("stays quick with a very long text", () => {
    const start = performance.now();
    read("chai 20 and auto 30, ".repeat(5000), DAY);
    read("a".repeat(100000), DAY);
    read("1,".repeat(50000), DAY);
    expect(performance.now() - start).toBeLessThan(2000); // about 200 alone; a runaway pattern takes far longer
  });
});

describe("days", () => {
  it.each([
    ["yesterday", "2026-12-24"], ["kal", "2026-12-24"], ["parso", "2026-12-23"], ["day before yesterday", "2026-12-23"], ["ninna", "2026-12-24"], ["monna", "2026-12-23"], ["నిన్న", "2026-12-24"], ["परसों", "2026-12-23"], ["last night", "2026-12-24"],
    ["3 days ago", "2026-12-22"], ["do din pehle", "2026-12-23"], ["monday", "2026-12-21"], ["friday", DAY], ["last friday", "2026-12-18"], ["somvar ko", "2026-12-21"],
    ["12 dec", "2026-12-12"], ["dec 12", "2026-12-12"], ["on 3rd", "2026-12-03"], ["on 28th", "2026-11-28"], ["12/12", "2026-12-12"], ["5/11/2026", "2026-11-05"], ["30 dec", "2025-12-30"], ["31 nov", DAY],
  ])("%s", (said, want) => expect(read(`${said} shoes 2000`, DAY)[0]).toMatchObject({ amount: 2000, date: want }));

  it("a day said first holds for all that follows, a day said later only for its part", () => {
    expect(read("kal chai 20, auto 30", DAY).map((e) => e.date)).toEqual(["2026-12-24", "2026-12-24"]);
    expect(read("chai 20, auto 30 kal", DAY).map((e) => e.date)).toEqual([DAY, "2026-12-24"]);
    expect(read("chai 20 auto 150 kal swiggy 340", DAY).map((e) => e.date)).toEqual([DAY, DAY, "2026-12-24"]);
    expect(read("kal chai 20 auto 150", DAY).map((e) => e.date)).toEqual(["2026-12-24", "2026-12-24"]);
    expect(read("chai 20, kal swiggy 340, ramesh 500", DAY).map((e) => e.date)).toEqual([DAY, "2026-12-24", DAY]);
    expect(read("chai 20, kal swiggy 340 dosa 60", DAY).map((e) => e.date)).toEqual([DAY, "2026-12-24", "2026-12-24"]);
    expect(read("parso chai 20, kal auto 30, dosa 60", DAY).map((e) => e.date)).toEqual(["2026-12-23", "2026-12-24", "2026-12-24"]);
    expect(read("yesterday chai 20, today auto 30", DAY).map((e) => e.date)).toEqual(["2026-12-24", DAY]);
  });
  it("works at the start of a year", () => {
    expect(read("kal chai 20", "2027-01-01")[0].date).toBe("2026-12-31");
    expect(read("28 dec chai 20", "2027-01-01")[0].date).toBe("2026-12-28");
    expect(read("feb 29 chai 20", "2028-03-01")[0].date).toBe("2028-02-29");
  });
});

describe("all the test sentences", () => {
  for (const file of ["tests/data/talk-test.txt", "tests/data/talk-test-hard.txt", "dev/ai/tune.txt", "dev/ai/tune-hard.txt"])
    it(file, () => { for (const { text, want } of load(file)) expect(read(text, DAY).map((e) => [e.amount, e.date]), text).toEqual(want.map((w) => [w.amount, w.date])); });
});

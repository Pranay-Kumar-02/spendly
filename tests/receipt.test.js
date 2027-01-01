import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { around, letters, rowsOf, strips } from "../src/ai/eyes.js";
import { numberIn, readReceipt } from "../src/ai/receipt.js";
import { makeSorter } from "../src/ai/sort.js";
import { understandBill } from "../src/ai/talk.js";

const TODAY = "2026-12-28";
const plain = (x) => x.toLowerCase().replace(/[^a-z0-9]/g, "");
// What the reader wrote down from made-up bills: 63 of kinds that the rules did not know, 20 of the others.
const bills = JSON.parse(readFileSync("tests/data/bills.json", "utf8")).map((b) => ({ ...b, rows: b.rows.map((r) => ({ ...r, text: r.parts.map((p) => p[0]).join("  "), parts: r.parts.map(([text, sure, left, right]) => ({ text, sure, left, right })) })) }));
/** Rows as the reader gives them, from plain lines. Two spaces separate the parts. */
const rows = (...lines) => lines.map((text, i) => ({ text, y: i * 30, height: 20, parts: text.split("  ").map((part) => ({ text: part, sure: 0.98, left: 0, right: 1 })) }));

describe("reading a bill", () => {
  it("finds amount, day and shop on the made-up bills, and warns when the amount is wrong", () => {
    const read = bills.map((b) => ({ b, got: readReceipt(b.rows, TODAY) }));
    expect(read.length).toBe(83);
    expect(read.filter(({ b, got }) => got.amount === b.total).length).toBeGreaterThanOrEqual(81);
    expect(read.filter(({ b, got }) => got.amount !== b.total && got.sure)).toEqual([]);
    expect(read.filter(({ b, got }) => got.date !== b.date)).toEqual([]);
    expect(read.filter(({ b, got }) => plain(got.shop) !== plain(b.shop))).toEqual([]);
  });
  it("never takes the sub total, a tax, the cash given or the change", () => {
    expect(readReceipt(rows("Cafe", "Tea  1  100.00", "Sub Total  100.00", "GST 5%  5.00", "TOTAL  105.00", "Cash Tendered  500.00", "Change  395.00"), TODAY)).toMatchObject({ amount: 105, sure: true, shop: "Cafe" });
    expect(readReceipt(rows("Cafe", "Total Items  3", "Total Savings  40.00", "Net Payable", "260.00"), TODAY)).toMatchObject({ amount: 260 });
  });
  it("says when it is not certain", () => {
    expect(readReceipt(rows("Shop", "340.00", "120.00"), TODAY)).toMatchObject({ amount: 340, sure: false, date: null });
    expect(readReceipt(rows("Shop", "Total  500.00", "Total  650.00"), TODAY)).toMatchObject({ sure: false });
    expect(readReceipt(rows("Paid to Zomato", "Total  7934.00"), TODAY)).toMatchObject({ shop: "Zomato", sure: false }); // a blurred ₹ looks like a 7
    expect(readReceipt(rows("Cafe", "Tea  934.00", "Total  7934.00"), TODAY)).toMatchObject({ amount: 934, sure: true });
    expect(readReceipt(rows("Hello there", "nothing here"), TODAY)).toMatchObject({ amount: null, sure: false });
    expect(readReceipt([], TODAY)).toEqual({ amount: null, sure: false, date: null, shop: "" });
  });
  it("reads amounts and days in all their forms", () => {
    expect(["1,499.00", "1.499.00", "1499,00", "1,20,000", "250", "12. 50"].map((x) => numberIn(x).value)).toEqual([1499, 1499, 1499, 120000, 250, 12.5]);
    const day = (text, today = TODAY) => readReceipt(rows("Shop", text), today).date;
    expect(["Date: 05/11/2026", "05-Nov-26", "Nov 5, 2026 8:30 PM", "5 November 2026", "2026-11-05", "05.11.2026", "Dt 05 N0v 2026"].map((x) => day(x))).toEqual(Array(7).fill("2026-11-05"));
    expect(day("Exp 05/11/2026")).toBeNull();
    expect(day("05/11/2027")).toBeNull(); // still to come
    expect(day("31/02/2026")).toBeNull();
    expect(day("22/03/202")).toBe("2026-03-22");
  });
  it("sorts the bill by its shop, else by the things on it", () => {
    const sort = makeSorter(JSON.parse(readFileSync("src/ai/model.json", "utf8")));
    expect(understandBill(rows("Apollo Pharmacy", "Total  80.00"), { today: TODAY, sort })).toMatchObject({ category: "Health", amount: 80, date: TODAY, found: false, description: "Apollo Pharmacy" });
    expect(understandBill([], { today: TODAY, sort })).toMatchObject({ amount: null, category: "Other" });
  });
});

describe("the picture code", () => {
  it("finds a tilted strip and its angle", () => {
    const [w, h] = [200, 100];
    const map = new Float32Array(w * h);
    for (let x = 30; x < 170; x++) for (let k = -5; k <= 5; k++) map[(Math.round(50 + (x - 100) * 0.1) + k) * w + x] = 0.9;
    const [box, ...more] = strips(map, w, h);
    expect(more).toEqual([]);
    expect(box.angle).toBeCloseTo(Math.atan(0.1), 1);
    expect([box.x, box.y].map(Math.round)).toEqual([100, 51]);
    expect(box.w).toBeGreaterThan(145);
    expect(strips(new Float32Array(100), 10, 10)).toEqual([]);
  });
  it("puts the width along the writing", () => expect(around([[0, 0], [10, 0], [10, 90], [0, 90]])).toMatchObject({ w: 10, h: 90, angle: 0 }));
  it("spells letters: doubles need a gap between them", () => {
    const line = [1, 1, 0, 1, 2, 2, 0].flatMap((best) => [0, 1, 2, 3].map((c) => (c === best ? 0.9 : 0.03)));
    expect(letters(line, 7, 4, ["a", "b"]).text).toBe("aab");
    expect(letters([1, 0, 0, 0], 1, 4, ["a", "b"])).toEqual({ text: "", sure: 0 });
  });
  it("puts parts of one line into one row, also when the paper is tilted", () => {
    const at = (text, x, y) => ({ text, sure: 1, x: x - y * 0.1, y: y + x * 0.1, w: 80, h: 20, angle: 0.1 });
    expect(rowsOf([at("5.00", 400, 0), at("Tea", 50, 0), at("Milk", 50, 30), at("7.00", 400, 30)]).map((r) => r.text)).toEqual(["Tea  5.00", "Milk  7.00"]);
    expect(rowsOf([])).toEqual([]);
  });
  it("uses the models as PaddlePaddle published them", () => {
    const sum = (f) => createHash("sha256").update(readFileSync(`node_modules/@img-text-selection/model-ppocrv6-tiny/${f}`)).digest("hex");
    expect(sum("det.onnx")).toBe("193bab7a04fca699a6c82e6abb5b81bdb28177f0abd4062552b04908dafb19f8");
    expect(sum("rec.onnx")).toBe("9ef676d6ed3c88256a2d92c640c44f25b0c40947e111b14b8be8f594091563e6");
  });
});

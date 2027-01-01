import { describe, expect, it } from "vitest";
import { hra, inWords, pdfOf, rentMonths, yearName, yearOf } from "../src/lib/rent.js";
import { REFUND, lateRefunds, settles } from "../src/lib/shares.js";
import { afterBuying, lasting, namesOf, priceChange, readList, runningOut } from "../src/lib/shopping.js";
import { alerts, reminders } from "../src/lib/summary.js";
import { sortWishes, waitFor } from "../src/lib/wishes.js";

const none = { expenses: [], budget: 0, bills: [], subscriptions: [], cards: [] };
const read = (text) => readList(text).map((x) => [x.name, x.quantity]);

describe("the shopping list", () => {
  it("reads things with and without an amount", () => {
    expect(read("milk 2, atta 5kg,  10 eggs , 1.5 l oil, onion")).toEqual([["milk", "2"], ["atta", "5kg"], ["eggs", "10"], ["oil", "1.5 l"], ["onion", ""]]);
    expect(read("2 packets biscuits, 1/2 kg paneer, rice - 10 kg, soap x 3")).toEqual([["biscuits", "2 packets"], ["paneer", "1/2 kg"], ["rice", "10 kg"], ["soap", "3"]]);
    expect(read("दूध 2 लीटर, పాలు 2")).toEqual([["दूध", "2 लीटर"], ["పాలు", "2"]]);
    expect(read("حليب 2، دقيق 5 كغ, சர்க்கரை 1 கிலோ, চাল 5 কেজি")).toEqual([["حليب", "2"], ["دقيق", "5 كغ"], ["சர்க்கரை", "1 கிலோ"], ["চাল", "5 কেজি"]]);
  });
  it("keeps names that begin like a unit or hold a number", () => {
    expect(read("2 lemons, 3 garlic, 1 bag, 7up, vitamin b12, 5 l")).toEqual([["lemons", "2"], ["garlic", "3"], ["bag", "1"], ["7up", ""], ["vitamin b12", ""], ["l", "5"]]);
  });
  it("reads a list from a chat, and lists nothing twice", () => {
    expect(read("• Milk 2\n- Atta 5 kg\n1. Sugar\n2) Tea\n☐ milk\n\n 250 ")).toEqual([["Milk", "2"], ["Atta", "5 kg"], ["Sugar", ""], ["Tea", ""]]);
    expect(read("")).toEqual([]);
  });
  const gas = { id: "g", name: "Gas cylinder", quantity: "1", price: 900, wanted: false, bought: { "2026-09-01": { price: 880, quantity: "1" }, "2026-10-13": { price: 880, quantity: "1" }, "2026-11-22": { price: 905, quantity: "1" } } };
  it("learns how long a thing lasts, and says when it is nearly used up", () => {
    expect(lasting(gas, [], "2026-12-30")).toEqual({ every: 41, until: "2027-01-02", left: 3 });
    expect(runningOut([gas], [], "2026-12-29")).toEqual([]);
    expect(runningOut([gas], [], "2026-12-30")).toMatchObject([{ left: 3, item: { id: "g" } }]);
    expect(runningOut([{ ...gas, wanted: true }], [], "2026-12-30")).toEqual([]);
    expect(runningOut([gas], [], "2027-02-12")).toEqual([]); // not bought any more
    expect(lasting({ ...gas, bought: { "2026-09-01": {}, "2026-10-13": {} } }, [], "2026-12-30")).toBe(null);
  });
  it("learns from expenses with the same name too, without counting a day twice", () => {
    const expenses = ["2026-10-01", "2026-10-31", "2026-11-30", "2026-11-22"].map((date) => ({ date, description: date === "2026-11-22" ? "Gas bill" : "gas  cylinder", amount: 900 }));
    expect(lasting({ name: "Gas cylinder", bought: { "2026-11-30": {} } }, expenses, "2026-12-28")).toMatchObject({ every: 30, left: 2 });
  });
  it("remembers the price and compares it only for the same amount", () => {
    expect(priceChange(gas)).toBe(25);
    expect(priceChange({ ...gas, bought: { ...gas.bought, "2026-12-30": { price: 1800, quantity: "2" } } })).toBe(0);
    expect(priceChange({ bought: {} })).toBe(0);
    const after = afterBuying(gas, 910, "2026-12-30");
    expect(after).toMatchObject({ wanted: false, price: 910 });
    expect(Object.keys(after.bought)).toHaveLength(4);
    expect(afterBuying(gas, 0, "2026-12-30").price).toBe(900);
    let item = gas;
    for (let i = 10; i < 29; i++) item = { ...item, ...afterBuying(item, 5, `2027-01-${i}`) };
    expect(Object.keys(item.bought).sort()).toEqual(Array.from({ length: 12 }, (_, i) => `2027-01-${17 + i}`));
  });
  it("shortens a long list of names", () => {
    expect(namesOf([{ name: "Milk" }, { name: "Atta" }])).toBe("Milk, Atta");
    expect(namesOf([{ name: "Milk" }, { name: "Atta" }, { name: "Onion" }], 12)).toBe("Milk, Atta…");
  });
});

describe("wishes", () => {
  const w = (id, state, price, more) => ({ id, name: id, state, price, wait_until: "2026-12-20", done_on: null, ...more });
  it("waits longer for what costs more, and adds up what was not bought", () => {
    expect([500, 2000, 9999, 10000].map(waitFor)).toEqual([7, 14, 14, 30]);
    const all = [w("a", "waiting", 100), w("b", "waiting", 100, { wait_until: "2027-01-05" }), w("c", "dropped", 2500.5, { done_on: "2026-12-01" }), w("d", "bought", 900, { done_on: "2026-12-03" })];
    const x = sortWishes(all, "2026-12-20");
    expect([x.waiting.map((y) => y.id), x.over.map((y) => y.id), x.past.map((y) => y.id), x.kept]).toEqual([["a", "b"], ["a"], ["d", "c"], 2500.5]);
    expect(alerts({ ...none, wishes: all, today: "2026-12-20" })).toMatchObject([{ kind: "wish", name: "a", to: "/wishes" }]);
    expect(reminders({ ...none, wishes: all }, {}, new Date(2026, 11, 19))).toMatchObject([{ name: "a", wish: true, before: 0 }, { name: "b" }]);
  });
});

describe("refunds", () => {
  const r = { id: "r", person: "Amazon", amount: 1499, note: REFUND, owed_to_me: true, settled: false, date: "2026-12-01" };
  it("asks after ten days, but not for money lent to a friend", () => {
    expect(lateRefunds([r], "2026-12-10")).toEqual([]);
    expect(lateRefunds([r, { ...r, id: "x", note: "Dinner" }, { ...r, id: "y", settled: true }], "2026-12-11")).toEqual([{ id: "r", person: "Amazon", amount: 1499, days: 10 }]);
    expect(alerts({ ...none, shares: [r], today: "2026-12-15" })).toMatchObject([{ kind: "refund", days: 14, to: "/split" }]);
    expect(alerts({ ...none, shares: [r], today: "2026-12-15", prefs: { bill_reminders: false } })).toEqual([]);
  });
  it("is settled by the payment that names the shop", () => expect(settles({ description: "AMAZON PAY INDIA", amount: 1499, income: true }, [r])).toEqual(["r"]));
});

describe("rent", () => {
  it("finds the tax year and the rent of each month", () => {
    expect([yearOf("2026-12-28"), yearOf("2027-03-31"), yearOf("2027-04-01"), yearName("2026-04"), yearName("2099-04")]).toEqual(["2026-04", "2026-04", "2027-04", "2026-27", "2099-00"]);
    const expenses = [["2026-04-03", 16000], ["2026-05-02", 8000], ["2026-05-20", 8000]].map(([date, amount]) => ({ date, amount, category: "Rent" }));
    expect(rentMonths([...expenses, { date: "2026-06-01", amount: 5, category: "Food" }], "2026-04", "2026-06-10")).toEqual([{ month: "2026-04", paid: 16000, day: "2026-04-03" }, { month: "2026-05", paid: 16000, day: "2026-05-20" }, { month: "2026-06", paid: 0, day: null }]);
  });
  it("takes the least of the three amounts as tax-free", () => {
    expect(hra({ salary: 50000, allowance: 20000, rent: 18000, big: true })).toEqual({ free: 156000, taxed: 84000, least: "rent", limits: { allowance: 240000, rent: 156000, salary: 300000 } });
    expect(hra({ salary: 50000, allowance: 25000, rent: 40000, big: false })).toMatchObject({ free: 240000, least: "salary", taxed: 60000 });
    expect(hra({ salary: 50000, allowance: 10000, rent: 40000, big: false })).toMatchObject({ free: 120000, least: "allowance", taxed: 0 });
    expect(hra({ salary: 50000, allowance: 10000, rent: 4000, big: false })).toMatchObject({ free: 0, least: "rent" });
    expect(hra({ salary: null, allowance: 1, rent: 1 })).toBe(null);
  });
  it("writes amounts in words the Indian way", () =>
    expect([5, 40, 116050, 16000, 10000000, 21999, 300].map(inWords)).toEqual(["five", "forty", "one lakh sixteen thousand fifty", "sixteen thousand", "one crore", "twenty-one thousand nine hundred ninety-nine", "three hundred"]));
  it("makes a PDF that a reader opens, with one page for each picture", async () => {
    const { readFileSync } = await import("node:fs");
    const bytes = new Uint8Array(readFileSync("tests/data/dot.jpg"));
    const file = pdfOf([{ bytes, width: 1, height: 1 }, { bytes, width: 1, height: 1 }]);
    const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
    const pdf = await getDocument({ data: new Uint8Array(await file.arrayBuffer()), verbosity: 0, stopAtErrors: true }).promise;
    expect([pdf.numPages, (await pdf.getPage(2)).view]).toEqual([2, [0, 0, 595, 842]]);
    const text = new TextDecoder("latin1").decode(await file.arrayBuffer());
    const table = +/startxref\n(\d+)/.exec(text)[1];
    expect(text.slice(table, table + 4)).toBe("xref");
    for (const [i, at] of [...text.slice(table).matchAll(/^(\d{10}) 00000 n/gm)].map((x) => +x[1]).entries()) expect(text.slice(at, at + 8)).toContain(`${i + 1} 0 obj`);
  });
});

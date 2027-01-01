// Being paid by UPI, needs and wants, deposits, and what habits cost.
import jsqr from "jsqr";
import qrcode from "qrcode-generator";
import { describe, expect, it } from "vitest";
import { fixedDeposit, recurringDeposit } from "../src/lib/deposits.js";
import { addDays } from "../src/lib/dates.js";
import { habits } from "../src/lib/habits.js";
import { PLANS, kindOf, needsOf } from "../src/lib/needs.js";
import { readUpi, upiLink } from "../src/lib/upi.js";

describe("a UPI code", () => {
  it("takes real IDs and refuses other things", () => {
    for (const id of ["asha@okbank", "98765.43210@ybl", "asha-r_1@upi", " Asha @ okbank "]) expect(readUpi(id), id).toBe(id.replace(/\s/g, "").toLowerCase());
    for (const id of ["", null, "asha", "asha@", "@upi", "a@upi", "asha@example.com", "asha@@upi", "asha@upi&am=1", "asha@1upi", "9876543210"]) expect(readUpi(id), String(id)).toBeNull();
  });
  it("holds the ID, the name, the amount with two digits and the note", () => {
    expect(upiLink({ id: "asha@okbank", name: "Asha Example", amount: 450, note: "Dinner & tea" })).toBe("upi://pay?pa=asha@okbank&pn=Asha%20Example&am=450.00&cu=INR&tn=Dinner%20%26%20tea");
    expect(upiLink({ id: "asha@okbank", amount: 99.5 })).toBe("upi://pay?pa=asha@okbank&pn=asha&am=99.50&cu=INR");
    expect(upiLink({ id: "asha@okbank", name: "A", amount: null })).toBe("upi://pay?pa=asha@okbank&pn=A&cu=INR");
    expect(upiLink({ id: "nobody", name: "A" })).toBeNull();
  });
  it("cannot be made to pay somebody else through a name or a note", () => {
    const url = new URL(upiLink({ id: "asha@okbank", name: "A&pa=other@upi", amount: 10, note: "x&am=9999#\u{1F600}" }));
    expect(url.searchParams.getAll("pa")).toEqual(["asha@okbank"]);
    expect(url.searchParams.getAll("am")).toEqual(["10.00"]);
  });
  it("cuts a long name between two letters, never inside one", () => {
    expect(() => decodeURIComponent(upiLink({ id: "asha@okbank", name: "\u{1F600}".repeat(60) }))).not.toThrow();
  });
  it("is read back by a QR reader, also with Hindi inside", () => {
    const text = upiLink({ id: "asha@okbank", name: "आशा", amount: 1234.5, note: "रात का खाना" });
    const code = qrcode(0, "M");
    code.addData(text);
    code.make();
    const [n, big, edge] = [code.getModuleCount(), 4, 4];
    const size = (n + 2 * edge) * big;
    const dots = new Uint8ClampedArray(size * size * 4).fill(255);
    for (let y = 0; y < n * big; y++) for (let x = 0; x < n * big; x++) if (code.isDark(Math.floor(y / big), Math.floor(x / big))) dots.fill(0, ((y + edge * big) * size + x + edge * big) * 4, ((y + edge * big) * size + x + edge * big) * 4 + 3);
    expect(jsqr(dots, size, size)?.data).toBe(text);
  });
});

describe("needs, wants and savings", () => {
  const rows = {
    income: [{ amount: 50000, date: "2026-12-01" }, { amount: 9000, date: "2026-11-30" }],
    expenses: [["Rent", 16000], ["Groceries", 6000.5], ["Food", 9000], ["Shopping", 9000], ["Cricket", 500]].map(([category, amount]) => ({ category, amount, date: "2026-12-05" })),
  };
  it("puts each category on one side, and what is left counts as kept", () => {
    const { income, parts, categories } = needsOf(rows, "2026-12");
    expect(income).toBe(50000);
    expect([parts.need.amount, parts.want.amount, parts.save.amount]).toEqual([22000.5, 18500, 9499.5]);
    expect([parts.need.plan, parts.want.plan, parts.save.plan]).toEqual([25000, 15000, 10000]);
    expect([parts.need.over, parts.want.over, parts.save.over]).toEqual([-2999.5, 3500, 500.5]);
    expect(Math.round(parts.need.share + parts.want.share + parts.save.share)).toBe(100);
    expect(categories.find((c) => c.name === "Cricket").kind).toBe("want");
  });
  it("follows what the person decided", () => {
    expect(kindOf("Food", { Food: "need" })).toBe("need");
    const { parts } = needsOf(rows, "2026-12", { Food: "need", Rent: "want" }, PLANS[2]);
    expect([parts.need.amount, parts.want.amount, parts.need.plan]).toEqual([15000.5, 25500, 35000]);
  });
  it("does not compare with an income that is not there", () => {
    const { parts } = needsOf({ ...rows, income: [] }, "2026-12");
    expect(parts.need).toEqual({ amount: 22000.5, share: null, plan: null, over: null });
    expect(PLANS.every((p) => p.reduce((a, b) => a + b) === 100)).toBe(true);
  });
});

describe("deposits", () => {
  it("adds the interest of a fixed deposit every three months", () => {
    expect(fixedDeposit(100000, 7, 12)).toEqual({ months: 12, paid: 100000, value: 107185.9, interest: 7185.9, tax: 0, after: 107185.9 });
    expect(fixedDeposit(100000, 7, 60).value).toBe(141477.82);
    expect(fixedDeposit(100000, 6, 3).value).toBe(101500); // a short one, simple interest
    expect(fixedDeposit(100000, 0, 24).value).toBe(100000);
  });
  it("counts each instalment of a recurring deposit from its own month", () => {
    // The formula that banks print: R × ((1+i)^n − 1) / (1 − (1+i)^(−1/3)), with n quarters.
    for (const [r, months] of [[7, 12], [6.5, 36], [8, 120]]) { const i = r / 400; expect(recurringDeposit(1000, r, months).value).toBeCloseTo((1000 * ((1 + i) ** (months / 3) - 1)) / (1 - (1 + i) ** (-1 / 3)), 2); }
    expect(recurringDeposit(1000, 0, 12)).toMatchObject({ paid: 12000, value: 12000, interest: 0 });
  });
  it("takes tax from the interest only, and refuses what makes no sense", () => {
    expect(fixedDeposit(100000, 7, 12, 30)).toMatchObject({ tax: 2155.77, after: 105030.13 });
    for (const bad of [[0, 7, 12], [1000, -1, 12], [1000, 7, 0], [1000, 7, 1.5], [1e11, 50, 600]]) { expect(fixedDeposit(...bad)).toBeNull(); expect(recurringDeposit(...bad)).toBeNull(); }
  });
});

describe("what habits cost", () => {
  const today = "2026-12-28";
  const every = (step, count, row) => Array.from({ length: count }, (_, i) => ({ amount: 20, category: "Food", ...row, date: addDays(today, -i * step) }));
  it("says what small things come to in a year", () => {
    const { days, list } = habits([...every(1, 90, { description: "Tea" }), ...every(9, 10, { description: "Pizza 4411", amount: 400 })], today);
    expect(days).toBe(90);
    expect(list).toEqual([{ key: "pizza", name: "Pizza 4411", category: "Food", times: 10, perMonth: 3, each: 400, year: 16222 }, { key: "tea", name: "Tea", category: "Food", times: 90, perMonth: 30, each: 20, year: 7300 }]);
  });
  it("measures a shorter history by its own length", () => {
    expect(habits(every(1, 30, { description: "Tea" }), today).list[0].year).toBe(7300);
    expect(habits(every(1, 27, { description: "Tea" }), today)).toBeNull();
    expect(habits([], today)).toBeNull();
  });
  it("leaves out rent, subscriptions, entries without a note and rare things", () => {
    const rent = ["2026-09", "2026-10", "2026-11", "2026-12"].map((m) => ({ amount: 9000, category: "Rent", description: "Rent", date: `${m}-03` }));
    expect(habits([...rent, ...every(1, 60, { description: "" }), ...every(10, 5, { description: "Cinema" }), ...every(5, 12, { description: "Music", subscription_id: "x" }), ...every(5, 12, { description: "Pharmacy", category: "Health" })], today).list).toEqual([]);
  });
  it("does not count several on one day as a habit", () => {
    expect(habits([...every(1, 40, { description: "" }), ...Array.from({ length: 8 }, () => ({ amount: 5, category: "Food", description: "Pen", date: today }))], today).list).toEqual([]);
  });
});

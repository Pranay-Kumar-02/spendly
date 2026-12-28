import { describe, expect, it } from "vitest";
import { balanceIn, readMessage, tailsIn } from "../src/ai/message.js";
import { accountFor, balanceOf, overview, toldBalance } from "../src/lib/accounts.js";

const TODAY = "2026-12-28";
const at = (day, time) => new Date(`${day}T${time}:00`).toISOString(); // the clock of this device, as in the app
const account = { id: "a", kind: "Bank", name: "Salary account", tail: "1234", balance: 1000, balance_at: at("2026-12-26", "12:00") };
const row = (amount, date, time, more) => ({ amount, date, created_at: at(date, time), account_id: "a", ...more });

describe("the balance of an account", () => {
  it("counts only what was entered for it after the balance was set", () => {
    const expenses = [row(100, "2026-12-27", "09:00"), row(10, "2026-12-26", "13:00"), row(500, "2026-12-26", "11:00"), row(700, "2026-12-20", "09:00", { created_at: at("2026-12-28", "09:00") }), row(900, "2026-12-27", "09:00", { account_id: "b" }), row(800, "2026-12-30", "09:00")];
    expect(balanceOf(account, { expenses, income: [row(50.25, "2026-12-28", "08:00")] }, TODAY)).toBe(940.25);
  });
  it("adds up all accounts, also one that is overdrawn", () => {
    const { list, sum } = overview({ accounts: [account, { ...account, id: "b", balance: 40 }], expenses: [row(60, "2026-12-28", "08:00", { account_id: "b" })], income: [] }, TODAY);
    expect([list.map((x) => x.now), sum]).toEqual([[1000, -20], 980]);
    expect(overview({ expenses: [], income: [] }, TODAY)).toEqual({ list: [], sum: 0 });
  });
  it("finds the account by the last digits, and none when two fit", () => {
    const list = [account, { id: "b", tail: "987" }, { id: "c", tail: null }];
    expect(accountFor(list, ["234"]).id).toBe("a");
    expect(accountFor(list, ["5555", "4987"]).id).toBe("b");
    expect(accountFor(list, ["9999"])).toBeNull();
    expect(accountFor([account, { id: "d", tail: "9234" }], ["234"])).toBeNull();
    expect(accountFor(list, undefined)).toBeNull();
  });
  it("does not take a payment away twice when it was typed in after its message", () => {
    const told = { balance: 660, at: Date.parse(at("2026-12-28", "10:00")), amount: 340, date: TODAY, income: false };
    const typed = { expenses: [row(340, TODAY, "10:05")], income: [] };
    const next = { ...account, ...toldBalance(account, told, typed) };
    expect(balanceOf(next, typed, TODAY)).toBe(660);
    const later = { expenses: [row(40, TODAY, "10:05")], income: [] };
    expect(balanceOf({ ...account, ...toldBalance(account, told, later) }, later, TODAY)).toBe(620);
  });
});

describe("the balance in a bank message", () => {
  it.each([
    ["Rs.340.00 debited from A/c XX1234 to SWIGGY via UPI Ref 635912345678. Avl Bal Rs.12,345.60", 12345.6, "1234"],
    ["Your A/C XXXXX123456 has been credited with INR 5,000.00 on 22-12-26. Available Balance: INR 17,345.60. -SBI", 17345.6, "3456"],
    ["Dear Customer, Acct XX987 is debited with Rs 100.00 on 26-Dec-26. Avbl Bal is Rs 900.00", 900, "987"],
    ["Rs 500 debited a/c **4321 on 22-12. Bal in A/c XX4321 is Rs 5,000", 5000, "4321"],
    ["INR 2,000 debited A/c no. XX8890 26-12-26 UPI/P2A/635/RAVI Bal INR -450.00", -450, "8890"],
  ])("%s", (text, balance, tail) => {
    expect(balanceIn(text)).toBe(balance);
    expect(tailsIn(text)).toEqual([tail]);
  });
  it.each(["Rs 1200 spent on Card xx5678 at Amazon. Avl Lmt Rs 45,000", "Maintain a minimum balance of Rs 5,000 in A/c XX1234", "Your loan outstanding balance is Rs 1,00,000", "Balance as on yesterday in A/c XX1234 is Rs 8,120.55", "Low balance alert. Add Rs 500 now", "Rs 340 debited from A/c XX1234"])("leaves out: %s", (text) => expect(balanceIn(text)).toBeNull());
  it("still reads the payment itself", () => expect(readMessage("Rs.340.00 debited from A/c XX1234 to SWIGGY. Avl Bal Rs.12,345.60", TODAY).entry).toMatchObject({ amount: 340, balance: 12345.6, tails: ["1234"], doubt: false }));
});

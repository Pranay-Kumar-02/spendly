import { describe, expect, it } from "vitest";
import { guessCategory, parseCsv, parseDate, readStatement, toCsv } from "../src/lib/statement.js";

describe("bank statement", () => {
  it("reads a statement with withdrawal and deposit columns, and skips the lines around it", () => {
    const text = `Account No,XXXX1234\nName,Test Person\n\nTxn Date,Value Date,Narration,Ref No.,Withdrawal Amt (INR),Deposit Amt (INR),Balance\n
05/12/2026,05/12/2026,"UPI-SWIGGY, BANGALORE",123,"1,250.50",,"48,749.50"\n01/12/2026,01/12/2026,SALARY DEC,124,,"50,000.00","50,000.00"\nClosing balance,,,,,,48749.50\n`;
    const { entries, skipped } = readStatement(text);
    expect(entries).toEqual([
      { kind: "expenses", date: "2026-12-05", amount: 1250.5, description: "UPI-SWIGGY, BANGALORE", category: "Food", duplicate: false },
      { kind: "income", date: "2026-12-01", amount: 50000, description: "SALARY DEC", type: "Salary", duplicate: false },
    ]);
    expect(skipped).toBe(1);
  });
  it("reads one amount column with Dr or Cr", () => {
    const { entries } = readStatement("Date;Description;Amount;Type\n5-Dec-26;Rent;12000;DR\n6-Dec-26;Refund;500;CR\n");
    expect(entries.map((e) => [e.kind, e.amount, e.date])).toEqual([["expenses", 12000, "2026-12-05"], ["income", 500, "2026-12-06"]]);
  });
  it("reads a signed amount and leaves out one that does not say its direction", () => {
    const { entries, skipped } = readStatement("Date,Details,Amount\n2026-12-01,Shop,-20\n2026-12-02,Unknown,30\n2026-12-03,Shop,450.00 Dr\n");
    expect(entries.map((e) => e.amount)).toEqual([20, 450]);
    expect(skipped).toBe(1);
  });
  it("marks what is already recorded, once per recorded entry", () => {
    const text = "Date,Details,Debit,Credit\n01/12/2026,Tea,20,\n01/12/2026,Tea,20,\n";
    const { entries } = readStatement(text, { expenses: [{ date: "2026-12-01", amount: "20.00" }], income: [] });
    expect(entries.map((e) => e.duplicate)).toEqual([true, false]);
  });
  it("says when a file is not a statement", () => {
    expect(readStatement("hello\nworld").problem).toBe("columns");
    expect(readStatement("Date,Details,Debit,Credit\n").problem).toBe("empty");
  });
  it.each([["31/02/2026", null], ["25/12/2026", "2026-12-25"], ["12/25/2026", null], ["25 December 2026", "2026-12-25"], ["2026-12-25 10:00", "2026-12-25"], ["25122026", null]])("date %s → %s", (t, d) => expect(parseDate(t)).toBe(d));
  it("does not guess a category it cannot see", () => expect(guessCategory("NEFT 0001 A KUMAR")).toBe("Other"));
});

describe("export", () => {
  it("survives commas, quotes and new lines", () => {
    const rows = [["a,b", 'say "hi"', "two\nlines"], ["1", "2", "3"]];
    expect(parseCsv(toCsv(rows))).toEqual(rows);
  });
  it("does not let text run as a formula", () => expect(toCsv([["=1+1", -5]])).toBe("\uFEFF'=1+1,-5"));
});

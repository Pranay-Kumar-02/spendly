import { readFileSync } from "node:fs";
import * as pdf from "pdfjs-dist/legacy/build/pdf.mjs";
import { describe, expect, it } from "vitest";
import { lockedPdf } from "../dev/ai/locked.js";
import { piecesOf } from "../src/lib/pdf.js";
import { payeeOf, readRows } from "../src/lib/statement.js";
import { tableOf } from "../src/lib/table.js";

// Made-up statements in the layouts of banks and payment apps, printed to PDF by dev/ai/score-statements.js.
const KEPT = JSON.parse(readFileSync(new URL("data/statements.json", import.meta.url), "utf8"));
const pagesOf = ({ pages }) => pages.map((p) => p.map(([text, x, y, w, h]) => ({ text, x, y, w, h })));

describe("PDF statements", () => {
  it.each(KEPT.map((x) => [x.name, x]))("reads every payment: %s", (_, one) => {
    const { entries } = readRows(tableOf(pagesOf(one)));
    const got = entries.filter((e) => !e.odd).map((e) => `${e.date} ${e.kind === "expenses" ? "-" : "+"}${e.amount}`);
    const want = one.want.map((w) => `${w.date} ${w.out ? "-" : "+"}${w.amount}`);
    const missing = want.filter((x) => !got.includes(x));
    // The oldest line of a list that shows the direction only by the balance cannot be known.
    expect(missing.length).toBeLessThanOrEqual(/only by the balance/.test(one.name) ? 1 : 0);
    expect(got.filter((x) => !want.includes(x))).toEqual([]);
  });

  const HEAD = [[40, "Date"], [120, "Narration"], [330, "Withdrawal"], [410, "Deposit"], [490, "Balance"]];
  const ROWS = [HEAD, [[40, "01/12/2026"], [120, "UPI/SWIGGY/635912345678"], [330, "250.00"], [490, "9,750.00"]], [[40, "02/12/2026"], [120, "SALARY"], [410, "50,000.00"], [490, "59,750.00"]], [[40, "03/12/2026"], [120, "UPI/RAVI KUMAR/635912345679"], [330, "750.00"], [490, "59,000.00"]]];
  const open = (password) => piecesOf(pdf, { data: new Uint8Array(lockedPdf(ROWS, "asha1990")), password });

  it("opens a locked file with its password, and says when it is missing or wrong", async () => {
    await expect(open()).rejects.toMatchObject({ kind: "locked" });
    await expect(open("asha1991")).rejects.toMatchObject({ kind: "wrong" });
    const { entries, checked, odd } = readRows(tableOf(await open("asha1990")));
    expect(entries.map((e) => [e.kind, e.date, e.amount, e.description])).toEqual([["expenses", "2026-12-01", 250, "Swiggy"], ["income", "2026-12-02", 50000, "SALARY"], ["expenses", "2026-12-03", 750, "Ravi Kumar"]]);
    expect([checked, odd]).toEqual([true, 0]);
  });
  it("says when a file is broken", () => expect(piecesOf(pdf, { data: new Uint8Array(Buffer.from("%PDF-1.7 x")) })).rejects.toMatchObject({ kind: "broken" }));
  it("finds no table where there is none", () => expect(tableOf([[{ text: "Dear customer", x: 10, y: 10, w: 60, h: 10 }], []])).toBeNull());
});

describe("lines of a statement", () => {
  const head = ["Date", "Narration", "Debit", "Credit", "Balance"];
  it("notices an amount that does not fit the balance, as after a lost line", () => {
    const { entries, odd } = readRows([head, ["01/12/2026", "A", "10", "", "90"], ["02/12/2026", "B", "20", "", "70"], ["03/12/2026", "C", "5", "", "60"], ["04/12/2026", "D", "", "40", "100"], ["05/12/2026", "E", "30", "", "70"]]);
    expect(odd).toBe(1);
    expect(entries.map((e) => Boolean(e.odd))).toEqual([false, false, true, false, false]);
  });
  it("does not count a card bill or an own transfer as spending", () => {
    const { entries } = readRows([head, ["01/12/2026", "BIL/CREDIT CARD PAYMENT", "9000", "", ""], ["01/12/2026", "SELF TRANSFER", "100", "", ""], ["01/12/2026", "UPI/SWIGGY/1", "100", "", ""]]);
    expect(entries.map((e) => Boolean(e.moved))).toEqual([true, true, false]);
  });
  it("takes a card's plain amounts as spending, and what was paid back as moved", () => {
    const { entries } = readRows([["Date", "Transaction Details", "Amount"], ["01/12/2026", "CAFE", "120.00"], ["02/12/2026", "PAYMENT", "500.00 Cr"]]);
    expect(entries.map((e) => [e.kind, Boolean(e.moved)])).toEqual([["expenses", false], ["income", true]]);
  });
  it.each([
    ["UPI-SWIGGY-swiggy@ybl-YESB0YBLUPI-634512345678-PAYMENT FROM PHONE", "Swiggy"], ["UPI/DR/635912345678/RAVI KUMAR/YESB/ravi@ybl/Payme", "Ravi Kumar"], ["BY TRANSFER-UPI/CR/635912345678/ANITA RAO/SBIN/anita/UPI--", "Anita Rao"],
    ["ATM WDL-1234-HYDERABAD", "Cash withdrawal"], ["Paid to Lakshmi Stores UPI Transaction ID: 635912345678 Paid by Example Bank 1234", "Lakshmi Stores"], ["Interest paid", "Interest paid"], ["UPI/635912345678/9876543210@ybl", "UPI/635912345678/9876543210@ybl"],
    ["NEFT CR-EXMP0001234-EXAMPLE SOFTWARE PVT LTD-SALARY JUN", "Example Software Pvt Ltd"],
  ])("%s is %s", (text, name) => expect(payeeOf(text)).toBe(name));
});

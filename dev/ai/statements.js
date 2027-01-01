// Made-up bank statements with known payments, laid out in the ways Indian banks and payment apps lay them out.
// Names, numbers and amounts are invented, and no bank's real statement was used.
import { chance } from "./receipts.js";

const two = (n) => String(n).padStart(2, "0");
const MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const comma = (n) => Math.abs(n).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const day = (iso, form) => {
  const [y, m, d] = iso.split("-").map(Number);
  return { slash: `${two(d)}/${two(m)}/${y}`, short: `${two(d)}/${two(m)}/${String(y).slice(2)}`, dash: `${two(d)}-${two(m)}-${y}`, name: `${two(d)}-${MONTH[m - 1]}-${y}`, words: `${d} ${MONTH[m - 1]} ${y}`, us: `${MONTH[m - 1]} ${two(d)}, ${y}`, tiny: `${two(d)}-${MONTH[m - 1]}-${String(y).slice(2)}`, iso, dots: `${two(d)}.${two(m)}.${y}` }[form];
};
const PAYEES = [["SWIGGY", "Food"], ["ZOMATO", "Food"], ["BIGBASKET", "Groceries"], ["RAPIDO", "Transport"], ["IRCTC", "Transport"], ["AMAZON PAY", "Shopping"], ["AIRTEL PREPAID", "Utilities"], ["APOLLO PHARMACY", "Health"], ["RAVI KUMAR", null], ["LAKSHMI STORES", null], ["MEENA DEVI", null], ["NETFLIX COM", "Entertainment"]];
const PAYERS = ["ANITA RAO", "KIRAN TRADERS", "SURESH BABU"];
const digits = (r, n) => Array.from({ length: n }, () => Math.floor(r() * 10)).join("").replace(/^0/, "4");

/** The payments of one or two months, with the balance after each. */
export function story(r, count) {
  let balance = 20000 + Math.floor(r() * 3000000) / 100;
  const start = balance;
  let at = Date.UTC(2026, 3 + Math.floor(r() * 6), 1);
  const rows = Array.from({ length: count }, (_, i) => {
    at += Math.floor(r() * 3) * 86400000;
    const pay = r() < 0.8;
    const sum = i === 2 ? 52000 : Math.round((r() < 0.5 ? 20 + r() * 900 : 1000 + r() * 4000) * (r() < 0.5 ? 1 : 100)) / (r() < 0.5 ? 1 : 100);
    const amount = Math.min(Math.round(sum * 100) / 100, 60000) || 10;
    const out = i === 2 ? false : pay && amount < balance;
    balance = Math.round((balance + (out ? -amount : amount)) * 100) / 100;
    const [name] = out ? PAYEES[Math.floor(r() * PAYEES.length)] : [i === 2 ? "EXAMPLE SOFTWARE PVT LTD SALARY" : PAYERS[Math.floor(r() * PAYERS.length)]];
    return { date: new Date(at).toISOString().slice(0, 10), amount, out, name, balance, ref: digits(r, 12) };
  });
  return { rows, start };
}
const page = (style, body) => `<!doctype html><meta charset="utf-8"><style>@page{size:A4;margin:12mm}body{font:9px Arial;margin:0}table{border-collapse:collapse;width:100%}td,th{padding:3px 4px;vertical-align:top;text-align:left}thead{display:table-header-group}tr{break-inside:avoid}.n{text-align:right}h1{font-size:14px}${style}</style>${body}`;
const table = (heads, rows, widths = []) => `<table>${widths.length ? `<colgroup>${widths.map((w) => `<col style="width:${w}">`).join("")}</colgroup>` : ""}<thead><tr>${heads.map((h) => `<th class="${/^n:/.test(h) ? "n" : ""}">${h.replace(/^n:/, "")}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td class="${/^n:/.test(c) ? "n" : ""}">${String(c).replace(/^n:/, "")}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
const owner = (r) => `<p>MR TEST PERSON<br>12 EXAMPLE STREET, HYDERABAD 500001<br>Account No : 5010${digits(r, 8)} &nbsp; IFSC : EXMP0001234<br>Statement From : 01/04/2026 To : 30/06/2026</p>`;
const n = (x) => `n:${x}`;

/** The layouts the rules were written with. */
export const KINDS = [
  ["two columns, long texts broken over lines", (r, s) => page("", `<h1>EXAMPLE BANK LTD</h1>${owner(r)}${table(["Date", "Narration", "Chq./Ref.No.", "Value Dt", "n:Withdrawal Amt.", "n:Deposit Amt.", "n:Closing Balance"], s.rows.map((x) => [day(x.date, "short"), `UPI-${x.name}-${x.name.toLowerCase().replace(/\W/g, "")}@ybl-<wbr>YESB0YBLUPI-${x.ref}-PAYMENT FROM PHONE`, `0000${x.ref}`, day(x.date, "short"), n(x.out ? comma(x.amount) : ""), n(x.out ? "" : comma(x.amount)), n(comma(x.balance))]), ["9%", "36%", "15%", "9%", "11%", "10%", "10%"])}<p><b>STATEMENT SUMMARY</b> :- Opening Balance ${comma(s.start)} Dr Count 12 Cr Count 3</p>`)],
  ["narrow dates over two lines", (r, s) => page("td,th{border:1px solid #999}", `<h1>Account Statement</h1>${owner(r)}${table(["Txn Date", "Value<br>Date", "Description", "Ref No./Cheque<br>No.", "n:Debit", "n:Credit", "n:Balance"], s.rows.map((x) => [day(x.date, "words").replace(/ (\d{4})/, "<br>$1"), day(x.date, "words").replace(/ (\d{4})/, "<br>$1"), `${x.out ? "TO" : "BY"} TRANSFER-<br>UPI/${x.out ? "DR" : "CR"}/${x.ref}/${x.name.slice(0, 20)}/<br>YESB/paytm.${digits(r, 5)}/Payme--`, `TRANSFER ${x.out ? "TO" : "FROM"}<br>489${digits(r, 7)}`, n(x.out ? comma(x.amount) : ""), n(x.out ? "" : comma(x.amount)), n(comma(x.balance))]), ["8%", "8%", "36%", "18%", "10%", "10%", "10%"])}`)],
  ["texts in the middle of the height, heads over three lines", (r, s) => page("td,th{border:1px solid #bbb;text-align:center;vertical-align:middle;padding:5px 4px}", `<h1>DETAILED STATEMENT</h1>${owner(r)}${table(["S No.", "Value Date", "Transaction Date", "Cheque Number", "Transaction Remarks", "Withdrawal Amount (INR )", "Deposit Amount (INR )", "Balance (INR )"], s.rows.map((x, i) => [i + 1, day(x.date, "slash"), day(x.date, "slash"), "-", `UPI/${x.name}/${x.name.toLowerCase().replace(/\W/g, "")}@okaxis/ Payment from Ph/YES BANK LIMITED/${x.ref}/ICI${digits(r, 10)}`, x.out ? comma(x.amount) : "0.00", x.out ? "0.00" : comma(x.amount), comma(x.balance)]), ["5%", "10%", "10%", "8%", "35%", "11%", "11%", "10%"])}`)],
  ["one column with (Dr) and (Cr)", (r, s) => page("", `<h1>Statement</h1>${owner(r)}${table(["Date", "Narration", "Chq/Ref No", "n:Withdrawal (Dr)/ Deposit (Cr)", "n:Balance"], s.rows.map((x) => [day(x.date, "dash"), `UPI/${x.name}/${x.ref}/Payment`, `UPI-${x.ref}`, n(`${comma(x.amount)}(${x.out ? "Dr" : "Cr"})`), n(`${comma(x.balance)}(Cr)`)]), ["12%", "40%", "20%", "16%", "12%"])}`)],
  ["newest first, direction only by the balance", (r, s) => page("td,th{border-bottom:1px solid #ccc}", `<h1>Transactions</h1>${owner(r)}${table(["Date", "Transaction Details", "n:Amount (₹)", "n:Balance (₹)"], [...s.rows].reverse().map((x) => [day(x.date, "name"), `UPI/${x.ref}/${x.name}/NA`, n(comma(x.amount)), n(comma(x.balance))]))}`)],
  ["a payment app", (r, s) => page("td{padding:9px 4px;border-bottom:1px solid #ddd}", `<h1>Transaction Statement for 98XXXXXX10</h1><p>Apr 01, 2026 - Jun 30, 2026</p>${table(["Date", "Transaction Details", "Type", "n:Amount"], s.rows.map((x) => [`${day(x.date, "us")}<br><small>0${1 + Math.floor(r() * 9)}:12 pm</small>`, `${x.out ? "Paid to" : "Received from"} ${x.name}<br><small>Transaction ID T26${digits(r, 18)}<br>UTR No. ${x.ref}<br>${x.out ? "Paid by" : "Credited to"} XXXXXX1234</small>`, x.out ? "DEBIT" : "CREDIT", n(`₹${x.amount % 1 ? comma(x.amount) : Math.round(x.amount).toLocaleString("en-IN")}`)]))}`)],
  ["a credit card", (r, s) => page("", `<h1>Credit Card Statement</h1><p>Payment Due Date 20/07/2026 &nbsp; Total Dues ${comma(12345)} &nbsp; Minimum Amount Due ${comma(620)}</p>${table(["Date", "Transaction Description", "n:Amount (in Rs.)"], s.rows.map((x) => [day(x.date, "slash"), x.out ? `${x.name} HYDERABAD` : "PAYMENT RECEIVED - THANK YOU", n(`${comma(x.amount)}${x.out ? "" : " Cr"}`)]))}`)],
  ["typed with spaces", (r, s) => page("pre{font:8px 'Courier New'}", `<pre>                         EXAMPLE GRAMEENA BANK\nName : TEST PERSON                         A/c : 4567${digits(r, 7)}\n\n${"Date".padEnd(14)}${"Particulars".padEnd(40)}${"Withdrawals".padStart(14)}${"Deposits".padStart(14)}${"Balance".padStart(16)}\n${"-".repeat(98)}\n${s.rows.map((x) => `${day(x.date, "dash").padEnd(14)}${`UPI/${x.name}/${x.ref}`.slice(0, 38).padEnd(40)}${(x.out ? comma(x.amount) : "").padStart(14)}${(x.out ? "" : comma(x.amount)).padStart(14)}${`${comma(x.balance)}Cr`.padStart(16)}`).join("\n")}\n${"-".repeat(98)}\n${"Page Total".padEnd(54)}${comma(9999).padStart(14)}${comma(8888).padStart(14)}</pre>`)],
];

export function statement(seed, kinds = KINDS) {
  const r = chance(seed * 6151 + 11);
  const [name, draw] = kinds[seed % kinds.length];
  const s = story(r, [6, 18, 45, 90][Math.floor(r() * 4)]);
  const card = /credit card/.test(name);
  return { name, html: draw(r, s), want: s.rows.map((x) => ({ date: x.date, amount: x.amount, out: x.out, name: card && !x.out ? "PAYMENT" : x.name })) };
}

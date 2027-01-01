// Finds the amount, the day and the shop in the rows of a printed bill. Rules only. When the amount is not
// certain, `sure` is false and the app asks the person to check it.
import { MAX_AMOUNT } from "../lib/money.js";
import { daysBetween, daysInMonth } from "../lib/dates.js";

// How a row names the sum that was paid, the clearest first.
const PAID = [
  [100, /\bgrand\s*tot|\bnet\s*(?:am(?:oun)?t|pay|tot|bill|value)|\b(?:am(?:oun)?t|total)\s*(?:to\s*(?:be\s*)?)?(?:pay(?:able)?|paid|due)\b|\b(?:bill|invoice|final|order|payable|total|gross)\s*(?:am(?:oun)?t|value|total)\b|\bto\s*pay\b|\bbalance\s*due\b|\byou\s*pa(?:id|y)\b|कुल|మొత్తం/i],
  [70, /\btotal\b|\btotai\b|\btota1\b/i],
  [40, /\bam(?:oun)?t\b|\bpaid\b|\brs\b|₹/i],
];
const NOT_PAID = /\bsub\W*tot|\btotal\s*(?:qty|quantity|items?|nos?|pcs|sav|disc|tax|gst|cgst|sgst|igst|points|units|mrp|before|excl)|\b(?:tax|taxable|assessable)\b.*(?:value|am(?:oun)?t)|\b(?:c|s|i|ut)?gst\b(?!.*(?:incl|grand|total))|\bvat\b(?!.*incl)|\bcess\b|\bservice\s*ch|\bdisc|\bsav(?:ed|ing)|\bchange\b|\breturn(?:ed)?\b|\btender|\bcash\s*(?:rec|paid|given)|\breceived\b|\bround|\bmrp\b|\brate\b|\bprice\b|\bvolume\b|\bqty\b|\bitems?\b|\bpoints?\b|\bhsn\b|\bgstin\b|\bph(?:one)?\b|\bmob|\btel\b|\bbill\s*(?:no|num|#|id)|\binvoice\s*(?:no|num|#|id)|\btable\b|\btoken\b|\bopening\b|\bpin\b|\bfssai\b|\bcharges?\b|\bdeposit\b|\badvance\b|\btip\b|\bdate\b|\btime\b/i;
const NUMBER = /(?<![\d.,/:-])(?:₹|rs\.?|inr)?\s*(\d[\d,. ]*[.,]\s?\d{2}|\d[\d,]*)(?!\d|[/:%]|-\d|\s*%)/gi;

/** "1,499.00", "1.499.00" and "1499,00" are the same: two digits after the last mark are paise. */
export function numberIn(text) {
  const t = text.replace(/\s/g, "");
  const [, whole, part] = /^(.*?)(?:[.,](\d{2}))?$/.exec(t);
  const value = Number(`${whole.replace(/[.,]/g, "")}.${part ?? "00"}`);
  return value > 0 && value <= MAX_AMOUNT ? { value, exact: part !== undefined } : null;
}
/** The amounts in a row, with how sure the reading of each is. */
function amounts(row) {
  return row.parts.flatMap((part) => [...part.text.replace(/(?<=\d)[oO](?=[\d.,]|$)/g, "0").matchAll(NUMBER)].map((m) => ({ ...numberIn(m[1]), sure: part.sure })).filter((x) => x.value));
}
const label = (row) => row.text.replace(/(?<=[a-z])0(?=[a-z])/gi, "o").replace(/(?<=[a-z])1(?=[a-z])/gi, "l");

function amountIn(rows) {
  const found = [];
  rows.forEach((row, at) => {
    const name = label(row);
    if (NOT_PAID.test(name) && !/\bgrand\s*tot|\bnet\s*(?:am|pay)/i.test(name)) return;
    const score = PAID.find(([, test]) => test.test(name))?.[0] ?? 0;
    let values = amounts(row);
    // The amount can stand below its name.
    const next = rows[at + 1];
    if (score >= 70 && !values.length && next && next.y - row.y < 3 * Math.max(row.height, next.height) && !/\p{L}{4}/u.test(next.text)) values = amounts(next);
    if (!values.length) return;
    const best = values.findLast((x) => x.exact) ?? values.at(-1);
    found.push({ ...best, score, at });
  });
  if (!found.length) return null;
  const top = Math.max(...found.map((x) => x.score));
  if (!top) { // no row says "total": the biggest amount with paise is only a guess
    const big = found.filter((x) => x.exact).sort((a, b) => b.value - a.value)[0];
    return big ? { value: big.value, sure: false } : null;
  }
  const named = found.filter((x) => x.score === top);
  const best = named.sort((a, b) => b.value - a.value || b.at - a.at)[0];
  // Certain when it is read clearly, and nothing speaks against it.
  const rest = rows.flatMap((row, at) => (at === best.at ? [] : amounts(row).map((x) => ({ ...x, at }))));
  const again = rest.some((x) => x.value === best.value);
  const items = found.filter((x) => x.score === 0 && x.exact && x.at < best.at);
  const adds = items.length > 0 && Math.abs(items.reduce((sum, x) => sum + x.value, 0) - best.value) < 0.02;
  const rival = named.some((x) => x.value !== best.value);
  // A blurred ₹ looks like a 7: "₹934.00" becomes "7934.00".
  if (/^7\d/.test(String(best.value)) && !again && !adds && !/₹|rs|inr/i.test(rows[best.at].text)) {
    const less = Number(String(best.value).slice(1));
    const fits = rest.some((x) => x.value === less) || (items.length > 0 && Math.abs(items.reduce((sum, x) => sum + x.value, 0) - less) < 0.02);
    return { value: fits ? less : best.value, sure: fits };
  }
  return { value: best.value, sure: best.sure >= 0.9 && !rival && (again || adds || (top === 100 && best.exact) || (top >= 40 && best.exact && !items.some((x) => x.value > best.value))) };
}

const MONTH = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const NAMES = "ja[nm]|feb|ma[rz]|ap[rz]|may|jun|ju[l1i]|aug|[s5]ep|[o0]ct|n[o0]v|dec"; // blurred print makes "Ju1" and "0ct"
const monthOf = (name) => MONTH.indexOf(name.toLowerCase().slice(0, 3).replace("0", "o").replace("5", "s").replace("z", "r").replace(/^ju[1i]$/, "jul").replace("jam", "jan")) + 1;
const DATES = [
  [/(?<!\d)(20\d{2})[-/.](\d{1,2})[-/.](\d{1,2})(?!\d)/g, (m) => [m[1], m[2], m[3]]],
  [/(?<!\d)(\d{1,2})\s?[-/.]\s?(\d{1,2})\s?[-/.]\s?(20\d{2}|202|\d{2})(?!\d)/g, (m) => [m[3], m[2], m[1]]],
  [new RegExp(`(?<!\\d)(\\d{1,2})(?:st|nd|rd|th)?[-/., ]*(${NAMES})[a-z]*[-/.,' ]*(20\\d{2}|\\d{2})(?!\\d)`, "gi"), (m) => [m[3], monthOf(m[2]), m[1]]],
  [new RegExp(`(${NAMES})[a-z]*[-/., ]*(\\d{1,2})(?:st|nd|rd|th)?[-/., ]+(20\\d{2})(?!\\d)`, "gi"), (m) => [m[3], monthOf(m[1]), m[2]]],
];
function dayIn(rows, today) {
  const found = [];
  rows.forEach((row, at) => {
    const text = row.text.replace(/\s+/g, " ");
    if (/\bexp|\bmfg|\bvalid|\bbest before|\bdl\b|\blic/i.test(text)) return;
    for (const [test, order] of DATES) for (const m of text.matchAll(test)) {
      let [y, n, d] = order(m).map(Number);
      if (y < 100) y += 2000;
      if (n > 12 && d <= 12) [n, d] = [d, n];
      if (n < 1 || n > 12 || d < 1) continue;
      if (y === 202) { y = +today.slice(0, 4); if (`${y}-${String(n).padStart(2, "0")}-${String(d).padStart(2, "0")}` > today) y--; } // the last digit was cut off
      const month = `${y}-${String(n).padStart(2, "0")}`;
      if (d > daysInMonth(month)) continue;
      const day = `${month}-${String(d).padStart(2, "0")}`;
      if (day <= today && daysBetween(day, today) < 1100) found.push({ day, named: /\bda?te?\b|\bdt\b/i.test(text), at });
    }
  });
  return (found.find((x) => x.named) ?? found[0])?.day ?? null;
}

const TO = /^(?:paid|payment|sent|transferred|money sent)\s+to\s*:?\s*(\p{L}.{1,60})$/iu; // on the screen of a payment app
const NO_SHOP = /\bpayment\b|\bsuccess|\bcompleted\b|\bce[l1]{2}\b|\d{5}|\binvoice\b|\breceipt\b|\bcash\s*(?:bill|memo)|\bgst|\bbill\b|\boriginal\b|\bduplicate\b|\bcopy\b|\bdate\b|\btime\b|\bph(?:one)?\b|\bmob(?:ile)?\s*(?:no|:|\d)|\btel\b|\btax\b|\bfssai\b|\bwww\b|@|\bcustomer\b|\border\b|\btoken\b|\bestimate\b|\bqty\b/i;
function shopIn(rows) {
  for (const row of rows) { const to = TO.exec(row.text.replace(/\s+/g, " ").trim()); if (to) return to[1]; }
  const head = rows.slice(0, 7);
  const stop = head.findIndex((r) => /\bgstin?\b|\bbill\s*(?:no|:)|\binv|\bdate\b|\bqty\b/i.test(r.text) && !/^\W*(?:tax\s*)?invoice\W*$/i.test(r.text));
  const names = head.slice(0, stop > 0 ? stop : 7).map((r) => ({ ...r, text: r.text.replace(/\s+/g, " ").replace(/^\W*welcome\s+to\s+/i, "").replace(/^[^\p{L}\d]+|[^\p{L}\p{M}\d)]+$/gu, "") }))
    .filter((r) => (r.text.match(/\p{L}/gu) || []).length >= 3 && !NO_SHOP.test(r.text) && !/^(?:thank|welcome)/i.test(r.text) && Math.max(...r.parts.map((p) => p.sure)) > 0.6);
  // The name is the first line, unless a line below it is clearly bigger.
  const best = names.reduce((a, b) => (!a || b.height > a.height * 1.25 ? b : a), null);
  if (!best) return "";
  const name = best.text.slice(0, 80);
  return name === name.toUpperCase() ? name.toLowerCase().replace(/(^|[\s&.(-])(\p{L})/gu, (_, a, b) => a + b.toUpperCase()) : name;
}

/** Gives { amount, sure, date, shop }; what was not found is null or empty. */
export function readReceipt(read, today) {
  const tidy = (text) => text.normalize("NFKC"); // the reader writes some marks in their wide form
  const rows = read.map((r) => ({ ...r, text: tidy(r.text), parts: r.parts.map((p) => ({ ...p, text: tidy(p.text) })) }));
  const amount = amountIn(rows);
  return { amount: amount?.value ?? null, sure: Boolean(amount?.sure), date: dayIn(rows, today), shop: shopIn(rows) };
}

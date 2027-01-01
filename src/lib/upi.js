// The text inside a UPI QR code. Any UPI app reads it, fills in the ID and the amount, and the person who pays checks
// both and pays there. Spendly moves no money and does not learn whether anybody paid.
import { MAX_AMOUNT, toPaise } from "./money.js";

const ID = /^[a-z0-9._-]{2,64}@[a-z][a-z0-9.-]{1,31}$/i;
/** An ID like asha@bank, or null. A mail address has a dot after the @, a UPI ID does not. */
export function readUpi(text) {
  const id = String(text ?? "").replace(/\s+/g, "").toLowerCase();
  return ID.test(id) && !/@.*\./.test(id) ? id : null;
}

/** `amount` and `note` may be left out; then the person who pays types the amount. */
export function upiLink({ id, name, amount, note }) {
  const upi = readUpi(id);
  if (!upi) return null;
  const said = (text, most) => encodeURIComponent([...String(text || "").replace(/\s+/g, " ").trim()].slice(0, most).join(""));
  const parts = [`pa=${upi}`, `pn=${said(name, 40) || upi.split("@")[0]}`];
  if (amount > 0 && amount <= MAX_AMOUNT) parts.push(`am=${(toPaise(amount) / 100).toFixed(2)}`);
  parts.push("cu=INR");
  if (said(note, 40)) parts.push(`tn=${said(note, 40)}`);
  return `upi://pay?${parts.join("&")}`;
}

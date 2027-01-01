import { lastUsed, pictureOf } from "../lib/accounts.js";
import { m } from "../i18n/index.js";

/** The field that asks which account pays, for people who have one. The account used last is offered first. */
export const accountField = (accounts, t, kind = "expenses", start = lastUsed(kind, accounts)) => (accounts.length ? [{
  name: "account_id", label: kind === "expenses" ? m("Paid from") : m("Goes to"), type: "select", optional: false, start,
  options: ["", ...accounts.map((a) => a.id)], names: { "": t("No account"), ...Object.fromEntries(accounts.map((a) => [a.id, `${pictureOf(a.kind)} ${a.name}`])) },
}] : []);

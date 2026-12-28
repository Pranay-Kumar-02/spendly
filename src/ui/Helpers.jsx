import { useState } from "react";
import { Link } from "react-router-dom";
import { actions, store, useRows } from "../data/index.js";
import { lastUsed } from "../lib/accounts.js";
import { showMonth, today } from "../lib/dates.js";
import { cameOn, categoryOf, pictureOf, withDay } from "../lib/helpers.js";
import { rupees } from "../lib/money.js";
import { tripFor } from "../lib/trips.js";
import { m, useT } from "../i18n/index.js";
import { Tile } from "./emoji.jsx";
import { FormDialog } from "./Form.jsx";
import { Section } from "./Page.jsx";
import { say } from "./say.js";
import { toast } from "./toast.jsx";

const latest = (id) => store.get().rows.helpers.find((h) => h.id === id);

/** One tap when somebody did not come today, and one to take it back. */
export function TodayButton({ h }) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const day = today();
  const missing = cameOn(h, day) === 0;
  const turn = async () => {
    setBusy(true);
    try { await actions.save("helpers", h.id, { days: withDay(latest(h.id), day, missing ? (h.monthly ? 1 : h.usual) : 0) }); } catch (error) { toast(say(error)); }
    setBusy(false);
  };
  return <button type="button" className="button small" disabled={busy} onClick={turn} aria-label={`${h.name}: ${missing ? t("Came after all") : t("Not today")}`}>{missing ? t("Came after all") : t("Not today")}</button>;
}

/** Those who come every day. With ironing every day is different, so there is nothing to ask. */
const daily = (h, day) => h.start_date <= day && (h.monthly || h.usual > 0) && h.paid?.[day.slice(0, 7)] === undefined;
export function HelpersToday({ day }) {
  const t = useT();
  const list = useRows("helpers").filter((h) => daily(h, day));
  if (!list.length) return null;
  return (
    <Section icon="🥛" title={t("Who came today?")} side={<Link to="/helpers">{t("Milk, maid and more")}</Link>}>
      <ul className="lines">{list.map((h) => <li key={h.id} className="row"><Tile>{pictureOf(h.kind)}</Tile><span className="what"><strong>{h.name}</strong><small className={cameOn(h, day) === 0 ? "bad" : ""}>{cameOn(h, day) === 0 ? t("Did not come today") : t("As usual")}</small></span><TodayButton h={h} /></li>)}</ul>
    </Section>
  );
}

const NO = m("Do not add"); // when it is among the expenses already
/** Pays a month: it is noted here, and added to the expenses. Both or nothing. */
export function PayDialog({ h, x, onClose }) {
  const t = useT();
  const month = showMonth(x.month, t.locale);
  const mark = (amount) => { const { [x.month]: _old, ...paid } = latest(h.id).paid || {}; return actions.save("helpers", h.id, { paid: amount === null ? paid : { ...paid, [x.month]: amount } }); };
  const pay = async ({ amount, date, add }) => {
    if (add === NO) { await mark(amount); return; }
    const { accounts, trips } = store.get().rows;
    const category = categoryOf(h.kind);
    await mark(amount);
    let added;
    try {
      added = await actions.addEntry("expenses", { amount, date, category, description: h.name, ...(accounts.length && { account_id: lastUsed("expenses", accounts) || null }), ...(trips.length && { trip_id: h.monthly ? null : tripFor(trips, { date, category }) }) });
    } catch (error) { await mark(null).catch(() => {}); throw error; }
    toast(t("{amount} added to expenses", { amount: rupees(amount) }), { undo: async () => { try { await actions.remove("expenses", { id: added.row.id ?? added.row.client_id }); await mark(null); } catch (error) { toast(say(error)); } } });
  };
  return <FormDialog title={t("Pay {name}", { name: h.name })} submit={t("Pay")} intro={t("For {month}.", { month })} start={{ amount: x.full.amount, date: today() }} onClose={onClose} onSave={pay}
    fields={[{ name: "amount", label: m("Amount"), type: "money", required: true, big: true, focus: true }, { name: "date", label: m("Date"), type: "date", required: true }, { name: "add", label: m("Add to expenses"), type: "choice", options: [m("Add to expenses"), NO] }]} />;
}

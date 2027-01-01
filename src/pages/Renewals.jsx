import { useState } from "react";
import { actions, store, useRows } from "../data/index.js";
import { lastUsed } from "../lib/accounts.js";
import { addDays, daysBetween, showDay, today } from "../lib/dates.js";
import { rupees } from "../lib/money.js";
import { KINDS, costsOf, pictureOf, yearAfter } from "../lib/renewals.js";
import { m, useT } from "../i18n/index.js";
import { endText } from "../ui/Alerts.jsx";
import { Emoji, Tile } from "../ui/emoji.jsx";
import { removeRow } from "../ui/EntryDialog.jsx";
import { FormDialog } from "../ui/Form.jsx";
import { Empty, Page, Tools } from "../ui/Page.jsx";
import { say } from "../ui/say.js";
import { toast } from "../ui/toast.jsx";

m("Insurance"); m("Pollution certificate"); m("Driving licence"); m("Vehicle registration"); m("Passport"); m("Membership"); m("Warranty"); m("Fixed deposit"); m("Other");
const END = { name: "end_date", label: m("Last day"), type: "date", required: true };
const FIELDS = [
  { name: "kind", label: m("Kind"), type: "select", optional: false, options: Object.keys(KINDS) },
  { name: "name", label: m("Name"), type: "text", required: true, focus: true, max: 80 }, END,
  { name: "amount", label: m("Amount"), type: "money", zero: true },
  { name: "note", label: m("Note"), type: "text", max: 200, hint: m("For example where the paper or the bill is.") },
];
const YES = m("Add to expenses"), NO = m("Do not add");

function Renew({ r, onClose }) {
  const t = useT();
  const day = today();
  const category = costsOf(r.kind);
  const fields = [{ ...END, label: m("New last day"), check: (v) => (v <= day ? m("Choose a day after today.") : null) }, { name: "amount", label: category ? m("What it cost") : m("Amount"), type: "money", zero: true }, ...(category ? [{ name: "add", label: m("Add to expenses"), type: "choice", options: [YES, NO] }] : [])];
  const save = async ({ end_date, amount, add }) => {
    await actions.save("renewals", r.id, { end_date, amount: amount || 0 });
    if (add !== YES || !(amount > 0)) return;
    const { accounts } = store.get().rows;
    // The new date is stored already, so a refused expense is said, and the form is not sent again.
    try { await actions.addEntry("expenses", { amount, date: day, category, description: r.name, ...(accounts.length && { account_id: lastUsed("expenses", accounts) || null }) }); toast(t("{amount} added to expenses", { amount: rupees(amount) })); } catch (error) { toast(say(error)); }
  };
  const next = yearAfter(r.end_date);
  return <FormDialog title={r.name} submit={t("Save")} fields={fields} start={{ end_date: next > day ? next : yearAfter(day), amount: r.amount || "" }} onClose={onClose} onSave={save} />;
}

export default function Renewals() {
  const t = useT();
  const rows = useRows("renewals");
  const [form, setForm] = useState(null);
  const [again, setAgain] = useState(null);
  const day = today();
  const list = rows.map((r) => ({ ...r, left: daysBetween(day, r.end_date) })).sort((a, b) => a.left - b.left);
  const old = list.filter((r) => r.left < 0 && r.kind === "Warranty");
  const card = (r) => (
    <li key={r.id} className={r.left < 0 && r.kind === "Warranty" ? "done" : r.left <= 30 ? "urgent" : ""}>
      <div className="row"><Tile>{pictureOf(r.kind)}</Tile><div className="what"><strong>{r.name}</strong><small>{r.name !== t(r.kind) && `${t(r.kind)} • `}<span className={r.left < 0 ? "bad" : r.left <= 30 ? "warn" : ""}>{r.left <= 60 && r.left >= -60 ? endText(t, r.left) : showDay(r.end_date, t.locale)}</span></small></div>{r.amount > 0 && <span className="amount num">{rupees(r.amount)}</span>}<Tools name={r.name} onEdit={() => setForm({ id: r.id, start: { ...r, amount: r.amount || "" } })} onDelete={() => removeRow("renewals", r)} /></div>
      {r.note && <p className="soft small">{r.note}</p>}
      {r.kind !== "Warranty" && r.left <= 60 && <div className="row-actions"><button type="button" className="button" onClick={() => setAgain(r)}><Emoji>🔄</Emoji> {t("Renewed")}</button></div>}
    </li>
  );
  return (
    <Page title={t("Renewals and warranties")} actions={<button type="button" className="button main-action" onClick={() => setForm({ id: null, start: { end_date: addDays(day, 365) } })}><Emoji>🛡️</Emoji>{t("Add renewal or warranty")}</button>}>
      {!list.length ? <Empty icon="🛡️" title={t("Nothing to renew yet")}>{t("Insurance, pollution certificate, licence, warranty or fixed deposit: you are told in time, before it ends.")}</Empty> : <>
        <p className="note">{t("Alerts show it a month before. The Android app also reminds you 30 days, 7 days and 1 day before.")}</p>
        <ul className="cards">{list.filter((r) => !old.includes(r)).map(card)}</ul>
        {old.length > 0 && <><h2 className="heading" style={{ marginTop: 20 }}>{t("Ended")}</h2><ul className="cards">{old.map(card)}</ul></>}
      </>}
      {form && <FormDialog title={form.id ? t("Change {name}", { name: form.start.name }) : t("Add renewal or warranty")} submit={form.id ? t("Save changes") : t("Add renewal or warranty")} fields={FIELDS} start={form.start} onClose={() => setForm(null)} onSave={(v) => actions.save("renewals", form.id, { ...v, amount: v.amount || 0 })} />}
      {again && <Renew r={again} onClose={() => setAgain(null)} />}
    </Page>
  );
}

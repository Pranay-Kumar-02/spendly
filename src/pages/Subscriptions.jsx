import { useState } from "react";
import { actions, useRows } from "../data/index.js";
import { addDays, daysBetween, showDay, today } from "../lib/dates.js";
import { rupees, total } from "../lib/money.js";
import { monthlyCost } from "../lib/advice.js";
import { CATEGORIES } from "../lib/summary.js";
import { m, useT } from "../i18n/index.js";
import { dueText } from "../ui/Alerts.jsx";
import { removeRow } from "../ui/EntryDialog.jsx";
import { Emoji, Tile } from "../ui/emoji.jsx";
import { FormDialog } from "../ui/Form.jsx";
import { Empty, Figures, Page, Tools } from "../ui/Page.jsx";
import { Repeats } from "../ui/Repeats.jsx";

const FIELDS = [
  { name: "name", label: m("Name"), type: "text", required: true, focus: true, max: 80 },
  { name: "amount", label: m("Amount"), type: "money", required: true },
  { name: "cycle", label: m("Paid"), type: "choice", options: [m("Weekly"), m("Monthly"), m("Quarterly"), m("Yearly")], start: "Monthly" },
  { name: "next_date", label: m("Next payment"), type: "date", required: true, hint: m("On this day it is added to your expenses, and the date moves on."), check: (v) => (v < addDays(today(), -366) ? m("Choose a date within the last year") : null) },
  { name: "category", label: m("Category"), type: "select", icons: true, options: [m("Entertainment"), m("Utilities"), m("Rent"), m("Health"), m("Education"), m("Other")] },
];

/** A payment that was found can have a category that is not offered for a new one. */
const fieldsFor = ({ category }) => FIELDS.map((f) => (f.name === "category" && CATEGORIES.includes(category) && !f.options.includes(category) ? { ...f, options: [...f.options, category] } : f));

export default function Subscriptions() {
  const t = useT();
  const subs = useRows("subscriptions");
  const [form, setForm] = useState(null);
  const day = today();
  const list = [...subs].sort((a, b) => ((a.next_date || "9") < (b.next_date || "9") ? -1 : 1));
  const save = async (values) => {
    await actions.save("subscriptions", form.id, { ...values, billing_day: form.id && values.next_date === form.start.next_date && form.start.billing_day ? form.start.billing_day : Number(values.next_date.slice(8)) });
    if (values.next_date <= day) await actions.refresh(); // it is due, so it is booked now
  };
  return (
    <Page title={t("Subscriptions")} >
      <div className="top-row"><h2>{t("Subscriptions")}</h2><button type="button" className="button main-action" onClick={() => setForm({ start: { next_date: day }, id: null })}><Emoji>➕</Emoji>{t("Add subscription")}</button></div>
      <p className="note">{t("Payments that repeat. Each one is added to your expenses on its day, once.")}</p>
      <Repeats onAdd={(x) => setForm({ start: { name: x.name, amount: x.amount, cycle: "Monthly", next_date: x.next, category: x.category }, id: null })} />
      {!subs.length ? <Empty icon="🤖" title={t("No subscriptions yet")}>{t("Add streaming, internet, gym or anything else that is paid again and again.")}</Empty> : (
        <>
          <Figures className="white" items={[[t("Each month"), rupees(monthlyCost(subs))], [t("Each year"), rupees(Math.round(monthlyCost(subs) * 12))], [t("In the next 7 days"), rupees(total(subs.filter((s) => s.next_date && s.next_date <= addDays(day, 7))))]]} />
          <h2 className="heading">{t("Next payments")}</h2>
          <ul className="cards">{list.map((s) => {
            const days = s.next_date ? daysBetween(day, s.next_date) : null;
            return (
              <li key={s.id}><div className="row"><Tile of={s.category === "Other" ? "Subscription" : s.category || "Subscription"} />
                <div className="what"><strong>{s.name}</strong><small>{t(s.cycle || "Monthly")} • <span className={days !== null && days <= 3 ? "bad" : ""}>{days === null ? t("No date") : days > 14 ? showDay(s.next_date, t.locale) : dueText(t, days)}</span></small></div>
                <span className="amount num">{rupees(s.amount)}</span><Tools name={s.name} onEdit={() => setForm({ start: s, id: s.id })} onDelete={() => removeRow("subscriptions", s)} /></div></li>
            );
          })}</ul>
        </>
      )}
      {form && <FormDialog title={form.id ? t("Change subscription") : t("Add subscription")} submit={form.id ? t("Save changes") : t("Add subscription")} fields={fieldsFor(form.start)} start={form.start} onClose={() => setForm(null)} onSave={save} />}
    </Page>
  );
}

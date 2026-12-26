import { useState } from "react";
import { actions, useRows } from "../data/index.js";
import { addDays, daysBetween, showDay, today } from "../lib/dates.js";
import { rupees, total } from "../lib/money.js";
import { monthlyCost } from "../lib/advice.js";
import { m, useT } from "../i18n/index.js";
import { dueText } from "../ui/Alerts.jsx";
import { removeRow } from "../ui/EntryDialog.jsx";
import { FormDialog } from "../ui/Form.jsx";
import { Icon } from "../ui/icons.jsx";
import { Empty, Figures, Page, Section } from "../ui/Page.jsx";

const FIELDS = [
  { name: "name", label: m("Name"), type: "text", required: true, focus: true, max: 80 },
  { name: "amount", label: m("Amount"), type: "money", required: true },
  { name: "cycle", label: m("Paid"), type: "choice", options: [m("Weekly"), m("Monthly"), m("Quarterly"), m("Yearly")], start: "Monthly" },
  { name: "next_date", label: m("Next payment"), type: "date", required: true, hint: m("On this day it is added to your expenses, and the date moves on."), check: (v) => (v < addDays(today(), -366) ? m("Choose a date within the last year") : null) },
  { name: "category", label: m("Category"), type: "choice", options: [m("Entertainment"), m("Utilities"), m("Rent"), m("Health"), m("Education"), m("Other")] },
];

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
    <Page title={t("Subscriptions")} note={t("Payments that repeat. Each one is added to your expenses on its day, once.")} actions={<button type="button" className="button main-action" onClick={() => setForm({ start: { next_date: day }, id: null })}><Icon name="plus" />{t("Add subscription")}</button>}>
      {!subs.length ? <Empty title={t("No subscriptions yet")}>{t("Add streaming, internet, gym or anything else that is paid again and again.")}</Empty> : (
        <>
          <Figures items={[[t("Each month"), rupees(monthlyCost(subs))], [t("Each year"), rupees(Math.round(monthlyCost(subs) * 12))], [t("In the next 7 days"), rupees(total(subs.filter((s) => s.next_date && s.next_date <= addDays(day, 7))))]]} />
          <Section title={t("Next payments")}>
            <ul className="lines">{list.map((s) => {
              const days = s.next_date ? daysBetween(day, s.next_date) : null;
              return <li key={s.id}><div className="row"><div className="what"><strong>{s.name}</strong><small>{t(s.cycle || "Monthly")}{t.comma}{days === null ? t("No date") : days > 14 ? showDay(s.next_date, t.locale) : dueText(t, days)}</small></div><span className="amount num">{rupees(s.amount)}</span><span className="tools">
                <button type="button" className="icon-button" onClick={() => setForm({ start: s, id: s.id })} aria-label={t("Change {name}", { name: s.name })}><Icon name="edit" /></button>
                <button type="button" className="icon-button" onClick={() => removeRow("subscriptions", s)} aria-label={t("Delete {name}", { name: s.name })}><Icon name="trash" /></button></span></div></li>;
            })}</ul>
          </Section>
        </>
      )}
      {form && <FormDialog title={form.id ? t("Change subscription") : t("Add subscription")} submit={form.id ? t("Save changes") : t("Add subscription")} fields={FIELDS} start={form.start} onClose={() => setForm(null)} onSave={save} />}
    </Page>
  );
}

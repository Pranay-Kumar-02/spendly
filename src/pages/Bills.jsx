import { useState } from "react";
import { actions, useRows } from "../data/index.js";
import { daysBetween, nextDue, showDay, today } from "../lib/dates.js";
import { rupees, total } from "../lib/money.js";
import { CATEGORIES } from "../lib/summary.js";
import { m, useT } from "../i18n/index.js";
import { dueText } from "../ui/Alerts.jsx";
import { removeRow } from "../ui/EntryDialog.jsx";
import { FormDialog } from "../ui/Form.jsx";
import { Icon } from "../ui/icons.jsx";
import { Empty, Figures, Page, Section } from "../ui/Page.jsx";
import { say } from "../ui/say.js";
import { toast } from "../ui/toast.jsx";

export const BILL_TYPES = [m("Utilities"), m("Rent"), m("Insurance"), m("Subscription"), m("EMI"), m("Other")];
const FIELDS = [
  { name: "name", label: m("Name"), type: "text", required: true, focus: true, max: 80 },
  { name: "amount", label: m("Amount"), type: "money", required: true },
  { name: "due_date", label: m("Due date"), type: "date", required: true },
  { name: "category", label: m("Category"), type: "choice", options: BILL_TYPES },
];

export default function Bills() {
  const t = useT();
  const bills = useRows("bills");
  const [form, setForm] = useState(null);
  const day = today();
  const open = bills.filter((b) => !b.is_paid).sort((a, b) => ((a.due_date || "9") < (b.due_date || "9") ? -1 : 1));
  const paid = bills.filter((b) => b.is_paid).sort((a, b) => ((a.due_date || "") < (b.due_date || "") ? 1 : -1));

  const pay = async (bill) => {
    try {
      await actions.save("bills", bill.id, { is_paid: true });
      toast(t("{name} is marked as paid", { name: bill.name }), { undo: () => actions.save("bills", bill.id, { is_paid: false }).catch((e) => toast(say(e))) });
    } catch (error) { toast(say(error)); }
  };
  const record = async (bill) => {
    try {
      await actions.addEntry("expenses", { amount: bill.amount, category: CATEGORIES.includes(bill.category) ? bill.category : "Other", description: bill.name, date: day });
      toast(t("{amount} added to expenses", { amount: rupees(bill.amount) }));
    } catch (error) { toast(say(error)); }
  };
  const again = (bill) => setForm({ start: { ...bill, due_date: bill.due_date ? nextDue(bill.due_date, "Monthly") : "" }, id: null });
  const tools = (bill) => (
    <span className="tools">
      <button type="button" className="icon-button" onClick={() => setForm({ start: bill, id: bill.id })} aria-label={t("Change {name}", { name: bill.name })}><Icon name="edit" /></button>
      <button type="button" className="icon-button" onClick={() => removeRow("bills", bill)} aria-label={t("Delete {name}", { name: bill.name })}><Icon name="trash" /></button>
    </span>
  );
  return (
    <Page title={t("Bills")} actions={<button type="button" className="button main-action" onClick={() => setForm({ start: { due_date: day }, id: null })}><Icon name="plus" />{t("Add bill")}</button>}>
      {!bills.length ? <Empty title={t("No bills yet")} action={<button type="button" className="button" onClick={() => setForm({ start: { due_date: day }, id: null })}>{t("Add bill")}</button>}>{t("Add a bill with its due date. It shows in Alerts three days before, and Home sets the money aside.")}</Empty> : (
        <>
          <Figures items={[[t("To pay"), rupees(total(open))], [t("Late"), rupees(total(open.filter((b) => b.due_date && b.due_date < day))), open.some((b) => b.due_date && b.due_date < day) && "bad"]]} />
          <Section title={t("To pay")}>
            {open.length ? <ul className="lines">{open.map((b) => {
              const days = b.due_date ? daysBetween(day, b.due_date) : null;
              return <li key={b.id}><div className="row"><div className="what"><strong>{b.name}</strong><small className={days < 0 ? "bad" : days <= 3 && days !== null ? "warn" : ""}>{days === null ? t("No date") : days > 30 ? showDay(b.due_date, t.locale) : dueText(t, days)}</small></div><span className="amount num">{rupees(b.amount)}</span>{tools(b)}</div><div className="row-actions"><button type="button" className="button" onClick={() => pay(b)}><Icon name="check" />{t("Mark as paid")}</button></div></li>;
            })}</ul> : <p className="soft">{t("Everything is paid.")}</p>}
          </Section>
          {paid.length > 0 && <Section title={t("Paid")}><ul className="lines">{paid.map((b) => <li key={b.id}><div className="row"><div className="what"><strong>{b.name}</strong><small>{showDay(b.due_date, t.locale) || t("No date")}</small></div><span className="amount num">{rupees(b.amount)}</span>{tools(b)}</div><div className="row-actions"><button type="button" className="button quiet" onClick={() => record(b)}>{t("Add to expenses")}</button><button type="button" className="button quiet" onClick={() => again(b)}>{t("Repeat next month")}</button></div></li>)}</ul></Section>}
        </>
      )}
      {form && <FormDialog title={form.id ? t("Change bill") : t("Add bill")} submit={form.id ? t("Save changes") : t("Add bill")} fields={FIELDS} start={form.start} onClose={() => setForm(null)} onSave={(v) => actions.save("bills", form.id, form.id ? v : { ...v, is_paid: false })} />}
    </Page>
  );
}

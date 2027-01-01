import { useMemo, useState } from "react";
import { actions, useRows } from "../data/index.js";
import { daysBetween, nextDue, showDay, today } from "../lib/dates.js";
import { rupees, total } from "../lib/money.js";
import { CATEGORIES } from "../lib/summary.js";
import { m, useT } from "../i18n/index.js";
import { rises } from "../lib/rises.js";
import { dueText, riseText } from "../ui/Alerts.jsx";
import { removeRow } from "../ui/EntryDialog.jsx";
import { Emoji, Tile } from "../ui/emoji.jsx";
import { FormDialog } from "../ui/Form.jsx";
import { Empty, Hero, Page, Tools } from "../ui/Page.jsx";
import { say } from "../ui/say.js";
import { toast } from "../ui/toast.jsx";

export const BILL_TYPES = [m("Utilities"), m("Rent"), m("Insurance"), m("Subscription"), m("EMI"), m("Other")];
const FIELDS = [
  { name: "name", label: m("Name"), type: "text", required: true, focus: true, max: 80 },
  { name: "amount", label: m("Amount"), type: "money", required: true },
  { name: "due_date", label: m("Due date"), type: "date", required: true },
  { name: "category", label: m("Category"), type: "select", icons: true, options: BILL_TYPES },
];

export default function Bills() {
  const t = useT();
  const bills = useRows("bills");
  const expenses = useRows("expenses");
  const [form, setForm] = useState(null);
  const day = today();
  const higher = useMemo(() => new Map(rises({ bills, expenses }, day).filter((x) => x.bill).map((x) => [x.bill, x])), [bills, expenses, day]);
  const note = (bill) => { const x = higher.get(bill.id); return x && <small className="warn">{riseText(t, { fixed: x.kind === "price", more: x.more })}</small>; };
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
  const tools = (bill) => <Tools name={bill.name} onEdit={() => setForm({ start: bill, id: bill.id })} onDelete={() => removeRow("bills", bill)} />;
  const late = open.filter((b) => b.due_date && b.due_date < day);
  return (
    <Page title={t("Bills")} hero={bills.length > 0 && <Hero label={t("To pay")} value={rupees(total(open))}><p>{late.length ? <>{t("Late")}: <span className="num">{rupees(total(late))}</span></> : t("Unpaid bills: {count}", { count: open.length })}</p></Hero>}
      actions={<button type="button" className="button main-action" onClick={() => setForm({ start: { due_date: day }, id: null })}><Emoji>➕</Emoji>{t("Add bill")}</button>}>
      {!bills.length ? <Empty icon="📅" title={t("No bills yet")}>{t("Add a bill with its due date. It shows in Alerts three days before, and Home sets the money aside.")}</Empty> : (
        <>
          <h2 className="heading">{t("To pay")}</h2>
          {open.length ? <ul className="cards">{open.map((b) => {
            const days = b.due_date ? daysBetween(day, b.due_date) : null;
            const soon = days !== null && days <= 3;
            return (
              <li key={b.id} className={soon ? "urgent" : ""}><div className="row">
                <button type="button" className="tick" onClick={() => pay(b)} aria-label={t("Mark as paid")}><i>✓</i></button>
                <div className="what"><strong>{b.name}</strong><small>{t(b.category || "Other")} • <span className={days < 0 ? "bad" : soon ? "warn" : ""}>{days === null ? t("No date") : days > 30 ? showDay(b.due_date, t.locale) : dueText(t, days)}{soon && <Emoji> ⚠️</Emoji>}</span></small>{note(b)}</div>
                <span className="amount num out">{rupees(b.amount)}</span>{tools(b)}</div></li>
            );
          })}</ul> : <p className="note">{t("Everything is paid.")}</p>}
          {paid.length > 0 && <><h2 className="heading" style={{ marginTop: 20 }}>{t("Paid")}</h2><ul className="cards">{paid.map((b) => (
            <li key={b.id} className="done"><div className="row"><Tile>✅</Tile><div className="what"><strong>{b.name}</strong><small>{t(b.category || "Other")} • {showDay(b.due_date, t.locale) || t("No date")}</small>{note(b)}</div><span className="amount num in">{rupees(b.amount)}</span>{tools(b)}</div>
              <div className="row-actions"><button type="button" className="button" onClick={() => record(b)}>{t("Add to expenses")}</button><button type="button" className="button" onClick={() => again(b)}>{t("Repeat next month")}</button></div></li>))}</ul></>}
        </>
      )}
      {form && <FormDialog title={form.id ? t("Change bill") : t("Add bill")} submit={form.id ? t("Save changes") : t("Add bill")} fields={FIELDS} start={form.start} onClose={() => setForm(null)} onSave={(v) => actions.save("bills", form.id, form.id ? v : { ...v, is_paid: false })} />}
    </Page>
  );
}

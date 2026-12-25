import { useState } from "react";
import { actions, useRows } from "../data/index.js";
import { daysBetween, showDay, today } from "../lib/dates.js";
import { add, percent, rupees } from "../lib/money.js";
import { m, useT } from "../i18n/index.js";
import { removeRow } from "../ui/EntryDialog.jsx";
import { FormDialog } from "../ui/Form.jsx";
import { Icon } from "../ui/icons.jsx";
import { Empty, Meter, Page } from "../ui/Page.jsx";
import { toast } from "../ui/toast.jsx";

const FIELDS = [
  { name: "name", label: m("What for"), type: "text", required: true, focus: true, max: 80 },
  { name: "target", label: m("Amount needed"), type: "money", required: true },
  { name: "saved", label: m("Saved so far"), type: "money", zero: true },
  { name: "deadline", label: m("By when"), type: "date" },
];
/** What to put away each month to be on time. */
export function perMonth(goal, day) {
  const left = add(goal.target, -goal.saved);
  if (left <= 0 || !goal.deadline || goal.deadline <= day) return null;
  return Math.ceil(left / Math.max(daysBetween(day, goal.deadline) / 30.44, 1));
}

export default function Goals() {
  const t = useT();
  const goals = useRows("goals");
  const [form, setForm] = useState(null);
  const [money, setMoney] = useState(null);
  const day = today();
  return (
    <Page title={t("Goals")} actions={<button type="button" className="button main-action" onClick={() => setForm({ start: {}, id: null })}><Icon name="plus" />{t("Add goal")}</button>}>
      {!goals.length ? <Empty title={t("No goals yet")}>{t("Name something you are saving for. With a date, Spendly works out how much to put away each month.")}</Empty> : (
        <ul className="lines">{goals.map((g) => {
          const [done, monthly] = [g.saved >= g.target, perMonth(g, day)];
          return (
            <li key={g.id} style={{ padding: "0.875rem 0 1rem" }}>
              <div className="row"><div className="what"><strong>{g.name}</strong><small className={!done && g.deadline && g.deadline < day ? "bad" : ""}>{done ? t("Reached") : monthly ? t("{amount} a month until {date}", { amount: rupees(monthly), date: showDay(g.deadline, t.locale) }) : g.deadline ? showDay(g.deadline, t.locale) : t("No date")}</small></div>
                <span className="amount num">{rupees(g.saved)} <span className="soft">{t("of {amount}", { amount: rupees(g.target) })}</span></span>
                <span className="tools"><button type="button" className="icon-button" onClick={() => setForm({ start: g, id: g.id })} aria-label={t("Change {name}", { name: g.name })}><Icon name="edit" /></button><button type="button" className="icon-button" onClick={() => removeRow("goals", g)} aria-label={t("Delete {name}", { name: g.name })}><Icon name="trash" /></button></span></div>
              <Meter plain value={percent(g.saved, g.target)} label={g.name} />
              {!done && <div className="row-actions"><button type="button" className="button" onClick={() => setMoney(g)}><Icon name="plus" />{t("Add money")}</button></div>}
            </li>
          );
        })}</ul>
      )}
      {form && <FormDialog title={form.id ? t("Change goal") : t("Add goal")} submit={form.id ? t("Save changes") : t("Add goal")} fields={FIELDS} start={form.start} onClose={() => setForm(null)} onSave={(v) => actions.save("goals", form.id, v)} />}
      {money && <FormDialog title={t("Add money to {name}", { name: money.name })} submit={t("Add money")} fields={[{ name: "amount", label: m("Amount"), type: "money", required: true, big: true, focus: true }]} onClose={() => setMoney(null)}
        onSave={async ({ amount }) => { await actions.save("goals", money.id, { saved: add(money.saved, amount) }); toast(t("{amount} saved", { amount: rupees(amount) })); }} />}
    </Page>
  );
}

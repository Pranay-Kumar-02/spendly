import { useState } from "react";
import { actions, useRows } from "../data/index.js";
import { daysBetween, today } from "../lib/dates.js";
import { add, percent, rupees, total } from "../lib/money.js";
import { m, useT } from "../i18n/index.js";
import { dueText } from "../ui/Alerts.jsx";
import { removeRow } from "../ui/EntryDialog.jsx";
import { FormDialog } from "../ui/Form.jsx";
import { Icon } from "../ui/icons.jsx";
import { Empty, Figures, Meter, Page, Section } from "../ui/Page.jsx";

const FIELDS = [
  { name: "card_name", label: m("Card name"), type: "text", required: true, focus: true, max: 60, hint: m("Any name you like. Never enter the card number.") },
  { name: "bank", label: m("Bank"), type: "text", max: 60 },
  { name: "limit", label: m("Credit limit"), type: "money", required: true },
  { name: "used", label: m("Used"), type: "money", zero: true, check: (v, all) => (v > all.limit * 1.5 ? m("This is far above the limit. Check both amounts.") : null) },
  { name: "due_amount", label: m("Amount due"), type: "money", zero: true },
  { name: "due_date", label: m("Due date"), type: "date" },
];

export default function Cards() {
  const t = useT();
  const cards = useRows("creditcards");
  const [form, setForm] = useState(null);
  const day = today();
  const [limit, used] = [total(cards, "limit"), total(cards, "used")];
  return (
    <Page title={t("Credit cards")} actions={<button type="button" className="button main-action" onClick={() => setForm({ start: {}, id: null })}><Icon name="plus" />{t("Add card")}</button>}>
      {!cards.length ? <Empty title={t("No cards yet")}>{t("Add a card's limit and what is due. Payments show in Alerts three days before. Card numbers are never asked for.")}</Empty> : (
        <>
          <Figures items={[[t("Due"), rupees(total(cards, "due_amount"))], [t("Used"), rupees(used)], [t("Available"), rupees(Math.max(add(limit, -used), 0))], [t("Share used"), `${Math.round(percent(used, limit))}%`, percent(used, limit) > 90 ? "bad" : percent(used, limit) > 30 && "warn"]]} />
          <p className="soft small" style={{ marginTop: "0.75rem" }}>{t("Banks like to see less than 30% of the limit used.")}</p>
          <Section title={t("Your cards")}>
            <ul className="lines">{cards.map((c) => {
              const share = percent(c.used, c.limit);
              const days = c.due_amount > 0 && c.due_date ? daysBetween(day, c.due_date) : null;
              return (
                <li key={c.id} style={{ padding: "0.625rem 0 1rem" }}>
                  <div className="row"><div className="what"><strong>{c.card_name}</strong><small>{c.bank}{c.bank && days !== null && t.comma}{days !== null && <span className={days < 0 ? "bad" : days <= 3 ? "warn" : ""}>{dueText(t, days)}</span>}</small></div><span className="amount num">{rupees(c.due_amount)}</span>
                    <span className="tools"><button type="button" className="icon-button" onClick={() => setForm({ start: c, id: c.id })} aria-label={t("Change {name}", { name: c.card_name })}><Icon name="edit" /></button><button type="button" className="icon-button" onClick={() => removeRow("creditcards", c)} aria-label={t("Delete {name}", { name: c.card_name })}><Icon name="trash" /></button></span></div>
                  <Meter value={share} label={t("Share used")} /><p className="soft small num" style={{ marginTop: "0.375rem" }}>{t("{used} of {limit} used", { used: rupees(c.used), limit: rupees(c.limit) })} ({Math.round(share)}%){share > 100 && <span className="bad"> {t("Over the limit")}</span>}</p>
                </li>
              );
            })}</ul>
          </Section>
        </>
      )}
      {form && <FormDialog title={form.id ? t("Change card") : t("Add card")} submit={form.id ? t("Save changes") : t("Add card")} fields={FIELDS} start={form.start} onClose={() => setForm(null)} onSave={(v) => actions.save("creditcards", form.id, v)} />}
    </Page>
  );
}

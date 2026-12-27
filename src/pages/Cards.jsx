import { useState } from "react";
import { actions, useRows } from "../data/index.js";
import { daysBetween, today } from "../lib/dates.js";
import { add, percent, rupees, total } from "../lib/money.js";
import { m, useT } from "../i18n/index.js";
import { dueText } from "../ui/Alerts.jsx";
import { removeRow } from "../ui/EntryDialog.jsx";
import { Emoji } from "../ui/emoji.jsx";
import { FormDialog } from "../ui/Form.jsx";
import { Empty, Figures, Meter, Page, Tools } from "../ui/Page.jsx";

const FIELDS = [
  { name: "card_name", label: m("Card name"), type: "text", required: true, focus: true, max: 60, hint: m("Any name you like. Never enter the card number.") },
  { name: "bank", label: m("Bank"), type: "text", max: 60 },
  { name: "limit", label: m("Credit limit"), type: "money", required: true },
  { name: "used", label: m("Used"), type: "money", zero: true, check: (v, all) => (v > all.limit * 1.5 ? m("This is far above the limit. Check both amounts.") : null) },
  { name: "due_amount", label: m("Amount due"), type: "money", zero: true },
  { name: "due_date", label: m("Due date"), type: "date" },
];

const COLOURS = [["#7C3AED", "#5B21B6"], ["#BE185D", "#9D174D"], ["#047857", "#065F46"], ["#2563EB", "#1E40AF"], ["#B45309", "#92400E"]];

export default function Cards() {
  const t = useT();
  const cards = useRows("creditcards");
  const [form, setForm] = useState(null);
  const day = today();
  const [limit, used] = [total(cards, "limit"), total(cards, "used")];
  return (
    <Page title={t("Credit cards")} hero={cards.length > 0 && <Figures items={[[t("Credit limit"), rupees(limit), "purple"], [t("Used"), rupees(used), "red"], [t("Due"), rupees(total(cards, "due_amount")), "amber"]]} />}
      actions={<button type="button" className="button main-action" onClick={() => setForm({ start: {}, id: null })}><Emoji>💳</Emoji>{t("Add card")}</button>}>
      {!cards.length ? <Empty icon="💳" title={t("No cards yet")}>{t("Add a card's limit and what is due. Payments show in Alerts three days before. Card numbers are never asked for.")}</Empty> : (
        <>
          <p className="note">{t("Share used")}: {Math.round(percent(used, limit))}%. {t("Banks like to see less than 30% of the limit used.")}</p>
          <ul className="cards">{cards.map((c, i) => {
            const share = percent(c.used, c.limit);
            const days = c.due_amount > 0 && c.due_date ? daysBetween(day, c.due_date) : null;
            const [c1, c2] = COLOURS[i % COLOURS.length];
            return (
              <li key={c.id} className="has-bank">
                <div className="bank" style={{ "--c1": c1, "--c2": c2 }}><small>{c.bank || t("Credit card")}</small><strong>{c.card_name}</strong>
                  <dl><div><dt>{t("Credit limit")}</dt><dd className="num">{rupees(c.limit)}</dd></div><div><dt>{t("Available")}</dt><dd className="num">{rupees(Math.max(add(c.limit, -c.used), 0))}</dd></div><div><dt>{t("Due")}</dt><dd className="num">{rupees(c.due_amount)}</dd></div></dl></div>
                <div className="ends-of"><span className="num">{t("{used} of {limit} used", { used: rupees(c.used), limit: rupees(c.limit) })}</span><strong className={share > 70 ? "bad" : "good"}>{Math.round(share)}%</strong></div>
                <Meter value={share} label={t("Share used")} />
                <div className="row"><div className="what"><small><Emoji>📅 </Emoji>{days === null ? t("Nothing due") : <span className={days < 0 ? "bad" : days <= 3 ? "warn" : ""}>{dueText(t, days)}</span>}{share > 100 && <span className="bad"> • {t("Over the limit")}</span>}</small></div>
                  <Tools name={c.card_name} onEdit={() => setForm({ start: c, id: c.id })} onDelete={() => removeRow("creditcards", c)} /></div>
              </li>
            );
          })}</ul>
        </>
      )}
      {form && <FormDialog title={form.id ? t("Change card") : t("Add card")} submit={form.id ? t("Save changes") : t("Add card")} fields={FIELDS} start={form.start} onClose={() => setForm(null)} onSave={(v) => actions.save("creditcards", form.id, v)} />}
    </Page>
  );
}

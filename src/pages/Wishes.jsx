import { useMemo, useState } from "react";
import { actions, useData, useRows } from "../data/index.js";
import { keepUsed } from "../lib/accounts.js";
import { addDays, daysBetween, showDay, today } from "../lib/dates.js";
import { afford } from "../lib/forecast.js";
import { withHelpers } from "../lib/helpers.js";
import { parseAmount, rupees } from "../lib/money.js";
import { WAITS, sortWishes, waitFor } from "../lib/wishes.js";
import { m, useT } from "../i18n/index.js";
import { accountField } from "../ui/account.js";
import { categoryField, useCategories } from "../ui/category.js";
import { removeRow } from "../ui/EntryDialog.jsx";
import { Emoji, Tile } from "../ui/emoji.jsx";
import { verdictText } from "../ui/Forecast.jsx";
import { FormDialog } from "../ui/Form.jsx";
import { Empty, Hero, Page, Tools } from "../ui/Page.jsx";
import { say } from "../ui/say.js";
import { toast } from "../ui/toast.jsx";

const NAME = { name: "name", label: m("What would you like?"), type: "text", required: true, focus: true, max: 80 };
const PRICE = { name: "price", label: m("Price"), type: "money", required: true };
const AUTO = "auto";

function Buy({ wish, onClose }) {
  const t = useT();
  const accounts = useRows("accounts");
  const fields = [
    { name: "amount", label: m("What it cost"), type: "money", required: true, big: true, focus: true },
    categoryField(useCategories()),
    { name: "date", label: m("Date"), type: "date", required: true },
    ...accountField(accounts, t),
  ];
  const save = async ({ amount, category, date, account_id }) => {
    await actions.save("wishes", wish.id, { state: "bought", done_on: date });
    keepUsed("expenses", account_id);
    // The wish is settled already, so a refused expense is said, and the form is not sent again.
    try { await actions.addEntry("expenses", { amount, category, date, description: wish.name, ...(account_id && { account_id }) }); toast(t("{amount} added to expenses", { amount: rupees(amount) })); } catch (error) { toast(say(error)); }
  };
  return <FormDialog title={wish.name} submit={t("Add to expenses")} fields={fields} start={{ amount: wish.price, category: "Shopping", date: today() }} onClose={onClose} onSave={save} />;
}

/** What the forecast says about the price, in one line. */
function Fits({ price }) {
  const t = useT();
  const rows = useData((s) => s.rows);
  const budget = useData((s) => s.budget.total);
  const day = today();
  const a = useMemo(() => afford({ price, rows: withHelpers(rows, day), budget, today: day }), [price, rows, budget, day]);
  if (!a || a.verdict === "unknown") return null;
  const [tone, head, text] = verdictText(t, a);
  return <p className="verdict" style={{ marginTop: 10 }}>{t("Can I afford it?")} <strong className={tone}>{head}</strong> {text}</p>;
}

export default function Wishes() {
  const t = useT();
  const wishes = useRows("wishes");
  const [form, setForm] = useState(null);
  const [buy, setBuy] = useState(null);
  const day = today();
  const { waiting, past, kept } = sortWishes(wishes, day);
  const names = { [AUTO]: t("By the price"), ...Object.fromEntries(WAITS.map((n) => [n, t("{count} days", { count: n })])) };
  const save = ({ name, price, wait }) => actions.save("wishes", null, { name, price, wait_until: addDays(day, wait === AUTO ? waitFor(price) : Number(wait)) });
  const drop = async (w) => {
    try {
      await actions.save("wishes", w.id, { state: "dropped", done_on: day });
      toast(t("{amount} kept", { amount: rupees(w.price) }), { undo: () => actions.save("wishes", w.id, { state: "waiting", done_on: null }).catch((e) => toast(say(e))) });
    } catch (error) { toast(say(error)); }
  };
  const until = (w) => { const left = daysBetween(day, w.wait_until); return left <= 0 ? t("The wait is over. Do you still want it?") : left === 1 ? t("Wait until tomorrow") : t("Wait {count} more days", { count: left }); };
  return (
    <Page title={t("Wish list")} hero={kept > 0 && <Hero label={t("Kept by waiting")} value={rupees(kept)}><p>{t("What the things cost that you did not want any more.")}</p></Hero>}
      actions={<button type="button" className="button main-action" onClick={() => setForm("new")}><Emoji>🌠</Emoji>{t("Add a wish")}</button>}>
      {!wishes.length ? <Empty icon="🌠" title={t("No wishes yet")}>{t("Seen something you like? Put it here first and wait a few days. Many wishes pass by themselves, and the money stays yours.")}</Empty>
        : <ul className="cards">{waiting.map((w) => (
          <li key={w.id} className={w.wait_until <= day ? "urgent" : ""}>
            <div className="row"><Tile>🌠</Tile><div className="what"><strong>{w.name}</strong><small className={w.wait_until <= day ? "warn" : ""}>{until(w)}</small></div><span className="amount num">{rupees(w.price)}</span><Tools name={w.name} onEdit={() => setForm(w)} onDelete={() => removeRow("wishes", w)} /></div>
            <Fits price={w.price} />
            <div className="row-actions"><button type="button" className="button" onClick={() => drop(w)}>{t("No longer want it")}</button><button type="button" className="button" onClick={() => setBuy(w)}>{t("Bought it")}</button></div>
          </li>))}</ul>}
      {past.length > 0 && <><h2 className="heading" style={{ marginTop: 20 }}>{t("Decided")}</h2><ul className="cards">{past.slice(0, 30).map((w) => <li key={w.id} className="done"><div className="row"><Tile>{w.state === "dropped" ? "🐷" : "🛍️"}</Tile><div className="what"><strong>{w.name}</strong><small>{w.state === "dropped" ? t("Not bought") : t("Bought")}{w.done_on && ` • ${showDay(w.done_on, t.locale)}`}</small></div><span className={`amount num ${w.state === "dropped" ? "in" : ""}`}>{rupees(w.price)}</span><Tools name={w.name} onDelete={() => removeRow("wishes", w)} /></div></li>)}</ul></>}
      {form === "new" && <FormDialog title={t("Add a wish")} submit={t("Add a wish")} onClose={() => setForm(null)} onSave={save} fields={[NAME, PRICE, { name: "wait", label: m("How long to wait"), type: "select", optional: false, options: [AUTO, ...WAITS.map(String)], names }]}>
        {({ price, wait }) => { const value = parseAmount(price); return wait === AUTO && value !== null && <p className="soft small" aria-live="polite">{t("Until {day}: the more it costs, the longer the wait.", { day: showDay(addDays(day, waitFor(value)), t.locale) })}</p>; }}
      </FormDialog>}
      {form?.id && <FormDialog title={t("Change {name}", { name: form.name })} submit={t("Save changes")} start={form} onClose={() => setForm(null)} onSave={(v) => actions.save("wishes", form.id, v)} fields={[NAME, PRICE, { name: "wait_until", label: m("Wait until"), type: "date", required: true }]} />}
      {buy && <Buy wish={buy} onClose={() => setBuy(null)} />}
    </Page>
  );
}

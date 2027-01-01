import { useMemo, useState, useSyncExternalStore } from "react";
import { actions, useRows } from "../data/index.js";
import { today } from "../lib/dates.js";
import { doubt, usualEntries } from "../lib/habits.js";
import { parseAmount, rupees } from "../lib/money.js";
import { CATEGORIES, INCOME_TYPES } from "../lib/summary.js";
import { m, t as now, useT } from "../i18n/index.js";
import { Dialog } from "./Dialog.jsx";
import { Emoji, emojiOf } from "./emoji.jsx";
import { Form } from "./Form.jsx";
import { Talk } from "./Talk.jsx";
import { Segment } from "./Page.jsx";
import { say } from "./say.js";
import { SplitDialog } from "./Split.jsx";
import { toast } from "./toast.jsx";

// The app icon has shortcuts that open the form at once. A shared text comes after the #.
const wanted = new URLSearchParams(globalThis.location?.search).get("add");
let open = ["expenses", "income", "talk"].includes(wanted) ? { kind: wanted, row: null, text: new URLSearchParams(globalThis.location.hash.slice(1)).get("text") || "" } : null;
if (open) history.replaceState(null, "", location.pathname);
const listeners = new Set();
const set = (value) => { open = value; listeners.forEach((f) => f()); };
export const openAdd = (kind = "expenses", text = "") => set({ kind, row: null, text });
export const openEdit = (kind, row) => set({ kind, row });

const fieldsOf = (kind, row) => {
  const [name, label, known] = kind === "expenses" ? ["category", m("Category"), CATEGORIES] : ["type", m("Type"), INCOME_TYPES];
  const options = row?.[name] && !known.includes(row[name]) ? [...known, row[name]] : known;
  return [
    { name: "amount", label: m("Amount"), type: "money", required: true, big: true, focus: true },
    { name, label, type: "select", icons: true, options, start: kind === "expenses" ? "Food" : "Salary" },
    { name: "description", label: m("Note"), type: "text" },
    { name: "date", label: m("Date"), type: "date", required: true, start: today() },
  ];
};

/** Deletes a row and offers to put it back. */
export async function removeRow(table, row, text = now("Deleted")) {
  try {
    const undo = await actions.remove(table, row);
    toast(text, { undo: () => undo().catch((error) => toast(say(error))) });
  } catch (error) { toast(say(error)); }
}

/** What this person adds often, saved with one tap. */
function Usual({ onDone }) {
  const t = useT();
  const expenses = useRows("expenses");
  const [busy, setBusy] = useState(false);
  const [list] = useState(() => usualEntries(expenses, today(), new Date().getHours()));
  if (!list.length) return null;
  const add = async ({ category, description, amount }) => {
    setBusy(true);
    try {
      const { waiting, row } = await actions.addEntry("expenses", { category, description, amount, date: today() });
      if (waiting) toast(t("Saved on this device. It is sent when you're online."));
      else toast(t("{amount} saved", { amount: rupees(amount) }), { undo: () => actions.remove("expenses", row).catch((error) => toast(say(error))) });
      onDone();
    } catch (error) { toast(say(error)); setBusy(false); }
  };
  return (
    <div role="group" aria-label={t("Your usual entries, saved with one tap:")}>
      <p className="soft small" style={{ marginBottom: 8 }}>{t("Your usual entries, saved with one tap:")}</p>
      <div className="choices row-of">{list.map((x) => <button key={x.key} type="button" disabled={busy} onClick={() => add(x)}><Emoji>{emojiOf(x.category)}</Emoji>&nbsp;{x.description || t(x.category)}&nbsp;<strong className="num">{rupees(x.amount)}</strong></button>)}</div>
    </div>
  );
}
/** Says so when the entry is there already, or the amount looks like a slip. It never stops anybody. */
function Doubt({ values }) {
  const t = useT();
  const expenses = useRows("expenses");
  const { amount, category, description, date } = values;
  const found = useMemo(() => doubt({ amount: parseAmount(amount), category, description, date }, expenses, today()), [amount, category, description, date, expenses]);
  return (
    <div aria-live="polite">{found && <p className="notice">{found.kind === "double" ? t("The same amount is already recorded for this day.") : t("Much more than usual here: the most so far was {amount}. Is it right?", { amount: rupees(found.most) })}</p>}</div>
  );
}

function Entry({ start }) {
  const t = useT();
  const { row } = start;
  const [kind, setKind] = useState(start.kind);
  const [split, setSplit] = useState(false);
  const close = () => set(null);
  const save = async (values) => {
    if (row) await actions.save(kind, row.id, values);
    else {
      const { waiting } = await actions.addEntry(kind, values);
      toast(waiting ? t("Saved on this device. It is sent when you're online.") : t("{amount} saved", { amount: rupees(values.amount) }));
    }
    close();
  };
  if (split) return <SplitDialog row={row} onClose={close} />;
  const title = row ? (kind === "expenses" ? t("Change expense") : t("Change income")) : kind === "expenses" ? t("Add expense") : t("Add income");
  return (
    <Dialog title={row ? title : t("Quick Add")} onClose={close} wide={kind === "talk"}>
      {!row && <Segment className="toggle" label={t("Kind of entry")} value={kind} onChange={setKind} options={[["expenses", <><Emoji>💸</Emoji> {t("Expense")}</>, "out"], ["income", <><Emoji>💰</Emoji> {t("Income")}</>, "in"], ["talk", <><Emoji>✨</Emoji> {t("Several at once")}</>]]} />}
      {!row && kind === "expenses" && <Usual onDone={close} />}
      {kind === "talk" ? <Talk onDone={close} focus start={start.text} /> : <Form key={kind} fields={fieldsOf(kind, row)} start={row || {}} submit={<><Emoji>💾</Emoji> {row ? t("Save changes") : title}</>} onSave={save} onClose={close}>
        {(values) => kind === "expenses" && (!row ? <Doubt values={values} /> : !row.waiting && <button type="button" className="button" onClick={() => setSplit(true)}><Emoji>👥</Emoji> {t("Split with friends")}</button>)}
      </Form>}
    </Dialog>
  );
}
export function EntryDialog() {
  const start = useSyncExternalStore((f) => { listeners.add(f); return () => listeners.delete(f); }, () => open);
  return start && <Entry key={start.text} start={start} />;
}

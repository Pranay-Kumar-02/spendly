import { useMemo, useState, useSyncExternalStore } from "react";
import { actions, useData, useRows } from "../data/index.js";
import { keepUsed, lastUsed } from "../lib/accounts.js";
import { today } from "../lib/dates.js";
import { shareIt } from "../lib/family.js";
import { doubt, usualEntries } from "../lib/habits.js";
import { parseAmount, rupees } from "../lib/money.js";
import { INCOME_TYPES } from "../lib/summary.js";
import { offered, runningTrip, tripFor } from "../lib/trips.js";
import { m, t as now, useT } from "../i18n/index.js";
import { accountField } from "./account.js";
import { categoryField, useCategories } from "./category.js";
import { Dialog } from "./Dialog.jsx";
import { Emoji, emojiOf } from "./emoji.jsx";
import { Form } from "./Form.jsx";
import { Scan } from "./Scan.jsx";
import { Talk } from "./Talk.jsx";
import { Segment } from "./Page.jsx";
import { say } from "./say.js";
import { RefundDialog, SplitDialog } from "./Split.jsx";
import { toast } from "./toast.jsx";

// The app icon has shortcuts that open the form at once. A shared text comes after the #.
const wanted = new URLSearchParams(globalThis.location?.search).get("add");
let open = ["expenses", "income", "talk"].includes(wanted) ? { kind: wanted, row: null, text: new URLSearchParams(globalThis.location.hash.slice(1)).get("text") || "" } : null;
if (open) history.replaceState(null, "", location.pathname);
const listeners = new Set();
const set = (value) => { open = value; listeners.forEach((f) => f()); };
export const openAdd = (kind = "expenses", text = "", date = null) => set({ kind, row: null, text, date });
export const openEdit = (kind, row) => set({ kind, row });

const fieldsOf = (kind, row, accounts, trips, t, date, categories, family) => {
  const types = row?.type && !INCOME_TYPES.includes(row.type) ? [...INCOME_TYPES, row.type] : INCOME_TYPES;
  return [
    { name: "amount", label: m("Amount"), type: "money", required: true, big: true, focus: true },
    kind === "expenses" ? categoryField(categories) : { name: "type", label: m("Type"), type: "select", icons: true, options: types, start: "Salary" },
    { name: "description", label: m("Note"), type: "text" },
    { name: "date", label: m("Date"), type: "date", required: true, start: date },
    ...accountField(accounts, t, kind, row ? "" : undefined),
    ...(kind === "expenses" && trips.length ? [{ name: "trip_id", label: m("Trip or event"), type: "select", optional: false, options: ["", ...trips.map((x) => x.id)], names: { "": t("None"), ...Object.fromEntries(trips.map((x) => [x.id, `🧳 ${x.name}`])) }, start: row ? "" : runningTrip(trips, date)?.id ?? "" }] : []),
    ...(kind === "expenses" && family ? [{ name: "family_id", label: m("Counts for"), type: "select", optional: false, options: ["", family.id], names: { "": t("Only me"), [family.id]: `🏡 ${family.name}` }, start: row ? "" : undefined, from: (v) => shareIt(family, { category: v.category, date: v.date }).family_id ?? "" }] : []),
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
  const accounts = useRows("accounts");
  const trips = useRows("trips");
  const [busy, setBusy] = useState(false);
  const [list] = useState(() => usualEntries(expenses, today(), new Date().getHours()));
  if (!list.length) return null;
  const add = async ({ category, description, amount }) => {
    setBusy(true);
    try {
      const { waiting, row } = await actions.addEntry("expenses", { category, description, amount, date: today(), ...(accounts.length && { account_id: lastUsed("expenses", accounts) || null }), ...(trips.length && { trip_id: tripFor(trips, { date: today(), category }) }) });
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
  const [bill, setBill] = useState(null);
  const accounts = useRows("accounts");
  const categories = useCategories();
  const family = useData((s) => s.family);
  const allTrips = useRows("trips");
  const trips = useMemo(() => offered(allTrips, today(), row?.trip_id), [allTrips, row]);
  const close = () => set(null);
  const save = async (values) => {
    if ("account_id" in values) {
      if (!row) keepUsed(kind, values.account_id);
      values.account_id ||= null;
    }
    if ("trip_id" in values) values.trip_id ||= null;
    if ("family_id" in values) values.family_id ||= null;
    if (row) await actions.save(kind, row.id, values);
    else {
      const { waiting } = await actions.addEntry(kind, values);
      toast(waiting ? t("Saved on this device. It is sent when you're online.") : t("{amount} saved", { amount: rupees(values.amount) }));
    }
    close();
  };
  if (split === "refund") return <RefundDialog row={row} onClose={close} />;
  if (split) return <SplitDialog row={row} onClose={close} />;
  const title = row ? (kind === "expenses" ? t("Change expense") : t("Change income")) : kind === "expenses" ? t("Add expense") : t("Add income");
  return (
    <Dialog title={row ? title : t("Quick Add")} onClose={close} wide={kind === "talk"}>
      {!row && <Segment className="toggle" label={t("Kind of entry")} value={kind} onChange={setKind} options={[["expenses", <><Emoji>💸</Emoji> {t("Expense")}</>, "out"], ["income", <><Emoji>💰</Emoji> {t("Income")}</>, "in"], ["talk", <><Emoji>✨</Emoji> {t("Several at once")}</>]]} />}
      {!row && kind === "expenses" && <>{!bill && !start.date && <Usual onDone={close} />}<Scan bill={bill} onBill={setBill} /></>}
      {kind === "talk" ? <Talk onDone={close} focus start={start.text} /> : <Form key={kind === "expenses" && bill ? `bill-${bill.id}` : kind} fields={fieldsOf(kind, row, accounts, trips, t, start.date || today(), categories, family)} start={row || (kind === "expenses" && bill ? { ...bill, amount: bill.amount ?? "", account_id: lastUsed(kind, accounts) } : {})} submit={<><Emoji>💾</Emoji> {row ? t("Save changes") : title}</>} onSave={save} onClose={close}>
        {(values) => kind === "expenses" && (!row ? <Doubt values={values} /> : !row.waiting && <div className="row-actions" style={{ marginTop: 0 }}><button type="button" className="button" onClick={() => setSplit(true)}><Emoji>👥</Emoji> {t("Split with friends")}</button><button type="button" className="button" onClick={() => setSplit("refund")}><Emoji>📦</Emoji> {t("Money comes back")}</button></div>)}
      </Form>}
    </Dialog>
  );
}
const useOpen = () => useSyncExternalStore((f) => { listeners.add(f); return () => listeners.delete(f); }, () => open);
export const useAdding = () => Boolean(useOpen());
export function EntryDialog() {
  const start = useOpen();
  return start && <Entry key={start.text} start={start} />;
}

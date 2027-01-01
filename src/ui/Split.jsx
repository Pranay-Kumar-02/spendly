// The forms for a bill that is shared with friends.
import { actions, useRows } from "../data/index.js";
import { today } from "../lib/dates.js";
import { rupees } from "../lib/money.js";
import { PART, splitUp } from "../lib/shares.js";
import { CATEGORIES } from "../lib/summary.js";
import { tripFor } from "../lib/trips.js";
import { m, useT } from "../i18n/index.js";
import { FormDialog } from "./Form.jsx";
import { Figures } from "./Page.jsx";
import { toast } from "./toast.jsx";

const AMOUNT = { name: "amount", label: m("Amount"), type: "money", required: true, big: true };
const NOTE = { name: "description", label: m("Note"), type: "text" };
const DATE = { name: "date", label: m("Date"), type: "date", required: true };
const categoryOf = (row) => ({ name: "category", label: m("Category"), type: "select", icons: true, options: row?.category && !CATEGORIES.includes(row.category) ? [...CATEGORIES, row.category] : CATEGORIES, start: "Food" });
const WITH = {
  name: "people", label: m("With whom?"), type: "text", required: true, max: 500, hint: m("Names with commas between them. Add an amount if the shares are not equal: Ravi 500, Asha"),
  check: (text, all) => { const shares = splitUp(all.amount, text); return shares && !shares.fits ? m("These shares leave nothing for you. Check the amounts.") : !shares && all.amount > 0 ? "text" : null; },
};

/** Splits a new bill, or with `row` an expense that is there already. */
export function SplitDialog({ row, onClose, onDone = onClose }) {
  const t = useT();
  const trips = useRows("trips");
  const save = async ({ people, amount, ...values }) => {
    const { mine, others } = splitUp(amount, people);
    await actions.split({ row, expense: { ...values, amount: mine, ...(!row && trips.length && { trip_id: tripFor(trips, values) }) }, others });
    toast(t("Split. Your share is {amount}.", { amount: rupees(mine) }));
    onDone();
  };
  return (
    <FormDialog title={t("Split a bill")} submit={t("Split")} onClose={onClose} onSave={save} start={row || { date: today() }}
      fields={row ? [{ ...AMOUNT }, { ...WITH, focus: true }, categoryOf(row), NOTE, DATE] : [{ ...AMOUNT, focus: true }, WITH, categoryOf(), NOTE, DATE]}>
      {(values) => <Shares {...values} />}
    </FormDialog>
  );
}
function Shares({ amount, people }) {
  const t = useT();
  const shares = splitUp(Number(String(amount).replace(/[₹,\s]/g, "")), people);
  return (
    <div aria-live="polite">
      {shares?.fits && <Figures items={[[t("Your share"), rupees(shares.mine), "purple"], ...shares.others.map((x) => [x.person, rupees(x.amount)])]} />}
      <p className="soft small" style={{ marginTop: 8 }}>{t("Only your share counts as your expense. The rest waits under Split bills until it is paid back.")}</p>
    </div>
  );
}
/** Somebody else paid, so the own share is an expense that is still owed. */
export function OweDialog({ onClose }) {
  const t = useT();
  const trips = useRows("trips");
  const save = ({ person, ...expense }) => actions.split({ expense: { ...expense, ...(trips.length && { trip_id: tripFor(trips, expense) }) }, others: [{ person, amount: expense.amount }], toMe: false });
  return <FormDialog title={t("Someone paid for you")} submit={t("Save")} onClose={onClose} onSave={save} start={{ date: today() }}
    fields={[{ name: "person", label: m("Who paid?"), type: "text", required: true, focus: true, max: 80 }, { ...AMOUNT, label: m("Your share"), big: false }, categoryOf(), NOTE, DATE]} />;
}
const [GAVE, GOT] = [m("I lent money"), m("I borrowed money")];
/** Money between two people is neither an expense nor income, only something that is open. */
export function LendDialog({ onClose }) {
  const t = useT();
  const save = ({ way, person, amount, note, date }) => actions.save("shares", null, { person, amount, note, date, owed_to_me: way === GAVE, settled: false });
  return <FormDialog title={t("Lent or borrowed")} submit={t("Save")} onClose={onClose} onSave={save} start={{ date: today() }}
    intro={<span className="soft small">{t("This does not count as an expense or income. It waits here until it is paid back.")}</span>}
    fields={[{ name: "way", label: m("Lent or borrowed"), type: "choice", options: [GAVE, GOT] }, { ...AMOUNT, focus: true }, { name: "person", label: m("Who?"), type: "text", required: true, max: 80 }, { ...NOTE, name: "note" }, DATE]} />;
}
/** A part of what is open was paid. The rest stays. */
export function PartDialog({ who: { person, net }, onClose, onAll }) {
  const t = useT();
  const open = Math.abs(net);
  const save = async ({ amount, date }) => {
    if (amount === open) return onAll();
    await actions.save("shares", null, { person, amount, note: PART, date, owed_to_me: net < 0, settled: false });
    toast(t("{amount} saved", { amount: rupees(amount) }));
  };
  return <FormDialog title={t("Part payment")} submit={t("Save")} onClose={onClose} onSave={save} start={{ date: today() }}
    intro={t("{amount} is open with {name}.", { amount: rupees(open), name: person })}
    fields={[{ ...AMOUNT, focus: true, check: (amount) => (amount > open ? m("This is more than what is open.") : null) }, DATE]} />;
}

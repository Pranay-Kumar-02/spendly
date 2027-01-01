import { useMemo, useState } from "react";
import { actions, useRows } from "../data/index.js";
import { addDays, daysBetween, showDay, today } from "../lib/dates.js";
import { shareText } from "../lib/files.js";
import { rupees } from "../lib/money.js";
import { costs, inOrder, likely, maybe } from "../lib/trips.js";
import { m, useT } from "../i18n/index.js";
import { removeRow } from "../ui/EntryDialog.jsx";
import { Emoji, Tile, emojiOf } from "../ui/emoji.jsx";
import { FormDialog } from "../ui/Form.jsx";
import { Empty, Page, Tools } from "../ui/Page.jsx";
import { PickExpenses } from "../ui/Pick.jsx";
import { toast } from "../ui/toast.jsx";
import { TripMoney } from "../ui/Trip.jsx";

const SHORT = { day: "numeric", month: "short" };
const FIELDS = [
  { name: "name", label: m("Name"), type: "text", required: true, focus: true, max: 60, hint: m("For example a holiday, a wedding or a festival") },
  { name: "start_date", label: m("First day"), type: "date", required: true },
  { name: "end_date", label: m("Last day"), type: "date", required: true, check: (v, all) => (!all.start_date ? null : v < all.start_date ? m("The last day is before the first day.") : daysBetween(all.start_date, v) > 366 ? m("Choose at most one year.") : null) },
  { name: "budget", label: m("Budget"), type: "money", zero: true },
];

/** Ticks which expenses belong to the trip. Tickets from weeks before are in the list too. */
function Choose({ trip, onClose }) {
  const t = useT();
  const expenses = useRows("expenses");
  const trips = useRows("trips");
  const [list] = useState(() => maybe(trip, expenses, trips));
  return <PickExpenses title={trip.name} intro={t("Tick what belongs to it.")} none={t("No expenses were found around these days.")} list={list} start={likely(trip, list)} onClose={onClose}
    onSave={(on) => actions.pack(trip.id, list.filter((r) => on.has(r.id) && r.trip_id !== trip.id).map((r) => r.id), list.filter((r) => !on.has(r.id) && r.trip_id === trip.id).map((r) => r.id))} />;
}

export default function Trips() {
  const t = useT();
  const trips = useRows("trips");
  const expenses = useRows("expenses");
  const [form, setForm] = useState(null);
  const [pick, setPick] = useState(null);
  const day = today();
  const list = useMemo(() => inOrder(trips, day).map((trip) => ({ trip, money: costs(trip, expenses, day) })), [trips, expenses, day]);
  const save = async (values) => {
    const saved = await actions.save("trips", form.id, { ...values, budget: values.budget || 0 });
    // What was spent on these days already is offered at once.
    if (!form.id && likely(saved, maybe(saved, expenses, [...trips, saved])).length) setPick(saved);
  };
  const share = async ({ trip, money }) => {
    const text = [`${trip.name}, ${showDay(trip.start_date, t.locale, SHORT)} – ${showDay(trip.end_date, t.locale, SHORT)}`, t("{amount} spent", { amount: rupees(money.spent) }), ...money.categories.map((c) => `${emojiOf(c.name)} ${t(c.name)}: ${rupees(c.amount)}`)].join("\n");
    try { if ((await shareText(text)) === "copied") toast(t("Copied. Paste it into a chat.")); } catch { toast(text); }
  };
  return (
    <Page title={t("Trips and events")} actions={<button type="button" className="button main-action" onClick={() => setForm({ id: null, start: { start_date: day, end_date: addDays(day, 3) } })}><Emoji>🧳</Emoji>{t("Add trip or event")}</button>}>
      {!list.length ? <Empty icon="🧳" title={t("No trips yet")}>{t("Give a holiday, a wedding or a festival its own budget, and see what it really cost.")}</Empty> : <>
        <p className="note">{t("While a trip is running, new expenses are added to it, except rent and utilities. You can change that in each expense.")}</p>
        <ul className="cards">{list.map(({ trip, money }) => (
          <li key={trip.id} className={money.state === "over" ? "past" : undefined}>
            <div className="row"><Tile>{money.state === "over" ? "📸" : "🧳"}</Tile><div className="what"><strong>{trip.name}</strong><small>{showDay(trip.start_date, t.locale, SHORT)} – {showDay(trip.end_date, t.locale, trip.end_date.slice(0, 4) === day.slice(0, 4) ? SHORT : undefined)}</small></div>{money.state !== "over" && <span className="badge plain">{money.state === "now" ? t("Running") : t("In {count} days", { count: daysBetween(day, trip.start_date) })}</span>}<Tools name={trip.name} onEdit={() => setForm({ id: trip.id, start: { ...trip, budget: trip.budget || "" } })} onDelete={() => removeRow("trips", trip)} /></div>
            <TripMoney trip={trip} money={money} />
            {money.categories.length > 0 && <ul className="lines">{money.categories.slice(0, 4).map((c) => <li key={c.name} className="row"><Tile of={c.name} /><span className="what"><strong>{t(c.name)}</strong></span><span className="amount num">{rupees(c.amount)}</span></li>)}</ul>}
            <div className="row-actions"><button type="button" className="button" onClick={() => setPick(trip)}>{t("Choose expenses")}</button>{money.spent > 0 && <button type="button" className="button" onClick={() => share({ trip, money })}>{t("Share")}</button>}</div>
          </li>
        ))}</ul>
      </>}
      {form && <FormDialog title={form.id ? t("Change trip or event") : t("Add trip or event")} submit={form.id ? t("Save changes") : t("Add trip or event")} fields={FIELDS} start={form.start} onClose={() => setForm(null)} onSave={save} />}
      {pick && <Choose trip={pick} onClose={() => setPick(null)} />}
    </Page>
  );
}

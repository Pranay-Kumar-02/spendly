import { useMemo, useState } from "react";
import { actions, store, useRows } from "../data/index.js";
import { lastUsed } from "../lib/accounts.js";
import { showDay, today } from "../lib/dates.js";
import { number, rupees } from "../lib/money.js";
import { tripFor } from "../lib/trips.js";
import { COSTS, FUELS, KINDS, usage } from "../lib/vehicles.js";
import { m, useT } from "../i18n/index.js";
import { serviceText } from "../ui/Alerts.jsx";
import { Emoji, Tile } from "../ui/emoji.jsx";
import { openEdit, removeRow } from "../ui/EntryDialog.jsx";
import { FormDialog } from "../ui/Form.jsx";
import { Empty, Figures, Page, Tools } from "../ui/Page.jsx";
import { toast } from "../ui/toast.jsx";

m("Car"); m("Motorbike"); m("Scooter"); m("Petrol"); m("Diesel"); m("CNG"); m("Electric");
m("Service"); m("Repair"); m("Tyres"); m("Insurance"); m("Toll"); m("Parking"); m("Other");
const FIELDS = [
  { name: "name", label: m("Name"), type: "text", required: true, focus: true, max: 60 },
  { name: "kind", label: m("Kind"), type: "select", optional: false, options: Object.keys(KINDS) },
  { name: "fuel", label: m("Fuel"), type: "select", optional: false, options: Object.keys(FUELS) },
  { name: "service_every", label: m("Kilometres between two services"), type: "number", zero: true, hint: m("Then Spendly tells you when the next one is close.") },
  { name: "service_at", label: m("Kilometres at the last service"), type: "number", zero: true },
];
const HOW_MUCH = { L: m("Litres"), kg: m("Kilograms"), kWh: m("Units of electricity") };
const PER = { L: m("{count} km a litre"), kg: m("{count} km a kilo"), kWh: m("{count} km a unit") };
const FULL = [m("Tank is full"), m("Not full")], CHARGED = [m("Battery is full"), m("Not full")];
const AMOUNT = { name: "amount", label: m("Amount"), type: "money", required: true, big: true, focus: true };
const DATE = { name: "date", label: m("Date"), type: "date", required: true };
const SHORT = { day: "numeric", month: "short" };

function FuelDialog({ v, row, onClose }) {
  const t = useT();
  const rows = useRows("expenses").filter((r) => r.vehicle_id === v.id && r.odometer > 0 && r.id !== row?.id);
  const words = v.fuel === "Electric" ? CHARGED : FULL;
  const fields = [
    AMOUNT, { name: "litres", label: HOW_MUCH[FUELS[v.fuel]] || HOW_MUCH.L, type: "number", required: true },
    // The meter only goes up: a lower number than on an earlier day is a slip.
    { name: "odometer", label: m("Kilometres on the meter"), type: "number", required: true, check: (km, all) => (rows.some((r) => (r.date < all.date && r.odometer > km) || (r.date > all.date && r.odometer < km)) ? m("This does not fit the kilometres you entered for other days.") : null) },
    { name: "full", label: m("Full or not"), type: "choice", options: words }, DATE,
  ];
  const save = async ({ full, ...values }) => {
    const all = { ...values, full_tank: full === words[0] };
    if (row) { await actions.save("expenses", row.id, all); return; }
    await addCost(v, { ...all, description: t(v.fuel) });
    toast(t("{amount} added to expenses", { amount: rupees(values.amount) }));
  };
  return <FormDialog title={row ? t("Change {name}", { name: t(v.fuel) }) : v.fuel === "Electric" ? t("Add a charge") : t("Add fuel")} submit={row ? t("Save changes") : t("Save")} intro={t("Write down every fill, or the mileage looks better than it is.")} fields={fields} onClose={onClose} onSave={save}
    start={row ? { ...row, full: words[row.full_tank ? 0 : 1] } : { date: today() }} />;
}
/** A cost of a vehicle is an ordinary expense, so it is in every sum and can wait offline. */
function addCost(v, values) {
  const { accounts, trips } = store.get().rows;
  return actions.addEntry("expenses", { category: "Transport", vehicle_id: v.id, ...values, ...(accounts.length && { account_id: lastUsed("expenses", accounts) || null }), ...(trips.length && { trip_id: tripFor(trips, { date: values.date, category: "Transport" }) }) });
}

function CostDialog({ v, km, start, onClose }) {
  const t = useT();
  const fields = [AMOUNT, { name: "what", label: m("What for"), type: "select", optional: false, options: COSTS }, { name: "odometer", label: m("Kilometres on the meter"), type: "number", zero: true }, DATE];
  const save = async ({ what, odometer, amount, date }) => {
    await addCost(v, { amount, date, description: t(what), ...(odometer > 0 && { odometer }) });
    toast(t("{amount} added to expenses", { amount: rupees(amount) }));
    if (what === "Service" && (odometer || km) > v.service_at) await actions.save("vehicles", v.id, { service_at: odometer || km });
  };
  return <FormDialog title={t("Add another cost")} submit={t("Save")} fields={fields} start={{ what: start, date: today() }} onClose={onClose} onSave={save} />;
}

function Vehicle({ v, onEdit }) {
  const t = useT();
  const expenses = useRows("expenses");
  const day = today();
  const x = useMemo(() => usage(v, expenses, day), [v, expenses, day]);
  const [open, setOpen] = useState(null);
  const per = (n) => t(PER[FUELS[v.fuel]] || PER.L, { count: number(n, 1) });
  const close = () => setOpen(null);
  return (
    <li>
      <div className="row"><Tile>{KINDS[v.kind] || KINDS.Other}</Tile><div className="what"><strong>{v.name}</strong><small>{t(v.fuel)}{x.km > 0 && <> • <span className="num">{number(x.km)} km</span></>}</small></div><Tools name={v.name} onEdit={onEdit} onDelete={() => removeRow("vehicles", v)} /></div>
      {x.mileage ? <Figures className="in-card" items={[[t("Mileage"), per(x.mileage)], [t("Fuel for one km"), rupees(x.perKm)], [t("Last 12 months"), rupees(x.year)]]} />
        : <p className="soft small">{x.rows.length > 0 && `${t("Last 12 months")}: ${rupees(x.year)}. `}{t("After two full tanks you see the real mileage.")}</p>}
      {x.drop && <p className="notice">{t("The last tank gave {percent}% less than usual. Check the air in the tyres, or ask at the next service.", { percent: x.drop })}</p>}
      {x.latest && x.legs.length > 1 && !x.drop && <p className="soft small">{t("Last time: {text}", { text: per(x.latest.mileage) })}</p>}
      {x.service !== null && <p className={`small ${x.service < 0 ? "bad" : x.service <= 500 ? "warn" : "soft"}`}><Emoji>🔧</Emoji> {serviceText(t, x.service)}</p>}
      <div className="row-actions"><button type="button" className="button main-action" onClick={() => setOpen({ fuel: true })}><Emoji>{v.fuel === "Electric" ? "🔌" : "⛽"}</Emoji> {v.fuel === "Electric" ? t("Add a charge") : t("Add fuel")}</button><button type="button" className="button" onClick={() => setOpen({ cost: v.service_every > 0 && x.service <= 500 ? "Service" : "Repair" })}>{t("Add another cost")}</button></div>
      {x.rows.length > 0 && <ul className="lines">{x.rows.slice(0, 4).map((r) => <li key={r.id} className="row"><div className="what"><strong>{r.description || t(r.category)}</strong><small>{showDay(r.date, t.locale, SHORT)}{r.litres > 0 && <> • <span className="num">{number(r.litres, 2)} {t(HOW_MUCH[FUELS[v.fuel]] || HOW_MUCH.L)}</span></>}</small></div><span className="amount num out">−{rupees(r.amount)}</span><Tools name={r.description || t(r.category)} onEdit={() => (r.litres > 0 ? setOpen({ fuel: true, row: r }) : openEdit("expenses", r))} onDelete={() => removeRow("expenses", r)} /></li>)}</ul>}
      {open?.fuel && <FuelDialog v={v} row={open.row} onClose={close} />}
      {open?.cost && <CostDialog v={v} km={x.km} start={open.cost} onClose={close} />}
    </li>
  );
}

export default function Vehicles() {
  const t = useT();
  const vehicles = useRows("vehicles");
  const [form, setForm] = useState(null);
  const list = [...vehicles].sort((a, b) => (a.created_at < b.created_at ? -1 : 1));
  return (
    <Page title={t("Vehicles and fuel")} actions={<button type="button" className="button main-action" onClick={() => setForm({ id: null, start: {} })}><Emoji>🛵</Emoji>{t("Add vehicle")}</button>}>
      {!list.length ? <Empty icon="⛽" title={t("No vehicles yet")}>{t("Write down the fuel for your scooter, bike or car, and see the real mileage and what a kilometre costs.")}</Empty>
        : <ul className="cards">{list.map((v) => <Vehicle key={v.id} v={v} onEdit={() => setForm({ id: v.id, start: { ...v, service_every: v.service_every || "", service_at: v.service_at || "" } })} />)}</ul>}
      {form && <FormDialog title={form.id ? t("Change {name}", { name: form.start.name }) : t("Add vehicle")} submit={form.id ? t("Save changes") : t("Add vehicle")} fields={FIELDS} start={form.start} onClose={() => setForm(null)} onSave={(v) => actions.save("vehicles", form.id, v)} />}
    </Page>
  );
}

import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { actions, useData, useKept, useRows } from "../data/index.js";
import { showDay, today } from "../lib/dates.js";
import { shareText } from "../lib/files.js";
import { ME, balances, mine, payments } from "../lib/group.js";
import { parseAmount, rupees, total } from "../lib/money.js";
import { people as readNames } from "../lib/shares.js";
import { tripFor } from "../lib/trips.js";
import { m, useT } from "../i18n/index.js";
import { categoryField, useCategories } from "../ui/category.js";
import { Confirm } from "../ui/Dialog.jsx";
import { Emoji, Tile } from "../ui/emoji.jsx";
import { FormDialog } from "../ui/Form.jsx";
import { Hero, Page, Section, Tools } from "../ui/Page.jsx";
import { toast } from "../ui/toast.jsx";
import { PayDialog } from "../ui/Upi.jsx";

m("Settle a group");
const SHORT = { day: "numeric", month: "short" };
const START = { people: [ME], items: [], done: null };

/** One payment: who paid, how much, and for whom. */
function Paid({ item, people, nameOf, onSave, onClose }) {
  const t = useT();
  const [among, setAmong] = useState(item?.among.filter((p) => people.includes(p)) ?? people);
  const turn = (p) => setAmong(among.includes(p) ? among.filter((x) => x !== p) : people.filter((x) => x === p || among.includes(x)));
  return (
    <FormDialog title={item ? t("Change {name}", { name: item.note || t("Payment") }) : t("Add a payment")} submit={t("Save")} onClose={onClose} start={item || { who: ME, date: today() }}
      onSave={(values) => { if (!among.length) throw Object.assign(new Error("nobody"), { shown: t("Choose at least one person it was for.") }); onSave({ ...values, among }); }}
      fields={[{ name: "amount", label: m("Amount"), type: "money", required: true, big: true, focus: true }, { name: "who", label: m("Who paid?"), type: "select", required: true, options: people, names: Object.fromEntries(people.map((p) => [p, nameOf(p)])) }, { name: "note", label: m("Note"), type: "text", max: 80 }, { name: "date", label: m("Date"), type: "date", required: true }]}>
      {({ amount: typed }) => { const amount = parseAmount(typed); return (
        <fieldset className="choices"><legend>{t("For whom?")}{among.length > 1 && amount > 0 && <span className="soft"> ({t("{amount} per person", { amount: rupees(amount / among.length) })})</span>}</legend>
          {people.map((p) => <button key={p} type="button" aria-pressed={among.includes(p)} onClick={() => turn(p)}>{nameOf(p)}</button>)}</fieldset>
      ); }}
    </FormDialog>
  );
}

export default function Group() {
  const t = useT();
  const trips = useRows("trips");
  const name = useData((s) => s.settings.display_name || s.user?.user_metadata?.display_name || "");
  const category = categoryField(useCategories(), { start: "Travel" });
  // The list stays on this device. Only the own share and what is open go into the account, when the person asks for it.
  const [group, setGroup] = useKept("group", START);
  const [names, setNames] = useState("");
  const [form, setForm] = useState(null); // "new", "save", "clear", or the payment that is changed
  const [asked, setAsked] = useState(null); // the payment that is made with a code
  const { people, items, done } = group;
  const nameOf = (p) => (p === ME ? t("You") : p);
  const all = useMemo(() => balances(people, items), [people, items]);
  const list = useMemo(() => payments(all), [all]);
  const own = mine(all, list);
  const used = (p) => items.some((x) => x.who === p || x.among.includes(p));
  const join = (event) => {
    event.preventDefault();
    const known = new Set(people.map((p) => nameOf(p).toLowerCase()));
    const fresh = readNames(names).map((x) => x.person).filter((p) => !known.has(p.toLowerCase()));
    if (fresh.length) setGroup({ ...group, people: [...people, ...fresh].slice(0, 30) });
    setNames("");
  };
  const put = (values) => { setGroup({ ...group, items: form === "new" ? [...items, { ...values, id: crypto.randomUUID() }] : items.map((x) => (x.id === form.id ? { ...values, id: x.id } : x)) }); };
  const drop = (item) => {
    setGroup({ ...group, items: items.filter((x) => x.id !== item.id) });
    toast(t("Deleted"), { undo: () => setGroup(group) });
  };
  const line = ({ from, to, amount }) => t("{from} → {to}: {amount}", { from: nameOf(from), to: nameOf(to), amount: rupees(amount) });
  const send = async () => {
    const said = (p) => (p === ME ? name || t("me") : p); // the others do not know who "You" is
    const text = [t("Together: {amount}", { amount: rupees(total(items)) }), ...list.map((x) => t("{from} → {to}: {amount}", { from: said(x.from), to: said(x.to), amount: rupees(x.amount) }))].join("\n");
    try { if ((await shareText(text)) === "copied") toast(t("Copied. Paste it into a chat.")); } catch { toast(text); }
  };
  const save = async (values) => {
    const expense = { ...values, amount: own.share, ...(trips.length && { trip_id: tripFor(trips, values) }) };
    if (own.others.length) await actions.split({ expense, others: own.others, toMe: own.toMe });
    else await actions.addEntry("expenses", expense);
    setGroup({ ...group, done: today() });
    toast(t("Saved in Spendly"));
  };
  return (
    <Page title={t("Settle a group")} note={t("A trip, a party or a shared flat: write down who paid for what, and see who pays whom at the end.")}
      hero={items.length > 0 && <Hero label={t("Together")} value={rupees(total(items))}><p>{t("Your share")}: <span className="num">{rupees(own.share)}</span></p></Hero>}
      actions={people.length > 1 && !done && <button type="button" className="button main-action" onClick={() => setForm("new")}><Emoji>➕</Emoji>{t("Add a payment")}</button>}>
      {done && <p className="notice"><span><Emoji>✅</Emoji> {t("Saved in Spendly on {date}. What is still open waits under Split bills.", { date: showDay(done, t.locale) })}</span><Link to="/split">{t("Split bills")}</Link></p>}
      <Section icon="👥" title={t("Who is in the group?")}>
        <ul className="lines">{people.map((p) => <li key={p} className="row"><Tile>{p === ME ? "🙂" : "👤"}</Tile><span className="what"><strong>{nameOf(p)}</strong><small>{items.length > 0 ? t("Paid {paid}, share {share}", { paid: rupees(all[p].paid), share: rupees(all[p].share) }) : ""}</small></span>
          {all[p].net !== 0 && <span className={`amount num ${all[p].net > 0 ? "in" : "out"}`}>{all[p].net > 0 ? "+" : "−"}{rupees(Math.abs(all[p].net))}</span>}{p !== ME && !used(p) && !done && <Tools name={p} onDelete={() => setGroup({ ...group, people: people.filter((x) => x !== p) })} />}</li>)}</ul>
        {!done && <form className="find" style={{ margin: "14px 0 0" }} onSubmit={join}><input className="input" maxLength={300} autoComplete="off" aria-label={t("Names")} aria-describedby="names-hint" placeholder={t("Names")} value={names} onChange={(e) => setNames(e.target.value)} /><button className="button main-action" disabled={!names.trim()}>{t("Add")}</button></form>}
        {!done && <p className="soft small" id="names-hint" style={{ marginTop: 6 }}>{t("Put commas between the names.")}</p>}
      </Section>
      {list.length > 0 && <Section icon="🤝" title={t("Who pays whom")}>
        <ul className="lines">{list.map((x) => <li key={x.from + x.to} className="row" aria-label={line(x)}><span className="what"><strong>{nameOf(x.from)} <span className="arrow" aria-hidden="true">→</span> {nameOf(x.to)}</strong></span><span className="amount num">{rupees(x.amount)}</span>{x.to === ME && <button type="button" className="icon-button" onClick={() => setAsked(x)} aria-label={t("QR code for {name}", { name: x.from })}><Emoji>📲</Emoji></button>}</li>)}</ul>
        <div className="row-actions">{!done && (own.share > 0 || own.others.length > 0) && <button type="button" className="button main-action" onClick={() => setForm("save")}>{t("Save in Spendly")}</button>}<button type="button" className="button" onClick={send}>{t("Send to the group")}</button></div>
      </Section>}
      {items.length > 0 && list.length === 0 && <Section icon="🤝" title={t("Who pays whom")}><p>{t("Everybody is even. Nobody has to pay.")}</p>{!done && own.share > 0 && <div className="row-actions"><button type="button" className="button main-action" onClick={() => setForm("save")}>{t("Save in Spendly")}</button></div>}</Section>}
      {items.length > 0 && <Section icon="🧾" title={t("What was paid")}>
        <ul className="lines">{items.map((x) => <li key={x.id} className="row"><span className="what"><strong>{x.note || t("Payment")}</strong><small>{nameOf(x.who)} • {showDay(x.date, t.locale, SHORT)} • {x.among.length === people.length ? t("for everybody") : t("for {names}", { names: x.among.map(nameOf).join(t.comma) })}</small></span><span className="amount num">{rupees(x.amount)}</span>{!done && <Tools name={x.note || t("Payment")} onEdit={() => setForm(x)} onDelete={() => drop(x)} />}</li>)}</ul>
      </Section>}
      {(items.length > 0 || people.length > 1) && <p><button type="button" className="button" onClick={() => setForm("clear")}>{t("Start a new group")}</button></p>}
      <p className="note" style={{ marginTop: 12 }}>{t("This list stays on this device and is removed when you sign out.")}</p>
      {(form === "new" || form?.id) && <Paid item={form.id ? form : null} people={people} nameOf={nameOf} onSave={put} onClose={() => setForm(null)} />}
      {form === "save" && <FormDialog title={t("Save in Spendly")} submit={t("Save")} onClose={() => setForm(null)} onSave={save} start={{ date: today() }} fields={[category, { name: "description", label: m("Note"), type: "text" }, { name: "date", label: m("Date"), type: "date", required: true }]}
        intro={<span className="soft small">{own.share > 0 && <>{t("Your share of {amount} becomes one expense.", { amount: rupees(own.share) })} </>}{own.others.length > 0 && <>{t("What is still open waits under Split bills.")} </>}{t("If you already entered what you paid, delete it there, or it counts twice.")}</span>} />}
      {asked && <PayDialog who={asked.from} amount={asked.amount} note="" onClose={() => setAsked(null)} />}
      {form === "clear" && <Confirm title={t("Start a new group")} text={done || !items.length ? t("The list on this page is emptied. What you saved in Spendly stays.") : t("The list on this page is emptied. It was not saved in Spendly.")} action={t("Start a new group")} onClose={() => setForm(null)} onConfirm={async () => { await setGroup(START); }} />}
    </Page>
  );
}

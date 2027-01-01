import { useMemo, useState } from "react";
import { useCaught } from "../data/caught.js";
import { actions, useData } from "../data/index.js";
import { KINDS, counts, overview, pictureOf } from "../lib/accounts.js";
import { dayOf, showDay, today } from "../lib/dates.js";
import { rupees } from "../lib/money.js";
import { m, useT } from "../i18n/index.js";
import { removeRow } from "../ui/EntryDialog.jsx";
import { CountCash } from "../ui/CountCash.jsx";
import { Emoji, Tile } from "../ui/emoji.jsx";
import { FormDialog } from "../ui/Form.jsx";
import { Empty, Hero, Page, Section, Tools } from "../ui/Page.jsx";
import { toast } from "../ui/toast.jsx";

const SHORT = { day: "numeric", month: "short" };
const FIELDS = [
  { name: "name", label: m("Name"), type: "text", required: true, focus: true, max: 60 },
  { name: "kind", label: m("Kind"), type: "select", options: KINDS },
  { name: "balance", label: m("What is in it now"), type: "money", required: true, zero: true },
  { name: "tail", label: m("Last 4 digits of the account number"), type: "text", max: 4, hint: m("Lets a bank message find this account. Never enter the whole number."), check: (v) => (v && !/^\d{3,4}$/.test(v) ? m("Enter only the last 3 or 4 digits.") : null) },
];
m("Bank"); m("Cash"); m("Wallet");

function MoveDialog({ list, onClose }) {
  const t = useT();
  const names = Object.fromEntries(list.map((a) => [a.id, `${pictureOf(a.kind)} ${a.name}`]));
  const ids = list.map((a) => a.id);
  const fields = [
    { name: "amount", label: m("Amount"), type: "money", required: true, big: true, focus: true },
    { name: "from", label: m("From account"), type: "select", options: ids, names },
    { name: "to", label: m("To account"), type: "select", options: ids, names, start: ids[1], check: (v, all) => (v === all.from ? m("Choose two different accounts.") : null) },
  ];
  return <FormDialog title={t("Move money")} submit={t("Move money")} intro={t("For cash from an ATM or money put into a wallet. It counts as neither spent nor earned.")} fields={fields} onClose={onClose}
    onSave={async (v) => { await actions.move(v.from, v.to, v.amount); toast(t("{amount} moved", { amount: rupees(v.amount) })); }} />;
}

export default function Accounts() {
  const t = useT();
  const rows = useData((s) => s.rows);
  const { told } = useCaught();
  const [form, setForm] = useState(null);
  const day = today();
  const { list, sum } = useMemo(() => overview(rows, day), [rows, day]);
  const latest = useMemo(() => {
    const all = [...rows.expenses.map((r) => ({ ...r, out: true })), ...rows.income].filter((r) => r.account_id && r.date);
    return new Map(rows.accounts.map((a) => [a.id, all.filter((r) => counts(a, r)).sort((x, y) => (x.date === y.date ? (x.created_at < y.created_at ? 1 : -1) : x.date < y.date ? 1 : -1))]));
  }, [rows]);
  const unknown = told.filter((x) => !rows.accounts.some((a) => a.tail && (a.tail.endsWith(x.tail) || x.tail.endsWith(a.tail))));
  const edit = (a) => setForm({ id: a.id, was: a.now, start: { name: a.name, kind: a.kind, tail: a.tail, balance: a.now < 0 ? "" : a.now } });
  const save = async ({ name, kind, tail, balance }) => {
    const change = { name, kind, tail: tail || null };
    // Without a new balance the old one goes on counting.
    if (!form.id || balance !== form.was) Object.assign(change, { balance, balance_at: new Date(form.at ?? Date.now()).toISOString() });
    await actions.save("accounts", form.id, change);
  };
  return (
    <Page title={t("My accounts")} hero={list.length > 0 && <Hero label={t("In all your accounts")} value={rupees(sum)}><p>{t("Accounts: {count}", { count: list.length })}</p></Hero>}
      actions={<><button type="button" className="button main-action" onClick={() => setForm({ start: {}, id: null })}><Emoji>🏦</Emoji>{t("Add account")}</button>{list.length > 1 && <button type="button" className="button" onClick={() => setForm("move")}><Emoji>🔁</Emoji>{t("Move money")}</button>}</>}>
      {unknown.length > 0 && <Section icon="📲" title={t("From your bank messages")}>
        <ul className="lines">{unknown.map((x) => <li key={x.tail} className="row"><Tile>🏦</Tile><span className="what"><strong>{t("Account ending in {tail}", { tail: x.tail })}</strong><small>{showDay(dayOf(new Date(x.at)), t.locale, SHORT)} • <span className="num">{rupees(x.balance)}</span></small></span><button type="button" className="button" onClick={() => setForm({ id: null, at: x.at, start: { kind: "Bank", tail: x.tail, balance: Math.max(x.balance, 0) } })}>{t("Add")}</button></li>)}</ul>
      </Section>}
      {!list.length && <Empty icon="🏦" title={t("No accounts yet")}>{t("Add your bank account, cash and wallet to see how much money you have. Spendly never connects to your bank.")}</Empty>}
      {list.length > 0 && <>
        <ul className="cards">{list.map((a) => {
          const since = latest.get(a.id) || [];
          return (
            <li key={a.id}>
              <div className="row"><Tile>{pictureOf(a.kind)}</Tile><div className="what"><strong>{a.name}</strong><small>{t(a.kind)}{a.tail && <span className="num"> • ••{a.tail}</span>}</small></div><span className={`amount num ${a.now < 0 ? "out" : ""}`}>{rupees(a.now)}</span><Tools name={a.name} onEdit={() => edit(a)} onDelete={() => removeRow("accounts", a)} /></div>
              <p className="soft small" style={{ marginTop: 10 }}>{since.length ? t("{amount} on {date}, entries since then: {count}", { amount: rupees(a.balance), date: showDay(dayOf(new Date(a.balance_at)), t.locale, SHORT), count: since.length }) : t("Balance from {date}", { date: showDay(dayOf(new Date(a.balance_at)), t.locale, SHORT) })}</p>
              {a.kind === "Cash" && <div className="row-actions"><button type="button" className="button" onClick={() => setForm({ count: a })}><Emoji>🪙</Emoji>{t("Count your cash")}</button></div>}
              {since.length > 0 && <ul className="lines" style={{ marginTop: 12 }}>{since.slice(0, 3).map((r) => <li key={r.id} className="row"><span className="what"><strong>{r.description || t(r.category || r.type)}</strong><small>{showDay(r.date, t.locale, SHORT)}</small></span><span className={`amount num ${r.out ? "out" : "in"}`}>{r.out ? "−" : "+"}{rupees(r.amount)}</span></li>)}</ul>}
            </li>
          );
        })}</ul>
        <p className="note">{t("Choose the account when you add an entry, and its balance follows. Tap the pencil to correct a balance.")}</p>
      </>}
      {form?.count && <CountCash account={form.count} onClose={() => setForm(null)} />}
      {form === "move" ? <MoveDialog list={list} onClose={() => setForm(null)} /> : form && !form.count && <FormDialog title={form.id ? t("Change account") : t("Add account")} submit={form.id ? t("Save changes") : t("Add account")} fields={FIELDS} start={form.start} onClose={() => setForm(null)} onSave={save} />}
    </Page>
  );
}

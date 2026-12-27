import { useState } from "react";
import { actions, useRows } from "../data/index.js";
import { showDay, toDay } from "../lib/dates.js";
import { add, parseAmount, rupees } from "../lib/money.js";
import { m, useT } from "../i18n/index.js";
import { Ring, RingNames } from "../ui/charts.jsx";
import { Emoji } from "../ui/emoji.jsx";
import { Hero, Page, Section } from "../ui/Page.jsx";
import { say } from "../ui/say.js";
import { toast } from "../ui/toast.jsx";

const OWN = [["cash", m("Cash & Savings"), "💵"], ["stocks", m("Stocks & MF"), "📈"], ["property", m("Property"), "🏠"], ["gold", m("Gold & Jewellery"), "💰"], ["fd", m("FD & RD"), "🏦"], ["pf", m("PF & PPF"), "🛡️"], ["other_assets", m("Other Assets"), "📦"]];
const OWE = [["home_loan", m("Home Loan"), "🏠"], ["car_loan", m("Car Loan"), "🚗"], ["personal_loan", m("Personal Loan"), "💳"], ["credit_card", m("Credit Card Dues"), "💳"], ["education_loan", m("Education Loan"), "📚"], ["other_liabilities", m("Other Liabilities"), "📦"]];
const sum = (values) => add(...Object.values(values));
const numbers = (stored) => Object.fromEntries(Object.entries(stored || {}).map(([k, v]) => [k, Number(v) || 0]));

export default function NetWorth() {
  const t = useT();
  const saved = useRows("networth")[0];
  const [draft, setDraft] = useState({});
  const [errors, setErrors] = useState({});
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  const values = { ...numbers(saved?.assets), ...numbers(saved?.liabilities) };
  const now = (key) => (draft[key] !== undefined ? parseAmount(draft[key], { zero: true }) || 0 : values[key] || 0);
  const part = (list) => Object.fromEntries(list.map(([key]) => [key, now(key)]).filter(([, v]) => v > 0));
  const [own, owe] = [part(OWN), part(OWE)];
  const worth = add(sum(own), -sum(owe));
  const save = async (event) => {
    event.preventDefault();
    const wrong = Object.fromEntries(Object.entries(draft).filter(([, v]) => v.trim() && parseAmount(v, { zero: true }) === null).map(([k]) => [k, true]));
    setErrors(wrong);
    if (Object.keys(wrong).length) return;
    setBusy(true);
    setProblem("");
    try {
      await actions.save("networth", saved?.id, { assets: own, liabilities: owe, updated_at: new Date().toISOString() });
      setDraft({});
      toast(t("Net worth saved"));
    } catch (error) { setProblem(say(error)); }
    setBusy(false);
  };
  const list = (rows) => <ul className="lines">{rows.map(([key, label, icon]) => (
    <li key={key} className="budget-line"><label htmlFor={`nw-${key}`}><Emoji>{icon} </Emoji>{t(label)}</label><div><div className="with-unit"><span aria-hidden="true">₹</span><input id={`nw-${key}`} className="input num" inputMode="decimal" autoComplete="off" maxLength={20} aria-invalid={errors[key] || undefined} value={draft[key] ?? (values[key] || "")} onChange={(e) => { setDraft({ ...draft, [key]: e.target.value }); setErrors({ ...errors, [key]: false }); }} /></div>{errors[key] && <p className="form-error">{t("Enter an amount, like 250 or 1,250.50")}</p>}</div></li>
  ))}</ul>;
  const chart = OWN.filter(([k]) => own[k] > 0).map(([k, name]) => ({ name, amount: own[k] })).sort((a, b) => b.amount - a.amount);
  return (
    <Page title={t("Net worth")} note={t("What you own minus what you owe.")}>
      <form onSubmit={save} noValidate>
        <Hero label={worth < 0 ? t("You owe more than you own by") : t("Your net worth")} value={rupees(Math.abs(worth))}>
          {saved?.updated_at && <p>{t("Last saved {date}", { date: showDay(toDay(saved.updated_at), t.locale) })}</p>}
          <div className="two"><div><span>{t("What you own")}</span><strong className="num">{rupees(sum(own))}</strong></div><div><span>{t("What you owe")}</span><strong className="num">{rupees(sum(owe))}</strong></div></div>
        </Hero>
        {chart.length > 1 && <Section title={t("Where it is")}><Ring rows={chart} /><RingNames rows={chart} /></Section>}
        <Section icon="🟢" title={t("What you own")}>{list(OWN)}</Section>
        <Section icon="🔴" title={t("What you owe")}>{list(OWE)}</Section>
        {problem && <p className="form-error" role="alert">{problem}</p>}
        <div className="save-bar"><button type="submit" className="button main-action" disabled={busy || !Object.keys(draft).length}>{busy ? t("Saving…") : t("Save net worth")}</button></div>
      </form>
    </Page>
  );
}

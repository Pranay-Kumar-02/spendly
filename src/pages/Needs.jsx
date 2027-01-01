import { useMemo, useState } from "react";
import { useData, useKept } from "../data/index.js";
import { isOurs } from "../lib/categories.js";
import { addMonths, monthOf, showMonth, today } from "../lib/dates.js";
import { percent, rupees } from "../lib/money.js";
import { PLANS, needsOf } from "../lib/needs.js";
import { m, useT } from "../i18n/index.js";
import { openAdd } from "../ui/EntryDialog.jsx";
import { Tile, colourOf } from "../ui/emoji.jsx";
import { Step } from "../ui/Month.jsx";
import { Empty, Hero, Meter, Page, Section } from "../ui/Page.jsx";

m("Needs, wants and savings");
const PARTS = [["need", m("Needs"), "🏠", "#3B82F6"], ["want", m("Wants"), "🎉", "#EC4899"], ["save", m("Savings"), "🐷", "#10B981"]];
const KINDS = [["need", m("Need")], ["want", m("Want")]];

export default function Needs() {
  const t = useT();
  const rows = useData((s) => s.rows);
  const now = monthOf(today());
  const [month, setMonth] = useState(now);
  const [own, setOwn] = useKept("needs", { kinds: {}, plan: 0 });
  const plan = PLANS[own.plan] || PLANS[0];
  const { income, parts, categories } = useMemo(() => needsOf(rows, month, own.kinds, plan), [rows, month, own.kinds, plan]);
  const saying = (id, { over }) => {
    if (over === null) return null;
    if (over <= 0) return <small className="good">{t("Within the plan")}</small>;
    return <small className={id === "save" ? "warn" : "bad"}>{id === "save" ? t("{amount} less than planned", { amount: rupees(over) }) : t("{amount} more than planned", { amount: rupees(over) })}</small>;
  };
  return (
    <Page title={t("Needs, wants and savings")} note={t("A simple rule: half of your income for what you need, 30% for what you want, and 20% to keep. It is a guide, not advice.")}>
      <Step title={showMonth(month, t.locale)} back={() => setMonth(addMonths(month, -1))} next={month < now && (() => setMonth(addMonths(month, 1)))} />
      {income > 0 ? <Hero label={parts.save.amount < 0 ? t("More spent than came in") : t("Kept from your income")} value={rupees(Math.abs(parts.save.amount))}><p>{t("Income: {amount}", { amount: rupees(income) })}</p></Hero>
        : categories.length > 0 && <p className="notice"><span>{t("There is no income in this month, so there is nothing to compare with.")}</span><button type="button" className="button" onClick={() => openAdd("income", "", month === now ? null : `${month}-01`)}>{t("Add income")}</button></p>}
      {!categories.length && !(income > 0) ? <Empty icon="⚖️" title={t("Nothing in this month")}>{t("Go to another month, or add income and expenses.")}</Empty> : <>
        <Section icon="⚖️" title={t("The three parts")}>
          <ul className="bars">{PARTS.map(([id, name, icon, colour], i) => (
            <li key={id} style={{ "--own": colour }}>
              <div className="row"><span className="tile" aria-hidden="true">{icon}</span><div className="what"><strong>{t(name)}</strong>{parts[id].share !== null && <small>{t("{percent}% of your income, planned {plan}%", { percent: Math.round(parts[id].share), plan: plan[i] })}</small>}{saying(id, parts[id])}</div><span className="amount num">{rupees(parts[id].amount)}</span></div>
              {parts[id].plan > 0 && <Meter plain={id === "save"} value={percent(parts[id].amount, parts[id].plan)} label={t(name)} />}
            </li>
          ))}</ul>
          {month === now && income > 0 && <p className="soft small" style={{ marginTop: 12 }}>{t("The month is not over yet, so what you keep can still change.")}</p>}
        </Section>
        <Section icon="🎯" title={t("Your plan")}>
          <fieldset className="choices"><legend>{t("Needs, wants and savings in percent")}</legend>{PLANS.map((p, i) => <button key={p.join()} type="button" className="num" aria-pressed={plan === p} onClick={() => setOwn({ ...own, plan: i })}>{p.join("/")}</button>)}</fieldset>
        </Section>
        {categories.length > 0 && <Section icon="🏷️" title={t("What is a need for you?")}>
          <ul className="lines">{categories.map((c) => { const name = isOurs(c.name) ? t(c.name) : c.name; return (
            <li key={c.name} className="row need" style={{ "--own": colourOf(c.name) }}><Tile of={c.name} colour={colourOf(c.name)} /><span className="what"><strong>{name}</strong><small className="num">{rupees(c.amount)}</small></span>
              <span className="pills" role="group" aria-label={name}>{KINDS.map(([kind, text]) => <button key={kind} type="button" aria-pressed={c.kind === kind} onClick={() => setOwn({ ...own, kinds: { ...own.kinds, [c.name]: kind } })}>{t(text)}</button>)}</span></li>
          ); })}</ul>
          <p className="soft small" style={{ marginTop: 12 }}>{t("Your choice counts for every month and stays on this device.")}</p>
        </Section>}
      </>}
    </Page>
  );
}

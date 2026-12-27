import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useData } from "../data/index.js";
import { answer, tips } from "../lib/advice.js";
import { monthOf, today } from "../lib/dates.js";
import { rupees } from "../lib/money.js";
import { inMonth, totals } from "../lib/summary.js";
import { m, useT } from "../i18n/index.js";
import { Afford, Outlook } from "../ui/Forecast.jsx";
import { Page, Section } from "../ui/Page.jsx";

const QUESTIONS = [m("How much is safe to spend today?"), m("Where did most of my money go?"), m("How much am I saving this month?"), m("What do my subscriptions cost?")];

const LOOK_AT = [["/reports", m("Spending"), "💰"], ["/sip", m("Invest"), "📈"], ["/goals", m("Goals"), "🎯"], ["/tax", m("Tax"), "🧾"], ["/bills", m("Bills"), "⚠️"], ["/budget", m("Budget"), "📊"]];
const EDGE = ["#10B981", "#F59E0B", "#7C3AED"];

export default function Advisor() {
  const t = useT();
  const rows = useData((s) => s.rows);
  const budget = useData((s) => s.budget);
  const [talk, setTalk] = useState([]);
  const end = useRef(null);
  const data = { rows, budget, today: today() };
  const advice = useMemo(() => tips({ rows, budget, today: today() }), [rows, budget]);

  const now = totals(inMonth(rows.income, monthOf(today())), inMonth(rows.expenses, monthOf(today())));
  useEffect(() => { if (talk.length) end.current?.scrollIntoView({ block: "nearest" }); }, [talk]);

  const ask = (question) => {
    const a = answer(question, data);
    const reply = t(a.text, { ...a.values, ...(a.values.category && { category: t(a.values.category) }) });
    setTalk((list) => [...list, { role: "user", content: t(question), id: list.length }, { role: "assistant", content: reply, id: list.length + 1 }]);
  };

  return (
    <Page title={t("AI Financial Advisor")}>
      <section className="adviser-hero"><i aria-hidden="true">🤖</i><h2>{t("AI Financial Advisor")}</h2><p>{t("These are worked out on your device. Nothing is sent.")}</p>
        <dl><div><dt>{t("Income")}</dt><dd className="num">{rupees(now.earned)}</dd></div><div><dt>{t("Expenses")}</dt><dd className="num">{rupees(now.spent)}</dd></div><div><dt>{t("Savings")}</dt><dd className="num">{rupees(now.left)}</dd></div></dl></section>
      <Section icon="🧠" title={t("Quick Analysis")}><div className="squares">{LOOK_AT.map(([to, text, icon]) => <Link key={to} to={to}><i aria-hidden="true">{icon}</i>{t(text)}</Link>)}</div></Section>
      {advice.length > 0 && <Section icon="✨" title={t("From your own figures")}><ul className="insights">{advice.map((a, i) => <li key={a.id} style={{ "--own": EDGE[i % 3] }}><Link to={a.to}>{t(a.text, { ...a.values, ...(a.values.category && { category: t(a.values.category) }) })}</Link></li>)}</ul></Section>}
      <Section icon="💬" title={t("Quick Questions")}>
        <div className="choices">{QUESTIONS.map((q) => <button key={q} type="button" onClick={() => ask(q)}>{t(q)}</button>)}</div>
        <div className="talk" aria-live="polite">
          {talk.map((x) => <div key={x.id} className={x.role}><p>{x.content}</p></div>)}
          <div ref={end} />
        </div>
      </Section>
      <Section icon="🔮" title={t("Will my money last?")}><Outlook full /></Section>
      <Section icon="🛍️" title={t("Can I afford it?")}><Afford /></Section>
    </Page>
  );
}

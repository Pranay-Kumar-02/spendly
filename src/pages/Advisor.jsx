import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { loadAi } from "../ai/load.js";
import { useData } from "../data/index.js";
import { tips } from "../lib/advice.js";
import { monthOf, today } from "../lib/dates.js";
import { rupees } from "../lib/money.js";
import { inMonth, totals } from "../lib/summary.js";
import { m, useT } from "../i18n/index.js";
import { Afford, Outlook } from "../ui/Forecast.jsx";
import { tipText } from "../ui/Alerts.jsx";
import { Answer } from "../ui/Answer.jsx";
import { EarButton, EarLanguage, useEar } from "../ui/Hear.jsx";
import { Icon } from "../ui/icons.jsx";
import { Page, Section } from "../ui/Page.jsx";

const QUESTIONS = [m("How much is safe to spend today?"), m("Where did most of my money go?"), m("How much am I saving this month?"), m("What do my subscriptions cost?")];

/** The adviser: type, say or choose a question. The answers come from the entries on this device. */
function Ask() {
  const t = useT();
  const id = useId();
  const rows = useData((s) => s.rows);
  const budget = useData((s) => s.budget);
  const [talk, setTalk] = useState([]);
  const [text, setText] = useState("");
  const [problem, setProblem] = useState("");
  const end = useRef(null);
  const ear = useEar((heard) => setText(heard.slice(0, 300)), setProblem);
  useEffect(() => { if (talk.length) end.current?.scrollIntoView({ block: "nearest" }); }, [talk]);

  /** The offered questions are shown in the person's language and read in English. */
  const ask = async (question, shown = question) => {
    if (!question.trim()) return;
    setProblem("");
    try {
      const ai = await loadAi();
      const a = ai.reply(question, { rows, budget, today: today(), sort: ai.sort });
      setTalk((list) => [...list, { role: "user", content: shown, id: list.length }, { role: "assistant", a, id: list.length + 1 }]);
      setText("");
    } catch { setProblem(t("This part is not on your device yet. Connect to the internet and try again.")); }
  };
  const speak = async () => { const said = await ear.hear(); if (said) ask(said.slice(0, 300)); };

  return (
    <div className="told">
      <div className="choices">{QUESTIONS.map((q) => <button key={q} type="button" onClick={() => ask(q, t(q))}>{t(q)}</button>)}</div>
      {talk.length > 0 && <div className="talk" aria-live="polite">
        {talk.map((x) => <div key={x.id} className={x.role}>{x.a ? <Answer a={x.a} /> : <p>{x.content}</p>}</div>)}
        <div ref={end} />
      </div>}
      <form className="told-field" onSubmit={(e) => { e.preventDefault(); ear.stop(); ask(text); }}>
        <label className="sr" htmlFor={id}>{t("Ask about your money")}</label>
        <input id={id} className="input" value={text} maxLength={300} autoComplete="off" enterKeyHint="send" placeholder={ear.on ? t("Listening…") : t("How much did I spend on food last month?")} aria-describedby={`${id}-h`} onFocus={() => loadAi().catch(() => {})} onChange={(e) => setText(e.target.value)} />
        {text.trim() && !ear.on ? <button type="submit" className="icon-button" aria-label={t("Ask")}><Icon name="send" /></button> : <EarButton ear={ear} onClick={speak} />}
      </form>
      <div className="told-help" id={`${id}-h`}><p className="soft small">{t("Ask in English, Hindi, Telugu or mixed. The answers are counted from your own entries.")}</p><EarLanguage ear={ear} /></div>
      {problem && <p className="form-error" role="alert">{problem}</p>}
    </div>
  );
}

const LOOK_AT = [["/reports", m("Spending"), "💰"], ["/sip", m("Invest"), "📈"], ["/goals", m("Goals"), "🎯"], ["/tax", m("Tax"), "🧾"], ["/bills", m("Bills"), "⚠️"], ["/budget", m("Budget"), "📊"]];
const EDGE = ["#10B981", "#F59E0B", "#7C3AED"];

export default function Advisor() {
  const t = useT();
  const rows = useData((s) => s.rows);
  const budget = useData((s) => s.budget);
  const advice = useMemo(() => tips({ rows, budget, today: today() }), [rows, budget]);

  const now = totals(inMonth(rows.income, monthOf(today())), inMonth(rows.expenses, monthOf(today())));

  return (
    <Page title={t("AI Financial Advisor")}>
      <section className="adviser-hero"><i aria-hidden="true">🤖</i><h2>{t("AI Financial Advisor")}</h2><p>{t("These are worked out on your device. Nothing is sent.")}</p>
        <dl><div><dt>{t("Income")}</dt><dd className="num">{rupees(now.earned)}</dd></div><div><dt>{t("Expenses")}</dt><dd className="num">{rupees(now.spent)}</dd></div><div><dt>{t("Savings")}</dt><dd className="num">{rupees(now.left)}</dd></div></dl></section>
      <Section icon="🧠" title={t("Quick Analysis")}><div className="squares">{LOOK_AT.map(([to, text, icon]) => <Link key={to} to={to}><i aria-hidden="true">{icon}</i>{t(text)}</Link>)}</div></Section>
      {advice.length > 0 && <Section icon="✨" title={t("From your own figures")}><ul className="insights">{advice.map((a, i) => <li key={a.id} style={{ "--own": EDGE[i % 3] }}><Link to={a.to}>{tipText(t, a)}</Link></li>)}</ul></Section>}
      <Section icon="💬" title={t("Ask anything")}><Ask /></Section>
      <Section icon="🔮" title={t("Will my money last?")}><Outlook full /></Section>
      <Section icon="🛍️" title={t("Can I afford it?")}><Afford /></Section>
    </Page>
  );
}

import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useData } from "../data/index.js";
import { answer, tips } from "../lib/advice.js";
import { today } from "../lib/dates.js";
import { m, useT } from "../i18n/index.js";
import { Afford, Outlook } from "../ui/Forecast.jsx";
import { Page, Section } from "../ui/Page.jsx";

const QUESTIONS = [m("How much is safe to spend today?"), m("Where did most of my money go?"), m("How much am I saving this month?"), m("What do my subscriptions cost?")];

export default function Advisor() {
  const t = useT();
  const rows = useData((s) => s.rows);
  const budget = useData((s) => s.budget);
  const [talk, setTalk] = useState([]);
  const end = useRef(null);
  const data = { rows, budget, today: today() };
  const advice = useMemo(() => tips({ rows, budget, today: today() }), [rows, budget]);

  useEffect(() => { if (talk.length) end.current?.scrollIntoView({ block: "nearest" }); }, [talk]);

  const ask = (question) => {
    const a = answer(question, data);
    const reply = t(a.text, { ...a.values, ...(a.values.category && { category: t(a.values.category) }) });
    setTalk((list) => [...list, { role: "user", content: t(question), id: list.length }, { role: "assistant", content: reply, id: list.length + 1 }]);
  };

  return (
    <Page narrow back={false} title={t("Advisor")}>
      <Section title={t("Will my money last?")}><Outlook full /></Section>
      <Section title={t("Can I afford it?")}><Afford /></Section>
      {advice.length > 0 && <Section title={t("From your own figures")}><ul className="lines">{advice.map((a) => <li key={a.id}><Link to={a.to} className="row" style={{ textDecoration: "none" }}><span className="what">{t(a.text, { ...a.values, ...(a.values.category && { category: t(a.values.category) }) })}</span></Link></li>)}</ul></Section>}
      <Section title={t("Ask")}>
        <p className="soft small" style={{ marginBottom: "0.625rem" }}>{t("These are worked out on your device. Nothing is sent.")}</p>
        <div className="choices">{QUESTIONS.map((q) => <button key={q} type="button" className="button" onClick={() => ask(q)}>{t(q)}</button>)}</div>
        <div className="talk" aria-live="polite">
          {talk.map((x) => <div key={x.id} className={x.role}><p>{x.content}</p></div>)}
          <div ref={end} />
        </div>
      </Section>
    </Page>
  );
}

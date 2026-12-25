import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { actions, client, useData } from "../data/index.js";
import { answer, summarise, tips } from "../lib/advice.js";
import { today } from "../lib/dates.js";
import { API } from "../server.js";
import { m, nameOf, useT } from "../i18n/index.js";
import { Icon } from "../ui/icons.jsx";
import { Page, Section } from "../ui/Page.jsx";
import { say } from "../ui/say.js";
import { toast } from "../ui/toast.jsx";

const QUESTIONS = [m("How much is safe to spend today?"), m("Where did most of my money go?"), m("How much am I saving this month?"), m("What do my subscriptions cost?")];
const WHY = {
  limit: m("You have asked 15 questions today. Ask again tomorrow."), busy: m("The free AI service is busy. Try again in a minute."),
  signedOut: m("Your session has ended. Sign in again."), tooLong: m("That question is too long."), off: m("The AI advisor is not switched on yet. The questions above still work."),
};

export default function Advisor() {
  const t = useT();
  const rows = useData((s) => s.rows);
  const budget = useData((s) => s.budget);
  const consent = useData((s) => s.settings.ai_consent === true);
  const [talk, setTalk] = useState([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(null); // null while asking, then whether the server has a key
  const end = useRef(null);
  const data = { rows, budget, today: today() };
  const advice = useMemo(() => tips({ rows, budget, today: today() }), [rows, budget]);

  useEffect(() => {
    const stop = new AbortController();
    fetch(API("/advisor"), { signal: stop.signal }).then((r) => r.json()).then((r) => setReady(r.ready === true)).catch(() => { if (!stop.signal.aborted) setReady(false); });
    return () => stop.abort();
  }, []);
  useEffect(() => { if (talk.length) end.current?.scrollIntoView({ block: "nearest" }); }, [talk]);

  const put = (role, content, own) => setTalk((list) => [...list, { role, content, own, id: `${list.length}${role}` }]);
  const known = (question) => { put("user", t(question)); const a = answer(question, data); put("assistant", t(a.text, { ...a.values, ...(a.values.category && { category: t(a.values.category) }) }), true); };
  const ask = async (event) => {
    event.preventDefault();
    const question = text.trim();
    if (!question || busy) return;
    setText("");
    put("user", question);
    setBusy(true);
    try {
      const { data: auth } = await client.auth.getSession();
      const reply = await fetch(API("/advisor"), {
        method: "POST", signal: AbortSignal.timeout(32000),
        headers: { authorization: `Bearer ${auth.session?.access_token}`, "content-type": "application/json" },
        body: JSON.stringify({ language: nameOf(t.code), summary: summarise(data), messages: [...talk.map(({ role, content }) => ({ role, content })), { role: "user", content: question }].slice(-8) }),
      });
      const body = await reply.json();
      if (reply.ok) put("assistant", body.reply.replace(/\*\*|__|^#+ /gm, ""));
      else { put("problem", t(WHY[body.reason] || m("The advisor could not answer. Try again."))); setText(question); }
    } catch { put("problem", t("The advisor could not be reached. Check your connection and try again.")); setText(question); }
    setBusy(false);
  };
  const agree = async (value) => { try { await actions.saveSettings({ ai_consent: value }); } catch (error) { toast(say(error)); } };

  return (
    <Page narrow back={false} title={t("Advisor")}>
      {advice.length > 0 && <Section title={t("From your own figures")}><ul className="lines">{advice.map((a) => <li key={a.id}><Link to={a.to} className="row" style={{ textDecoration: "none" }}><span className="what">{t(a.text, { ...a.values, ...(a.values.category && { category: t(a.values.category) }) })}</span></Link></li>)}</ul></Section>}
      <Section title={t("Ask")}>
        <p className="soft small" style={{ marginBottom: "0.625rem" }}>{t("These are worked out on your device. Nothing is sent.")}</p>
        <div className="choices">{QUESTIONS.map((q) => <button key={q} type="button" className="button" onClick={() => known(q)}>{t(q)}</button>)}</div>
        <div className="talk" aria-live="polite">
          {talk.map((x) => <div key={x.id} className={x.role}><p>{x.content}</p>{x.own && <small className="soft">{t("Worked out on your device")}</small>}</div>)}
          {busy && <p className="soft">{t("Thinking…")}</p>}
          <div ref={end} />
        </div>
      </Section>
      <Section title={t("Ask the AI")}>
        {ready === false ? <p className="soft">{t(WHY.off)}</p> : !consent ? (
          <div className="form"><p className="soft">{t("Your question and this month's totals (income, spending by category, budget, goals, cards) go to a free AI service, OpenRouter. The makers of free models may keep and learn from what is sent. Single entries and your name are never sent. Don't write anything private in your question.")}</p><div><button type="button" className="button main-action" disabled={ready === null} onClick={() => agree(true)}>{t("Allow and ask")}</button></div></div>
        ) : (
          <>
            <form className="ask" onSubmit={ask}><input className="input" value={text} onChange={(e) => setText(e.target.value)} maxLength={1000} placeholder={t("Ask about your money")} aria-label={t("Your question")} /><button className="button main-action" disabled={busy || !text.trim() || ready === null} aria-label={t("Send")}><Icon name="send" /></button></form>
            <p className="soft small" style={{ marginTop: "0.625rem" }}>{t("AI can be wrong. Check before you act on it.")} <button type="button" className="link" onClick={() => agree(false)}>{t("Stop sending to the AI")}</button></p>
          </>
        )}
      </Section>
    </Page>
  );
}

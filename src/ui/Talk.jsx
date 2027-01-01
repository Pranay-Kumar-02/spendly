// Type or say several expenses at once. The entries appear while typing, and nothing is saved before
// the person has seen it and pressed the button.
import { useDeferredValue, useEffect, useId, useMemo, useRef, useState } from "react";
import { loadAi } from "../ai/load.js";
import { actions, useData } from "../data/index.js";
import { accountFor, keepUsed, lastUsed, pictureOf } from "../lib/accounts.js";
import { tripFor } from "../lib/trips.js";
import { addDays, dayOf, showDay, today } from "../lib/dates.js";
import { rupees, total } from "../lib/money.js";
import { canListen } from "../lib/speech.js";
import { INCOME_TYPES } from "../lib/summary.js";
import { m, useT } from "../i18n/index.js";
import { Emoji, Tile, emojiOf } from "./emoji.jsx";
import { Answer } from "./Answer.jsx";
import { useCategories } from "./category.js";
import { EarButton, EarLanguage, useEar } from "./Hear.jsx";
import { Icon } from "./icons.jsx";
import { say } from "./say.js";
import { toast } from "./toast.jsx";

/** Entries from the first version can hold a category that is not in the list. */
const withOwn = (list, label, income) => { const name = label.replace("+", ""); return label.startsWith("+") === income && !list.includes(name) ? [...list, name] : list; };

/** Why a bank message gives no entry. */
const NO_ENTRY = {
  otp: m("This is a code, not a payment. Never share it with anyone."), failed: m("This payment did not go through, so there is nothing to add."),
  due: m("This payment is still to come. You can add it under Bills."), other: m("No finished payment was found in this message. You can type it instead, like “chai 20”."),
};

export function Line({ entry, change, account }) {
  const t = useT();
  const categories = useCategories();
  const day = today();
  const name = entry.description || t(entry.label.replace("+", ""));
  const choose = (label) => change({ label, sure: true });
  return (
    <li className={entry.off ? "off" : ""}>
      <div className="row">
        <Tile of={entry.label.replace("+", "")} />
        <div className="what"><strong>{name}</strong>{entry.known ? <small>{t("Already recorded")}</small> : entry.back ? <small>{t("Settles a shared bill")}</small> : entry.moved && <small>{t("Money moved, not spent")}</small>}{account && <small><Emoji>{pictureOf(account.kind)} </Emoji>{account.name}{entry.tells && <> • <span className="num">{t("Balance {amount}", { amount: rupees(entry.balance) })}</span></>}</small>}</div>
        <span className={`amount num ${entry.label.startsWith("+") ? "in" : "out"}`}>{entry.label.startsWith("+") ? "+" : "−"}{rupees(entry.amount)}</span>
        <span className="tools"><button type="button" className="icon-button" aria-label={entry.off ? t("Put back {name}", { name }) : t("Leave out {name}", { name })} onClick={() => change({ off: !entry.off })}><Icon name={entry.off ? "plus" : "close"} /></button></span>
      </div>
      {!entry.off && <div className="told-more">
        <select className="input" aria-label={t("Category of {name}", { name })} value={entry.label} onChange={(e) => choose(e.target.value)}>
          <optgroup label={t("Expense")}>{withOwn(categories, entry.label, false).map((c) => <option key={c} value={c}>{emojiOf(c)} {t(c)}</option>)}</optgroup>
          <optgroup label={t("Income")}>{withOwn(INCOME_TYPES, entry.label, true).map((c) => <option key={c} value={`+${c}`}>{emojiOf(c)} {t(c)}</option>)}</optgroup>
        </select>
        <label className="told-day"><span aria-hidden="true">{entry.date === day ? t("Today") : entry.date === addDays(day, -1) ? t("Yesterday") : showDay(entry.date, t.locale, { day: "numeric", month: "short", ...(entry.date.slice(0, 4) !== day.slice(0, 4) && { year: "numeric" }) })}</span><input type="date" aria-label={t("Date of {name}", { name })} value={entry.date} min="1970-01-01" max="2099-12-31" onChange={(e) => e.target.value && change({ date: e.target.value })} onClick={(e) => { try { e.currentTarget.showPicker?.(); } catch { /* the field itself still works */ } }} /></label>
      </div>}
      {!entry.off && entry.doubt && <p className="warn small">{t("The message has more than one amount. Check this one.")}</p>}
      {!entry.off && !entry.sure && !entry.back && <div className="told-ideas" role="group" aria-label={t("Which category is {name}?", { name })}><span className="warn">{entry.ideas.length ? t("Not sure. Maybe") : t("Not sure. Check the category.")}</span>{entry.ideas.map((x) => <button key={x} type="button" className="button" onClick={() => choose(x)}>{t(x.replace("+", ""))}</button>)}</div>}
    </li>
  );
}

const NOTHING = [];
export function Talk({ onDone, focus = false, start = "" }) {
  const t = useT();
  const id = useId();
  const rows = useData((s) => s.rows);
  const budget = useData((s) => s.budget);
  const { expenses, income, accounts } = rows;
  const [from, setFrom] = useState(() => lastUsed("expenses", accounts));
  const [text, setText] = useState(start);
  const [ai, setAi] = useState(null);
  const [changes, setChanges] = useState({}); // what the person changed, by place and words
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  const field = useRef(null);
  const before = useRef("");
  const ear = useEar((heard) => setText([before.current, heard].filter(Boolean).join(", ").slice(0, 4000)), setProblem);

  const wake = () => { if (!ai) loadAi().then(setAi, () => setProblem(t("This part is not on your device yet. Connect to the internet and try again."))); };
  useEffect(() => { if (focus) { field.current?.focus(); wake(); } }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Loaded while nothing else happens, so the first entry shows at once.
  useEffect(() => {
    const later = globalThis.requestIdleCallback ?? ((f) => setTimeout(f, 1500));
    const id = later(() => loadAi().then(setAi, () => {}), { timeout: 4000 });
    return () => (globalThis.cancelIdleCallback ?? clearTimeout)(id);
  }, []);

  // Typing never waits for the sorting.
  const calm = useDeferredValue(text);
  const used = Boolean(calm.trim());
  const lesson = useMemo(() => (used && ai ? ai.learn({ expenses, income, limits: budget.limits }) : null), [used, ai, expenses, income, budget.limits]);
  const [found, skipped] = useMemo(() => {
    if (!lesson) return [[], []];
    const times = {};
    const how = { today: today(), sort: ai.sort, lesson };
    const message = ai.understandMessages(calm, how);
    const recorded = (e) => (e.label.startsWith("+") ? income : expenses).some((r) => r.date === e.date && r.amount === e.amount);
    return [(message?.entries.map((e) => (recorded(e) ? { ...e, known: true, off: true } : e)) ?? ai.understand(calm, how)).map((entry) => {
      const words = `${entry.amount}|${entry.description}`;
      const key = `${words}|${(times[words] = (times[words] || 0) + 1)}`;
      return { ...entry, key, ...changes[key] };
    }), message?.skipped ?? []];
  }, [calm, ai, lesson, changes, expenses, income]);
  // "how much did I spend on Swiggy?" is a question, not an entry. Only typing decides that, never a bank message.
  const answer = useMemo(() => {
    if (!used || !ai || skipped.length || found.some((e) => e.tails) || !ai.asks(calm, found.length > 0)) return null;
    const a = ai.reply(calm, { rows, budget, today: today(), sort: ai.sort });
    return a.unclear && !/\?\s*$/.test(calm) ? null : a;
  }, [used, ai, calm, found, skipped, rows, budget]);
  const entries = answer ? NOTHING : found;
  // A bank message knows its account. An older message does not know what is in it now.
  const owner = (e) => (e.tails ? accountFor(accounts, e.tails) : null);
  const tells = (e) => { const a = typeof e.balance === "number" && owner(e); return Boolean(a) && entries.filter((x) => owner(x) === a).length === 1 && (e.date === today() || e.date > dayOf(new Date(a.balance_at))); };
  const typed = entries.some((e) => !e.tails);
  const chosen = entries.filter((e) => !e.off);

  const save = async (event) => {
    event.preventDefault();
    if (busy || !chosen.length || calm !== text) return;
    ear.stop();
    setBusy(true);
    setProblem("");
    try {
      const at = new Date().toISOString();
      const { stored, waiting, failed, problem: wrong } = await actions.addTogether(chosen.map((e) => {
        const { label, amount, date, description } = e;
        const values = { amount, date, description, ...(accounts.length && { account_id: (e.tails ? owner(e)?.id : from) || null, created_at: at }) };
        return label.startsWith("+") ? { table: "income", values: { ...values, type: label.slice(1) } } : { table: "expenses", values: { ...values, category: label, ...(rows.trips.length && { trip_id: tripFor(rows.trips, { date, category: label }) }) } };
      }));
      // Set at the same moment, so the balance that the bank told already includes this payment.
      if (!failed.length && !waiting) for (const e of entries.filter(tells)) await actions.save("accounts", owner(e).id, { balance: e.balance, balance_at: e.date === today() ? at : new Date(`${e.date}T23:59:59`).toISOString() });
      if (typed && accounts.length) keepUsed("expenses", from);
      if (stored.length) {
        const undo = async () => { for (const { table, id: one } of stored) await actions.remove(table, { id: one }); };
        toast(waiting ? t("Saved on this device. It is sent when you're online.") : t("Entries added: {count}", { count: stored.length }), { undo: () => undo().catch((error) => toast(say(error))) });
      }
      if (failed.length) { // what is stored must not be sent again
        const left = new Set(failed.map((i) => chosen[i].key));
        setChanges({ ...changes, ...Object.fromEntries(chosen.filter((e) => !left.has(e.key)).map((e) => [e.key, { ...changes[e.key], off: true }])) });
        setProblem(say(wrong));
      } else { setText(""); setChanges({}); onDone?.(); }
    } catch (error) { setProblem(say(error)); }
    setBusy(false);
  };

  return (
    <form className="told" onSubmit={save} noValidate>
      <label className="sr" htmlFor={id}>{t("What did you spend or receive?")}</label>
      <div className="told-field">
        <textarea id={id} ref={field} className="input" rows={1} value={text} maxLength={4000} autoComplete="off" enterKeyHint="done" placeholder={ear.on ? t("Listening…") : t("chai 20, auto 150, kal Swiggy 340")} aria-describedby={`${id}-h`}
          onFocus={wake} onChange={(e) => { setText(e.target.value); wake(); }} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) save(e); }} />
        <EarButton ear={ear} onClick={() => { wake(); before.current = text.trim(); ear.hear(); }} />
      </div>
      <div className="told-help" id={`${id}-h`}>
        {focus
          ? <p className="soft small">{t("Add entries, ask a question or paste a bank message, in English, Hindi, Telugu or mixed. Worked out on your device.")}{canListen() && ` ${t("Speech is written down by your phone or browser, which may send the sound to its maker.")}`}</p>
          : <p className="soft small">{t("Entries, questions or a bank message. Worked out on your device.")}{canListen() && ` ${t("Speech may be sent to the maker of your phone or browser.")}`}</p>}
        <EarLanguage ear={ear} />
      </div>
      {problem && <p className="form-error" role="alert">{problem}</p>}
      {answer && <div className="talk" role="status"><div className="assistant"><Answer a={answer} /></div></div>}
      {entries.length > 0 && <>
        <ul className="lines told-list">{entries.map((e) => <Line key={e.key} entry={tells(e) ? { ...e, tells: true } : e} account={owner(e)} change={(value) => setChanges({ ...changes, [e.key]: { ...changes[e.key], ...value } })} />)}</ul>
        {typed && accounts.length > 0 && <label className="told-from"><span className="soft small">{t("Account")}</span><select className="input" value={from} onChange={(e) => setFrom(e.target.value)}><option value="">{t("No account")}</option>{accounts.map((a) => <option key={a.id} value={a.id}>{pictureOf(a.kind)} {a.name}</option>)}</select></label>}
        <div className="save-bar"><button type="submit" className="button main-action" disabled={busy || !chosen.length}>{busy ? t("Saving…") : chosen.length === 1 ? t("Add 1 entry") : t("Add {count} entries", { count: chosen.length })}</button>
          <span className="soft num">{[[t("Money out"), chosen.filter((e) => !e.label.startsWith("+"))], [t("Money in"), chosen.filter((e) => e.label.startsWith("+"))]].filter(([, x]) => x.length).map(([name, x]) => `${name} ${rupees(total(x))}`).join(t.comma)}</span></div>
      </>}
      {used && ai && !answer && !entries.length && <p className="soft" role="status">{skipped.length ? t(NO_ENTRY[skipped[0]]) : t("Add an amount, like “chai 20”.")}</p>}
      <p className="sr" aria-live="polite">{entries.length > 0 && t("Entries understood: {count}", { count: entries.length })}</p>
    </form>
  );
}

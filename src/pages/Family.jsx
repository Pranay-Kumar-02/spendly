import { useState } from "react";
import { actions, useData, useRows } from "../data/index.js";
import { addMonths, dayOf, monthOf, showDay, showMonth, today } from "../lib/dates.js";
import { showCode } from "../lib/family.js";
import { shareText } from "../lib/files.js";
import { number, rupees } from "../lib/money.js";
import { inMonth } from "../lib/summary.js";
import { m, useT } from "../i18n/index.js";
import { SITE } from "../server.js";
import { useCategories } from "../ui/category.js";
import { Confirm, Dialog } from "../ui/Dialog.jsx";
import { openEdit } from "../ui/EntryDialog.jsx";
import { Emoji, Tile, emojiOf } from "../ui/emoji.jsx";
import { FamilyMoney, useFamilyMonth } from "../ui/Family.jsx";
import { FormDialog } from "../ui/Form.jsx";
import { Step } from "../ui/Month.jsx";
import { Empty, Page, Section } from "../ui/Page.jsx";
import { PickExpenses } from "../ui/Pick.jsx";
import { say } from "../ui/say.js";
import { toast } from "../ui/toast.jsx";

const SHORT = { day: "numeric", month: "short" };
const SOME = 30;
const ME = { name: "person", label: m("Your name for the others"), type: "text", required: true, max: 80 };
const NAME = { name: "family_name", label: m("Name of the family budget"), type: "text", required: true, max: 60, focus: true, hint: m("For example Home, or Flat 302") };
const BUDGET = { name: "monthly", label: m("Budget for a month"), type: "money", zero: true };
const CODE = { name: "invite", label: m("Code"), type: "text", required: true, focus: true, max: 20, hint: m("The 12 letters and digits that you were sent") };

/** The first time: begin a family budget, or come into one. */
function Begin() {
  const t = useT();
  const name = useData((s) => s.settings.display_name || s.user?.user_metadata?.display_name || "");
  const [form, setForm] = useState(null);
  const begin = (v) => actions.family("family_create", { ...v, monthly: v.monthly || 0 });
  const join = async (v) => {
    const family = await actions.family("family_join", v);
    if (!family) throw Object.assign(new Error("no such code"), { shown: t("This code is wrong or too old, or the family is full. Ask for a new one.") });
    toast(t("You are now in {name}", { name: family.name }));
  };
  return (
    <>
      <Empty icon="🏡" title={t("One budget for the family")} action={<div className="save-bar" style={{ justifyContent: "center" }}><button type="button" className="button main-action" onClick={() => setForm("begin")}>{t("Start a family budget")}</button><button type="button" className="button" onClick={() => setForm("join")}>{t("I have a code")}</button></div>}>{t("With your partner, your parents or your flatmates, each on their own phone. Everybody decides which of their expenses the others see.")}</Empty>
      {form === "begin" && <FormDialog title={t("Start a family budget")} submit={t("Start")} fields={[NAME, BUDGET, ME]} start={{ person: name }} onClose={() => setForm(null)} onSave={begin} />}
      {form === "join" && <FormDialog title={t("I have a code")} submit={t("Join")} intro={t("The members then see your name, and the expenses that you share.")} fields={[CODE, ME]} start={{ person: name }} onClose={() => setForm(null)} onSave={join} />}
    </>
  );
}

/** The code that lets somebody in. Making a new one ends the old one. */
function Invite({ family, onClose }) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const make = async () => {
    setBusy(true);
    setProblem("");
    try { await actions.family("family_invite"); } catch (error) { setProblem(say(error)); }
    setBusy(false);
  };
  const until = family.code && showDay(dayOf(new Date(family.code_until)), t.locale, SHORT);
  const send = async () => {
    const text = t("Join our budget {name} in Spendly. Open More, then Family budget, and enter this code: {code}. It works until {date}.", { name: family.name, code: showCode(family.code), date: until });
    try { if ((await shareText(`${text}\n${SITE}`)) === "copied") toast(t("Copied. Paste it into a chat.")); } catch { toast(text); }
  };
  return (
    <Dialog title={t("Invite somebody")} onClose={onClose}>
      <div className="form">
        <p>{t("Whoever has the code can join and sees what is shared. Send it only to people you trust.")}</p>
        {family.code ? <>
          <p className="code num" dir="ltr">{showCode(family.code)}</p>
          <p className="soft small">{t("Works until {date}", { date: until })}</p>
        </> : <p className="soft small">{t("There is no code that works at the moment.")}</p>}
        {problem && <p className="form-error" role="alert">{problem}</p>}
        <div className="ends"><button type="button" className={`button ${family.code ? "" : "main-action"}`} disabled={busy} onClick={make}>{busy ? t("One moment…") : t("Make a new code")}</button>{family.code && <button type="button" className="button main-action" disabled={busy} onClick={send}>{t("Send the code")}</button>}</div>
      </div>
    </Dialog>
  );
}

function Always({ family, onClose }) {
  const t = useT();
  const own = useCategories();
  const categories = [...own, ...family.categories.filter((c) => !own.includes(c))];
  const [on, setOn] = useState(family.categories);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const save = async (event) => {
    event.preventDefault();
    setBusy(true);
    try { await actions.family("family_share", { names: on }); onClose(); } catch (error) { setProblem(say(error)); setBusy(false); }
  };
  return (
    <Dialog title={t("Share by itself")} onClose={onClose}>
      <form className="form" onSubmit={save}>
        <p>{t("New expenses in these categories count for the family at once. You can change that in each expense.")}</p>
        <ul className="lines pick">{categories.map((c) => <li key={c} className="row"><label className="row what"><input type="checkbox" checked={on.includes(c)} onChange={() => setOn(on.includes(c) ? on.filter((x) => x !== c) : [...on, c])} /><span className="what"><strong>{emojiOf(c)} {t(c)}</strong></span></label></li>)}</ul>
        {problem && <p className="form-error" role="alert">{problem}</p>}
        <div className="ends"><button type="button" className="button quiet" onClick={onClose}>{t("Cancel")}</button><button type="submit" className="button main-action" disabled={busy}>{busy ? t("Saving…") : t("Save")}</button></div>
      </form>
    </Dialog>
  );
}

/** Ticks which of the person's own expenses of a month the others see. */
function Choose({ family, month, onClose }) {
  const t = useT();
  const expenses = useRows("expenses");
  const [list] = useState(() => inMonth(expenses, month));
  const mine = (r) => r.family_id === family.id;
  const save = async (on) => {
    const [put, take] = [list.filter((r) => on.has(r.id) && !mine(r)), list.filter((r) => !on.has(r.id) && mine(r))];
    if (put.length) await actions.changeMany("expenses", put.map((r) => r.id), { family_id: family.id });
    if (take.length) await actions.changeMany("expenses", take.map((r) => r.id), { family_id: null });
  };
  return <PickExpenses title={showMonth(month, t.locale)} intro={t("Tick what counts for the family. The others see amount, date, category and note.")} none={t("You have no expenses in this month.")} list={list} start={list.filter(mine).map((r) => r.id)} onSave={save} onClose={onClose} />;
}

function Together({ family }) {
  const t = useT();
  const day = today();
  const [month, setMonth] = useState(monthOf(day));
  const { money, problem } = useFamilyMonth(month, day);
  const expenses = useRows("expenses");
  const [open, setOpen] = useState(null);
  const [shown, setShown] = useState(SOME);
  const close = () => setOpen(null);
  const go = (step) => { setMonth(addMonths(month, step)); setShown(SOME); };
  const names = Object.fromEntries(family.members.map((x) => [x.id, x.me ? t("You") : x.name]));
  const edit = (id) => { const row = expenses.find((r) => r.id === id); if (row) openEdit("expenses", row); };
  return (
    <>
      <Step title={showMonth(month, t.locale)} back={() => go(-1)} next={month < monthOf(day) && (() => go(1))} />
      {!money ? <p className="soft" role="status">{problem ? say(problem) : t("Loading…")}</p> : <>
        {problem && <p className="notice" role="status">{say(problem)}</p>}
        <Section icon="🏡" title={family.name} side={family.owner && <button type="button" className="link" onClick={() => setOpen("change")}>{t("Change")}</button>}><FamilyMoney family={family} money={money} /></Section>
        <Section icon="👥" title={t("Who spent what")} side={family.owner && <button type="button" className="link" onClick={() => setOpen("invite")}>{t("Invite somebody")}</button>}>
          <ul className="lines">{money.members.map((x) => (
            <li key={x.id} className="row"><Tile>👤</Tile><span className="what"><strong>{x.name}{x.me && <span className="soft"> ({t("You")})</span>}</strong><small>{[x.owner && t("Owner"), money.spent > 0 && t("{percent}% of everything", { percent: number(x.part) })].filter(Boolean).join(" • ")}</small></span><span className="amount num">{rupees(x.amount)}</span>{family.owner && !x.me && <span className="tools"><button type="button" className="icon-button delete" onClick={() => setOpen({ out: x })} aria-label={t("Take {name} out", { name: x.name })}><Emoji>🗑️</Emoji></button></span>}</li>
          ))}</ul>
          {family.members.length === 1 && <p className="soft small" style={{ marginTop: 12 }}>{t("You are alone here so far. Invite the others with a code.")}</p>}
        </Section>
        {money.categories.length > 0 && <Section icon="🧺" title={t("What it went on")}><ul className="lines">{money.categories.map((c) => <li key={c.name} className="row"><Tile of={c.name} /><span className="what"><strong>{t(c.name)}</strong></span><span className="amount num">{rupees(c.amount)}</span></li>)}</ul></Section>}
        <Section icon="🧾" title={t("Shared expenses")} side={<button type="button" className="link" onClick={() => setOpen("choose")}>{t("Choose expenses")}</button>}>
          {money.rows.length ? <ul className="lines">{money.rows.slice(0, shown).map((r) => {
            const own = family.members.some((x) => x.me && x.id === r.member);
            return <li key={r.id} className="row"><Tile of={r.category} /><span className="what"><strong>{r.description || t(r.category || "Other")}</strong><small>{names[r.member]} • {showDay(r.date, t.locale, SHORT)}</small></span><span className="amount num">{rupees(r.amount)}</span>{own && <span className="tools"><button type="button" className="icon-button" onClick={() => edit(r.id)} aria-label={t("Change {name}", { name: r.description || t(r.category || "Other") })}><Emoji>✏️</Emoji></button></span>}</li>;
          })}</ul> : <p className="soft small">{t("Nothing is shared in this month yet. Choose some of your expenses, or pick \"Counts for\" when you add one.")}</p>}
          {money.rows.length > shown && <p style={{ marginTop: "1rem", textAlign: "center" }}><button type="button" className="button" onClick={() => setShown(shown + SOME)}>{t("Show {count} more", { count: Math.min(SOME, money.rows.length - shown) })}</button></p>}
        </Section>
      </>}
      <Section icon="🔁" title={t("Share by itself")} side={<button type="button" className="link" onClick={() => setOpen("always")}>{t("Choose")}</button>}>
        <p>{family.categories.length ? family.categories.map((c) => `${emojiOf(c)} ${t(c)}`).join(t.comma) : t("No category yet. Choose some, like groceries or rent, and new expenses in them count for the family at once.")}</p>
      </Section>
      <div className="row-actions"><button type="button" className="button" onClick={() => setOpen("leave")}>{t("Leave the family budget")}</button></div>
      {open === "change" && <FormDialog title={t("Change the family budget")} submit={t("Save changes")} fields={[NAME, BUDGET]} start={{ family_name: family.name, monthly: family.budget || "" }} onClose={close} onSave={(v) => actions.family("family_change", { ...v, monthly: v.monthly || 0 })} />}
      {open === "invite" && <Invite family={family} onClose={close} />}
      {open === "always" && <Always family={family} onClose={close} />}
      {open === "choose" && <Choose family={family} month={month} onClose={close} />}
      {open === "leave" && <Confirm title={t("Leave the family budget")} action={t("Leave")} text={[t("Your expenses stay with you, and the others no longer see them."), family.members.length === 1 ? t("Nobody else is here, so the family budget is deleted.") : family.owner && t("The member who has been here longest becomes the owner.")].filter(Boolean).join(" ")} onConfirm={() => actions.family("family_leave")} onClose={close} />}
      {open?.out && <Confirm title={t("Take {name} out", { name: open.out.name })} action={t("Take out")} text={t("{name} keeps their own expenses, and you no longer see them. Make a new code if they still have one that works.", { name: open.out.name })} onConfirm={() => actions.family("family_leave", { member: open.out.id })} onClose={close} />}
    </>
  );
}

export default function Family() {
  const t = useT();
  const family = useData((s) => s.family);
  return (
    <Page title={t("Family budget")}>
      {family ? <Together key={family.id} family={family} /> : family === false ? <Empty icon="🏡" title={t("Not ready yet")}>{t("The database is missing something this version needs. The developer has to update it.")}</Empty> : <Begin />}
    </Page>
  );
}

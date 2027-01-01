// The first minute of a new person: language, income, budget, and what Home should show. Everything can be skipped.
import { useEffect, useRef, useState } from "react";
import { actions, useData, useKept } from "../data/index.js";
import { today } from "../lib/dates.js";
import { percent, rupees } from "../lib/money.js";
import { USES, firstBudget, homeFor, isEmpty, usesOf } from "../lib/welcome.js";
import { m, useT } from "../i18n/index.js";
import { Dialog } from "./Dialog.jsx";
import { openAdd, useAdding } from "./EntryDialog.jsx";
import { Emoji, Tile } from "./emoji.jsx";
import { Form } from "./Form.jsx";
import { Languages } from "./Languages.jsx";
import { Switch } from "./Page.jsx";
import { say } from "./say.js";

const ASKED = 4; // the last window only says what to do next

export function Guide({ onClose }) {
  const t = useT();
  const budget = useData((s) => s.budget);
  const [hidden, setHidden] = useKept("home", []);
  const [favourites, setFavourites] = useKept("favourites", []);
  const [step, setStep] = useState(1);
  const [income, setIncome] = useState("");
  const [came, setCame] = useState(false);
  const [uses, setUses] = useState(null); // null: not touched yet
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const head = useRef(null);
  const moved = useRef(false);
  useEffect(() => { if (moved.current) head.current?.focus(); }, [step]);
  const to = (next) => { moved.current = true; setProblem(""); setStep(next); };
  const picked = uses ?? usesOf(favourites);
  const turn = (id) => setUses(picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id]);

  const keepIncome = async ({ amount }) => {
    // Written down once, also when the person comes back to this step.
    if (came && amount > 0) { await actions.addEntry("income", { amount, type: "Salary", description: "", date: today() }); setCame(false); }
    setIncome(amount || "");
    to(3);
  };
  const keepBudget = async ({ total }) => {
    if ((total || 0) !== budget.total) await actions.saveBudget({ total: total || 0, limits: budget.limits });
    to(4);
  };
  const keepHome = async () => {
    setBusy(true);
    setProblem("");
    try {
      const next = homeFor(picked, { hidden, favourites });
      await Promise.all([setHidden(next.hidden), setFavourites(next.favourites)]);
      to(5);
    } catch (error) { setProblem(say(error)); }
    setBusy(false);
  };
  const title = [t("Choose your language"), t("What comes in each month?"), t("How much do you want to spend in a month?"), t("What do you want to use?"), t("You are ready")][step - 1];
  return (
    <Dialog title={t("Welcome to Spendly")} onClose={onClose}>
      <div className="welcome">
        {step <= ASKED && <p className="soft small">{t("Step {step} of {count}", { step, count: ASKED })}</p>}
        <h3 ref={head} tabIndex={-1}>{title}</h3>
        {step === 1 && <>
          <Languages />
          <div className="ends"><button type="button" className="button quiet later" onClick={onClose}>{t("Skip")}</button><button type="button" className="button main-action" onClick={() => to(2)}>{t("Next")}</button></div>
        </>}
        {step === 2 && <Form key="income" fields={[{ name: "amount", label: m("Salary or other income in a month"), type: "money", big: true, zero: true }]} start={{ amount: String(income) }} submit={t("Next")} leave={t("Back")} onClose={() => to(1)} onSave={keepIncome}
          intro={t("It helps to suggest a budget. Leave it empty if you like.")}>
          <Switch icon="💰" label={t("It has come in this month")} hint={t("Adds it to your income with today's date")} on={came} onChange={(e) => setCame(e.target.checked)} />
        </Form>}
        {step === 3 && <Form key="budget" fields={[{ name: "total", label: m("Monthly budget"), type: "money", big: true, zero: true }]} start={{ total: String(budget.total || firstBudget(income) || "") }} submit={t("Next")} leave={t("Back")} onClose={() => to(2)} onSave={keepBudget}
          intro={t("Home then shows what is safe to spend today.")}>
          {({ total }) => <Left income={income} total={total} />}
        </Form>}
        {step === 4 && <>
          <p className="soft small">{t("Home shows only what fits. Everything else stays under More.")}</p>
          <ul className="lines pick whole">{USES.map(([id, icon, name]) => <li key={id} className="row"><label className="row what"><input type="checkbox" checked={picked.includes(id)} onChange={() => turn(id)} /><Tile>{icon}</Tile><span>{t(name)}</span></label></li>)}</ul>
          {problem && <p className="form-error" role="alert">{problem}</p>}
          <div className="ends"><button type="button" className="button quiet" onClick={() => to(3)}>{t("Back")}</button><button type="button" className="button main-action" disabled={busy} onClick={keepHome}>{t("Done")}</button></div>
        </>}
        {step > ASKED && <>
          <ul className="lines">
            {[["➕", t("Write down what you spend"), t("The plus button is on every page.")], ["🎤", t("Or just say it"), t("For example: tea 20, bus 50")], ["☰", t("Find everything else under More"), t("Search finds pages, people and expenses.")]].map(([icon, name, text]) => <li key={icon} className="row"><Tile>{icon}</Tile><span className="what"><strong>{name}</strong><small>{text}</small></span></li>)}
          </ul>
          <div className="ends"><button type="button" className="button quiet" onClick={onClose}>{t("Look around")}</button><button type="button" className="button main-action" onClick={() => { onClose(); openAdd("expenses"); }}>{t("Add the first expense")}</button></div>
        </>}
      </div>
    </Dialog>
  );
}

/** What the budget leaves of the income. */
function Left({ income, total }) {
  const t = useT();
  const plan = Number(String(total).replace(/,/g, ""));
  if (!(income > 0) || !(plan > 0)) return null;
  const left = income - plan;
  return <p className="hint-box" aria-live="polite"><Emoji>{left >= 0 ? "🐷" : "⚠️"}</Emoji><span>{left >= 0 ? t("This leaves {amount} a month to save, {percent}% of your income.", { amount: rupees(left), percent: Math.round(percent(left, income)) }) : t("This is {amount} more than comes in.", { amount: rupees(-left) })}</span></p>;
}

/** Opens the guide once, for an account in which nothing was entered yet. */
export function Welcome() {
  const fresh = useData((s) => s.status === "ready" && !s.stale && !s.refreshing && isEmpty(s));
  const adding = useAdding();
  const [seen, setSeen, asked] = useKept("welcomed", false);
  const [open, setOpen] = useState(false);
  if (!open && fresh && asked && !seen && !adding) setOpen(true);
  return open && <Guide onClose={() => { setSeen(true); setOpen(false); }} />;
}

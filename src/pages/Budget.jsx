import { useState } from "react";
import { actions, useData, useRows } from "../data/index.js";
import { monthOf, showMonth, today } from "../lib/dates.js";
import { parseAmount, percent, rupees, total } from "../lib/money.js";
import { CATEGORIES, byCategory, inMonth } from "../lib/summary.js";
import { useT } from "../i18n/index.js";
import { say } from "../ui/say.js";
import { toast } from "../ui/toast.jsx";
import { Figures, Meter, Page, Section } from "../ui/Page.jsx";

export default function Budget() {
  const t = useT();
  const budget = useData((s) => s.budget);
  const expenses = useRows("expenses");
  const month = monthOf(today());
  const mine = inMonth(expenses, month);
  const spent = total(mine);
  const groups = new Map(byCategory(mine).map((c) => [c.name, c.amount]));
  const names = [...new Set([...CATEGORIES, ...Object.keys(budget.limits), ...groups.keys()])];
  const [draft, setDraft] = useState(null);
  const [errors, setErrors] = useState({});
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  const shown = (key) => draft?.[key] ?? String((key === "total" ? budget.total : budget.limits[key]) || "");
  const type = (key, value) => { setDraft({ ...draft, [key]: value }); setErrors({ ...errors, [key]: false }); };

  const save = async (event) => {
    event.preventDefault();
    const read = Object.fromEntries(["total", ...names].map((key) => [key, shown(key).trim() ? parseAmount(shown(key), { zero: true }) : 0]));
    const wrong = Object.fromEntries(Object.entries(read).filter(([, v]) => v === null).map(([k]) => [k, true]));
    setErrors(wrong);
    if (Object.keys(wrong).length) return;
    const { total: sum, ...limits } = read;
    setBusy(true);
    setProblem("");
    try {
      await actions.saveBudget({ total: sum, limits: Object.fromEntries(Object.entries(limits).filter(([, v]) => v > 0)) });
      setDraft(null);
      toast(t("Budget saved"));
    } catch (error) { setProblem(say(error)); }
    setBusy(false);
  };
  const box = (key, label) => (
    <div className="with-unit"><span aria-hidden="true">₹</span><input className="input num" inputMode="decimal" autoComplete="off" maxLength={20} aria-label={label} aria-invalid={errors[key] || undefined} placeholder={key === "total" ? "" : t("No limit")} value={shown(key)} onChange={(e) => type(key, e.target.value)} /></div>
  );
  const planned = total(names.map((n) => ({ amount: draft?.[n] !== undefined ? parseAmount(draft[n]) || 0 : budget.limits[n] || 0 })));
  const sum = draft?.total !== undefined ? parseAmount(draft.total) || 0 : budget.total;
  return (
    <Page narrow title={t("Budget")} note={t("What you plan to spend in a month. Home uses it to work out what is safe to spend each day.")}>
      <form onSubmit={save} noValidate>
        <div className="budget-line"><strong>{t("Each month")}</strong>{box("total", t("Monthly budget"))}</div>
        {errors.total && <p className="form-error">{t("Enter an amount, like 250 or 1,250.50")}</p>}
        <Section title={showMonth(month, t.locale)}>
          <Figures items={[[t("Spent"), rupees(spent)], budget.total > 0 && [t("Left"), rupees(budget.total - spent), budget.total < spent && "bad"], budget.total > 0 && [t("Used"), `${Math.round(percent(spent, budget.total))}%`]]} />
          {budget.total > 0 && <div style={{ marginTop: "0.875rem" }}><Meter value={percent(spent, budget.total)} label={t("Used")} /></div>}
        </Section>
        <Section title={t("Limits for categories")} side={planned > 0 && <span className={`small ${sum > 0 && planned > sum ? "warn" : "soft"}`}>{sum > 0 && planned > sum ? t("Limits add up to {amount}, more than the budget", { amount: rupees(planned) }) : t("Limits add up to {amount}", { amount: rupees(planned) })}</span>}>
          <ul className="lines">
            {names.map((name) => {
              const [used, limit] = [groups.get(name) || 0, budget.limits[name]];
              return (
                <li key={name} className="budget-line">
                  <div><strong>{t(name)}</strong><small className="soft num">{limit ? t("{spent} of {limit} spent", { spent: rupees(used), limit: rupees(limit) }) : t("{amount} spent", { amount: rupees(used) })}</small>{limit > 0 && <Meter value={percent(used, limit)} label={t(name)} />}</div>
                  <div>{box(name, t("Limit for {category}", { category: t(name) }))}{errors[name] && <p className="form-error">{t("Enter an amount, like 250 or 1,250.50")}</p>}</div>
                </li>
              );
            })}
          </ul>
        </Section>
        {problem && <p className="form-error" role="alert">{problem}</p>}
        <div className="save-bar"><button type="submit" className="button main-action" disabled={busy || !draft}>{busy ? t("Saving…") : t("Save budget")}</button>{draft && <button type="button" className="button quiet" onClick={() => { setDraft(null); setErrors({}); }}>{t("Cancel")}</button>}</div>
      </form>
    </Page>
  );
}

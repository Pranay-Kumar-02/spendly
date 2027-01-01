import { useMemo, useState } from "react";
import { actions, useData, useRows } from "../data/index.js";
import { monthOf, showMonth, today } from "../lib/dates.js";
import { suggestBudget } from "../lib/habits.js";
import { percent, rupees, total } from "../lib/money.js";
import { CATEGORIES, byCategory, inMonth } from "../lib/summary.js";
import { m, useT } from "../i18n/index.js";
import { Emoji, Tile, colourOf } from "../ui/emoji.jsx";
import { Form, FormDialog } from "../ui/Form.jsx";
import { say } from "../ui/say.js";
import { toast } from "../ui/toast.jsx";
import { Hero, Meter, Page } from "../ui/Page.jsx";

export default function Budget() {
  const t = useT();
  const budget = useData((s) => s.budget);
  const month = monthOf(today());
  const expenses = useRows("expenses");
  const mine = inMonth(expenses, month);
  const day = today();
  const idea = useMemo(() => suggestBudget(expenses, day), [expenses, day]);
  const [asked, setAsked] = useState(false);
  const spent = total(mine);
  const groups = new Map(byCategory(mine).map((c) => [c.name, c.amount]));
  const names = [...new Set([...CATEGORIES, ...Object.keys(budget.limits), ...groups.keys()])];
  const [open, setOpen] = useState(null);
  const planned = total(Object.values(budget.limits).map((amount) => ({ amount })));

  const save = (key) => async ({ amount }) => {
    const limits = { ...budget.limits };
    if (key !== "total") { if (amount > 0) limits[key] = amount; else delete limits[key]; }
    await actions.saveBudget({ total: key === "total" ? amount || 0 : budget.total, limits });
    setOpen(null);
    toast(t("Budget saved"));
  };
  const ideas = idea && Object.entries(idea.limits).sort((a, b) => b[1] - a[1]);
  const take = async (values) => {
    const limits = { ...budget.limits };
    for (const [i, [name]] of ideas.entries()) { if (values[`c${i}`] > 0) limits[name] = values[`c${i}`]; else delete limits[name]; }
    const before = budget;
    await actions.saveBudget({ total: values.total, limits });
    toast(t("Budget saved"), { undo: () => actions.saveBudget(before).catch((error) => toast(say(error))) });
  };
  const edit = (key, label, value) => open === key && (
    <div className="edit-line"><Form key={key} fields={[{ name: "amount", label, type: "money", focus: true, zero: true, optional: false }]} start={{ amount: value ? String(value) : "" }} submit={t("Save budget")} onSave={save(key)} onClose={() => setOpen(null)} /></div>
  );
  const button = (key, name) => <button type="button" className="button" style={{ border: 0, background: "var(--background)", color: "var(--link)", minHeight: 38 }} aria-expanded={open === key} aria-label={t("Change {name}", { name })} onClick={() => setOpen(open === key ? null : key)}>{t("Edit")}</button>;
  return (
    <Page title={t("Budget")} hero={<Hero label={t("Total Monthly Budget")} value={rupees(budget.total)}>{budget.total > 0 && <p>{spent > budget.total ? t("Over this month's budget") : t("{left} left in {month}", { left: rupees(budget.total - spent), month: showMonth(month, t.locale) })}</p>}</Hero>}
      actions={idea && <button type="button" className="button" onClick={() => setAsked(true)}><Emoji>✨</Emoji>{t("Suggest a budget")}</button>}>
      <ul className="cards">
        <li>
          <div className="row"><Tile>🏦</Tile><div className="what"><strong>{t("Monthly budget")}</strong><small className="num">{t("{amount} spent", { amount: rupees(spent) })}</small></div>{button("total", t("Monthly budget"))}</div>
          {budget.total > 0 && <><div style={{ marginTop: 12 }}><Meter value={percent(spent, budget.total)} label={t("Used")} /></div><div className="ends-of"><span>{t("{percent}% used", { percent: Math.round(percent(spent, budget.total)) })}</span></div></>}
          {edit("total", m("Monthly budget"), budget.total)}
        </li>
      </ul>
      <h2 className="heading" style={{ marginTop: 20 }}>{t("Set Category Budgets")}</h2>
      {planned > 0 && <p className={`note ${budget.total > 0 && planned > budget.total ? "bad" : ""}`}>{budget.total > 0 && planned > budget.total ? t("Limits add up to {amount}, more than the budget", { amount: rupees(planned) }) : t("Limits add up to {amount}", { amount: rupees(planned) })}</p>}
      <ul className="cards">
        {names.map((name) => {
          const [used, limit] = [groups.get(name) || 0, budget.limits[name] || 0];
          return (
            <li key={name} style={{ "--own": colourOf(name) }}>
              <div className="row"><Tile of={name} colour={colourOf(name)} /><div className="what"><strong>{t(name)}</strong>{limit > 0 ? <small className="own num">{rupees(limit)}</small> : <small>{t("No limit")}</small>}{used > 0 && <small className="num">{t("{amount} spent", { amount: rupees(used) })}</small>}</div>{button(name, t(name))}</div>
              {limit > 0 && <div style={{ marginTop: 12 }}><Meter value={percent(used, limit)} label={t(name)} /></div>}
              {edit(name, t("Limit for {category}", { category: t(name) }), limit)}
            </li>
          );
        })}
      </ul>
      {asked && <FormDialog title={t("Suggest a budget")} submit={t("Use this budget")} onClose={() => setAsked(false)} onSave={take}
        intro={<span className="soft small">{t("This is what you usually spend, from your last full months ({count}), rounded up. Lower what you want to save on.", { count: idea.months })}</span>}
        fields={[{ name: "total", label: m("Monthly budget"), type: "money", required: true, big: true }, ...ideas.map(([name], i) => ({ name: `c${i}`, label: name, type: "money", zero: true, optional: false }))]}
        start={{ total: String(idea.total), ...Object.fromEntries(ideas.map(([, amount], i) => [`c${i}`, String(amount)])) }} />}
    </Page>
  );
}

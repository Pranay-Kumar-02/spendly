import { useState } from "react";
import { actions, useData, useRows } from "../data/index.js";
import { monthOf, showMonth, today } from "../lib/dates.js";
import { percent, rupees, total } from "../lib/money.js";
import { CATEGORIES, byCategory, inMonth } from "../lib/summary.js";
import { m, useT } from "../i18n/index.js";
import { Tile, colourOf } from "../ui/emoji.jsx";
import { Form } from "../ui/Form.jsx";
import { toast } from "../ui/toast.jsx";
import { Hero, Meter, Page } from "../ui/Page.jsx";

export default function Budget() {
  const t = useT();
  const budget = useData((s) => s.budget);
  const month = monthOf(today());
  const mine = inMonth(useRows("expenses"), month);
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
  const edit = (key, label, value) => open === key && (
    <div className="edit-line"><Form key={key} fields={[{ name: "amount", label, type: "money", focus: true, zero: true, optional: false }]} start={{ amount: value ? String(value) : "" }} submit={t("Save budget")} onSave={save(key)} onClose={() => setOpen(null)} /></div>
  );
  const button = (key, name) => <button type="button" className="button" style={{ border: 0, background: "var(--background)", color: "var(--link)", minHeight: 38 }} aria-expanded={open === key} aria-label={t("Change {name}", { name })} onClick={() => setOpen(open === key ? null : key)}>{t("Edit")}</button>;
  return (
    <Page title={t("Budget")} hero={<Hero label={t("Total Monthly Budget")} value={rupees(budget.total)}>{budget.total > 0 && <p>{spent > budget.total ? t("Over this month's budget") : t("{left} left in {month}", { left: rupees(budget.total - spent), month: showMonth(month, t.locale) })}</p>}</Hero>}>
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
    </Page>
  );
}

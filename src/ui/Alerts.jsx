import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useData } from "../data/index.js";
import { RUNS_OUT } from "../lib/advice.js";
import { showDay, today } from "../lib/dates.js";
import { shortage } from "../lib/forecast.js";
import { rupees } from "../lib/money.js";
import { alerts } from "../lib/summary.js";
import { useT } from "../i18n/index.js";
import { Dialog } from "./Dialog.jsx";
import { Emoji } from "./emoji.jsx";

export const dueText = (t, days) => (days < -1 ? t("{count} days late", { count: -days }) : days === -1 ? t("1 day late") : days === 0 ? t("Due today") : days === 1 ? t("Due tomorrow") : t("Due in {count} days", { count: days }));

const dayText = (t, day) => showDay(day, t.locale, { day: "numeric", month: "short" });
/** A tip in the person's language, with its gaps filled. */
export const tipText = (t, { text, values }) => t(text, { ...values, ...(values.category && { category: t(values.category) }), ...(values.day && { day: dayText(t, values.day) }) });

export function useAlerts() {
  const rows = useData((s) => s.rows);
  const budget = useData((s) => s.budget);
  const prefs = useData((s) => s.settings);
  const day = today();
  const ahead = useMemo(() => shortage({ rows, budget: budget.total, today: day }), [rows, budget, day]);
  return alerts({ ahead, expenses: rows.expenses, budget: budget.total, limits: budget.limits, bills: rows.bills, subscriptions: rows.subscriptions, cards: rows.creditcards, today: day, prefs });
}
export function AlertText({ a }) {
  const t = useT();
  if (a.kind === "ahead") return <><strong>{t(RUNS_OUT[a.limit], { day: dayText(t, a.runsOut) })}</strong><small>{a.lessPerDay > 0 ? t("Spending {amount} less a day would keep it.", { amount: rupees(a.lessPerDay) }) : t("See the forecast")}</small></>;
  if (a.kind === "over") return <><strong>{t("Over this month's budget")}</strong><small>{t("{percent}% used", { percent: Math.round(a.used) })}</small></>;
  if (a.kind === "near") return <><strong>{t("Close to this month's budget")}</strong><small>{t("{percent}% used", { percent: Math.round(a.used) })}</small></>;
  if (a.kind === "limitOver" || a.kind === "limitNear") return <><strong>{a.kind === "limitOver" ? t("{category} is over its limit", { category: t(a.name) }) : t("{category} is close to its limit", { category: t(a.name) })}</strong><small className="num">{rupees(a.amount)} {t("of {amount}", { amount: rupees(a.limit) })}</small></>;
  return <><strong>{a.name}</strong><small>{dueText(t, a.days)}{t.comma}<span className="num">{rupees(a.amount)}</span></small></>;
}
export function AlertsButton() {
  const t = useT();
  const list = useAlerts();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="round" onClick={() => setOpen(true)} aria-label={list.length ? t("Alerts: {count}", { count: list.length }) : t("Alerts")}><Emoji>🔔</Emoji>{list.length > 0 && <span className="dot" />}</button>
      {open && <Dialog title={t("Alerts")} onClose={() => setOpen(false)}>
        {list.length ? <ul className="lines">{list.map((a) => <li key={a.id}><Link to={a.to} onClick={() => setOpen(false)} className="row" style={{ textDecoration: "none" }}><span className="what"><AlertText a={a} /></span></Link></li>)}</ul>
          : <p className="soft">{t("Nothing needs your attention. Bills show here three days before they are due, and budgets at 80%.")}</p>}
      </Dialog>}
    </>
  );
}

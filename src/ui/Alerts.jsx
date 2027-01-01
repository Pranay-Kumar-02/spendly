import { useState } from "react";
import { Link } from "react-router-dom";
import { useData } from "../data/index.js";
import { RUNS_OUT } from "../lib/advice.js";
import { showDay, today } from "../lib/dates.js";
import { shortage } from "../lib/forecast.js";
import { withHelpers } from "../lib/helpers.js";
import { number, rupees } from "../lib/money.js";
import { rises } from "../lib/rises.js";
import { once } from "../lib/once.js";
import { alerts } from "../lib/summary.js";
import { useT } from "../i18n/index.js";
import { Dialog } from "./Dialog.jsx";
import { Emoji } from "./emoji.jsx";

export const dueText = (t, days) => (days < -1 ? t("{count} days late", { count: -days }) : days === -1 ? t("1 day late") : days === 0 ? t("Due today") : days === 1 ? t("Due tomorrow") : t("Due in {count} days", { count: days }));

export const trialText = (t, days) => (days <= 1 ? t("The free trial ends tomorrow") : t("The free trial ends in {count} days", { count: days }));

export const endText = (t, days) => (days < -1 ? t("Ended {count} days ago", { count: -days }) : days === -1 ? t("Ended yesterday") : days === 0 ? t("Ends today") : days === 1 ? t("Ends tomorrow") : t("Ends in {count} days", { count: days }));

export const riseText = (t, { fixed, more }) => (fixed ? t("{amount} more than before", { amount: rupees(more) }) : t("{amount} more than usual", { amount: rupees(more) }));

export const serviceText = (t, left) => (left < 0 ? t("The service is {count} km late", { count: number(-left) }) : t("The next service is in {count} km", { count: number(left) }));

export const againText = (t, left) => (left < 0 ? t("Probably used up already") : left === 0 ? t("Probably used up today") : left === 1 ? t("Lasts until about tomorrow") : t("Lasts about {count} more days", { count: left }));

const dayText = (t, day) => showDay(day, t.locale, { day: "numeric", month: "short" });
/** A tip in the person's language, with its gaps filled. */
export const tipText = (t, { text, values }) => t(text, { ...values, ...(values.category && { category: t(values.category) }), ...(values.day && { day: dayText(t, values.day) }) });

// The bell is on every page, and nothing changes from one page to the next.
const alertsOf = once((stored, budget, prefs, day) => {
  const rows = withHelpers(stored, day);
  const ahead = shortage({ rows, budget: budget.total, today: day });
  const higher = rises(stored, day);
  return alerts({ ahead, higher, expenses: rows.expenses, budget: budget.total, limits: budget.limits, bills: rows.bills, subscriptions: rows.subscriptions, cards: rows.creditcards, renewals: rows.renewals, vehicles: rows.vehicles, shares: rows.shares, shopping: rows.shopping, wishes: rows.wishes, today: day, prefs });
});
export const useAlerts = () => alertsOf(useData((s) => s.rows), useData((s) => s.budget), useData((s) => s.settings), today());
export function AlertText({ a }) {
  const t = useT();
  if (a.kind === "ahead") return <><strong>{t(RUNS_OUT[a.limit], { day: dayText(t, a.runsOut) })}</strong><small>{a.lessPerDay > 0 ? t("Spending {amount} less a day would keep it.", { amount: rupees(a.lessPerDay) }) : t("See the forecast")}</small></>;
  if (a.kind === "over") return <><strong>{t("Over this month's budget")}</strong><small>{t("{percent}% used", { percent: Math.round(a.used) })}</small></>;
  if (a.kind === "near") return <><strong>{t("Close to this month's budget")}</strong><small>{t("{percent}% used", { percent: Math.round(a.used) })}</small></>;
  if (a.kind === "limitOver" || a.kind === "limitNear") return <><strong>{a.kind === "limitOver" ? t("{category} is over its limit", { category: t(a.name) }) : t("{category} is close to its limit", { category: t(a.name) })}</strong><small className="num">{rupees(a.amount)} {t("of {amount}", { amount: rupees(a.limit) })}</small></>;
  if (a.kind === "ends" || a.kind === "service") return <><strong>{a.name}</strong><small>{a.kind === "ends" ? endText(t, a.days) : serviceText(t, a.left)}</small></>;
  if (a.kind === "again" || a.kind === "wish") return <><strong>{a.name}</strong><small>{a.kind === "again" ? againText(t, a.left) : t("The wait is over. Do you still want it?")}</small></>;
  if (a.kind === "rise") return <><strong>{a.fixed ? t("{name} costs more now", { name: a.name }) : t("{name} is higher than usual", { name: a.name })}</strong><small>{riseText(t, a)}{t.comma}<span className="num">{rupees(a.amount)}</span></small></>;
  if (a.kind === "refund") return <><strong>{t("Refund from {name}", { name: a.name })}</strong><small>{t("Not back after {count} days", { count: a.days })}{t.comma}<span className="num">{rupees(a.amount)}</span></small></>;
  return <><strong>{a.name}</strong><small>{a.kind === "trial" ? trialText(t, a.days) : dueText(t, a.days)}{t.comma}<span className="num">{rupees(a.amount)}</span></small></>;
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

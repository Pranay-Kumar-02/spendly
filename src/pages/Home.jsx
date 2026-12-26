import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useData } from "../data/index.js";
import { addDays, daysInMonth, monthOf, showDay, showMonth, today } from "../lib/dates.js";
import { add, rupees, total } from "../lib/money.js";
import { byCategory, inMonth, safeToSpend, totals } from "../lib/summary.js";
import { tips } from "../lib/advice.js";
import { m, useT } from "../i18n/index.js";
import { AlertsButton, dueText } from "../ui/Alerts.jsx";
import { Bars } from "../ui/charts.jsx";
import { openAdd } from "../ui/EntryDialog.jsx";
import { Icon } from "../ui/icons.jsx";
import { Ledger } from "../ui/Ledger.jsx";
import { count, grow } from "../ui/motion.js";
import { Outlook } from "../ui/Forecast.jsx";
import { Talk } from "../ui/Talk.jsx";
import { Engraving } from "../ui/Engraving.jsx";
import { Empty, Figures, Page, Section } from "../ui/Page.jsx";
import { daysBetween } from "../lib/dates.js";

m("{amount} is safe to spend today. {days} days are left this month.");

function Amount({ value }) {
  const [shown, setShown] = useState(value);
  const last = useRef(value);
  useEffect(() => { const from = last.current; last.current = value; return count(from, value, setShown); }, [value]);
  return <><span className="big num" aria-hidden="true">{rupees(shown)}</span><span className="sr">{rupees(value)}</span></>;
}

/** The month as a ruler: one mark per day, as tall as that day's spending. */
function Ruler({ expenses, day, perDay }) {
  const t = useT();
  const node = useRef(null);
  const month = monthOf(day);
  const days = daysInMonth(month);
  const spent = useMemo(() => {
    const list = Array(days).fill(0);
    for (const row of inMonth(expenses, month)) list[+row.date.slice(8) - 1] = add(list[+row.date.slice(8) - 1], row.amount);
    return list;
  }, [expenses, month, days]);
  // Rent would flatten every other day, so a day far above the rest is cut off and marked.
  const most = Math.max(...spent);
  const usual = [...spent].filter(Boolean).sort((a, b) => a - b);
  const top = Math.max(Math.min(most, Math.max(perDay, usual[Math.floor(usual.length * 0.8)] || 0) * 2), 1);
  const now = +day.slice(8);
  useEffect(() => grow(node.current?.children, "scaleY"), []);
  return (
    <div role="img" aria-label={most > 0 ? t("Spending per day in {month}. The most in one day was {amount}.", { month: showMonth(month, t.locale), amount: rupees(most) }) : t("Nothing spent yet in {month}", { month: showMonth(month, t.locale) })}>
      <div className="ruler" ref={node} style={{ "--days": days }}>
        {spent.map((v, i) => <i key={i} title={`${showDay(`${month}-${String(i + 1).padStart(2, "0")}`, t.locale, { day: "numeric", month: "short" })}: ${rupees(v)}`} className={`${i + 1 === now ? "now" : perDay > 0 && v > perDay ? "high" : ""} ${v > top ? "cut" : ""}`} style={{ "--h": `${Math.min(v / top, 1) * 100}%`, "--min": v > 0 ? "3px" : 0, transformOrigin: "bottom" }} />)}
      </div>
      {perDay > 0 && <p className="sr">{t("Orange days are above an even share of the budget.")}</p>}
      <div className="ruler-ends"><span>{showDay(`${month}-01`, t.locale, { day: "numeric", month: "short" })}</span><span>{showDay(`${month}-${days}`, t.locale, { day: "numeric", month: "short" })}</span></div>
    </div>
  );
}

function Today({ day }) {
  const t = useT();
  const rows = useData((s) => s.rows);
  const budget = useData((s) => s.budget.total);
  const safe = safeToSpend({ budget, expenses: rows.expenses, bills: rows.bills, subscriptions: rows.subscriptions, today: day });
  if (!safe) {
    const spent = total(inMonth(rows.expenses, monthOf(day)));
    return (
      <section className="today"><Engraving /><h2>{t("Spent this month")}</h2><Amount value={spent} />
        <p className="soft">{t("Set a monthly budget to see how much is safe to spend each day.")} <Link to="/budget">{t("Set a budget")}</Link></p>
        <Ruler expenses={rows.expenses} day={day} perDay={0} /></section>
    );
  }
  const passed = safe.today < 0;
  return (
    <section className="today">
      <Engraving />
      <h2>{passed ? t("Over today's share by") : t("Safe to spend today")}</h2>
      <Amount value={Math.abs(safe.today)} />
      <p className="soft">
        {safe.over ? t("This month's budget is used up.") : t("{left} of {budget} is left for {days} days.", { left: rupees(safe.left), budget: rupees(safe.budget), days: safe.daysLeft })}
        {safe.due > 0 && ` ${t("{amount} is set aside for bills and subscriptions.", { amount: rupees(safe.due) })}`}
      </p>
      <Ruler expenses={rows.expenses} day={day} perDay={safe.budget / daysInMonth(safe.month)} />
    </section>
  );
}

function Upcoming({ day }) {
  const t = useT();
  const rows = useData((s) => s.rows);
  const until = addDays(day, 14);
  const list = [
    ...rows.bills.filter((b) => !b.is_paid).map((b) => ({ id: b.id, name: b.name, amount: b.amount, date: b.due_date, to: "/bills" })),
    ...rows.creditcards.filter((c) => c.due_amount > 0).map((c) => ({ id: c.id, name: c.card_name, amount: c.due_amount, date: c.due_date, to: "/creditcard" })),
    ...rows.subscriptions.map((s) => ({ id: s.id, name: s.name, amount: s.amount, date: s.next_date, to: "/subscriptions" })),
  ].filter((x) => x.date && x.date <= until).sort((a, b) => (a.date < b.date ? -1 : 1)).slice(0, 6);
  if (!list.length) return null;
  return (
    <Section title={t("Coming up")}>
      <ul className="lines">{list.map((x) => <li key={x.id}><Link to={x.to} className="row" style={{ textDecoration: "none" }}><span className="what"><strong>{x.name}</strong><small className={x.date < day ? "bad" : ""}>{dueText(t, daysBetween(day, x.date))}</small></span><span className="amount num">{rupees(x.amount)}</span></Link></li>)}</ul>
    </Section>
  );
}

export default function Home() {
  const t = useT();
  const rows = useData((s) => s.rows);
  const budget = useData((s) => s.budget);
  const name = useData((s) => s.settings.display_name || s.user?.user_metadata?.display_name || "");
  const day = today();
  const month = monthOf(day);
  const hour = new Date().getHours();
  const hello = hour < 12 ? t("Good Morning") : hour < 17 ? t("Good Afternoon") : t("Good Evening");
  const sum = useMemo(() => totals(inMonth(rows.income, month), inMonth(rows.expenses, month)), [rows.income, rows.expenses, month]);
  const all = useMemo(() => totals(rows.income, rows.expenses), [rows.income, rows.expenses]);
  const recent = useMemo(() => [...rows.expenses.slice(0, 8).map((r) => ({ ...r, kind: "expenses" })), ...rows.income.slice(0, 8).map((r) => ({ ...r, kind: "income" }))]
    .sort((a, b) => (a.date === b.date ? (a.created_at < b.created_at ? 1 : -1) : a.date < b.date ? 1 : -1)).slice(0, 8), [rows.expenses, rows.income]);
  const categories = useMemo(() => byCategory(inMonth(rows.expenses, month)).slice(0, 6), [rows.expenses, month]);
  const advice = useMemo(() => tips({ rows, budget, today: day }).slice(0, 3), [rows, budget, day]);
  return (
    <Page back={false} title={name ? `${hello}${t.comma}${name.split(" ")[0]}` : hello}
      actions={<><span className="only-phone"><AlertsButton /></span><button type="button" className="button not-phone" onClick={() => openAdd("income")}><Icon name="plus" />{t("Income")}</button><button type="button" className="button main-action not-phone" onClick={() => openAdd("expenses")}><Icon name="plus" />{t("Expense")}</button></>}>
      <Today day={day} />
      <Section title={t("Tell Spendly")}><Talk /></Section>
      {rows.expenses.length > 0 && <Section title={t("Will my money last?")} side={<Link to="/advisor">{t("See the forecast")}</Link>}><Outlook /></Section>}
      <Section title={showMonth(month, t.locale)} side={<Link to="/reports">{t("See reports")}</Link>}>
        <Figures items={[[t("Money in"), rupees(sum.earned)], [t("Money out"), rupees(sum.spent)], [t("Left over"), rupees(sum.left), sum.left < 0 && "bad"], [t("Balance since you started"), rupees(all.left), all.left < 0 && "bad"]]} />
      </Section>
      <div className="split">
        <div>
          <Section title={t("Latest entries")} side={recent.length > 0 && <Link to="/expenses">{t("All expenses")}</Link>}>
            {recent.length ? <Ledger rows={recent} /> : <Empty title={t("Nothing recorded yet")} action={<button type="button" className="button" onClick={() => openAdd()}>{t("Add the first expense")}</button>}>{t("Add what you spend and earn, or bring in a bank statement.")} <Link to="/import">{t("Import a statement")}</Link></Empty>}
          </Section>
        </div>
        <div>
          <Upcoming day={day} />
          {categories.length > 0 && <Section title={t("Where it went this month")} side={<Link to="/budget">{t("Set limits")}</Link>}><Bars rows={categories} limits={budget.limits} /></Section>}
          {advice.length > 0 && <Section title={t("Worth a look")} side={<Link to="/advisor">{t("Ask the advisor")}</Link>}>
            <ul className="lines">{advice.map((a) => <li key={a.id}><Link to={a.to} className="row" style={{ textDecoration: "none" }}><span className="what">{t(a.text, { ...a.values, ...(a.values.category && { category: t(a.values.category) }) })}</span></Link></li>)}</ul>
          </Section>}
        </div>
      </div>
    </Page>
  );
}

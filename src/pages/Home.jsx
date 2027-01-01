import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useData } from "../data/index.js";
import { addDays, addMonths, daysBetween, daysInMonth, monthOf, showDay, showMonth, startOfWeek, today } from "../lib/dates.js";
import { add, percent, rupees, total } from "../lib/money.js";
import { byCategory, inMonth, safeToSpend, totals } from "../lib/summary.js";
import { overview, pictureOf } from "../lib/accounts.js";
import { isFree, tips } from "../lib/advice.js";
import { withHelpers } from "../lib/helpers.js";
import { m, useT } from "../i18n/index.js";
import { dueText, endText, tipText, trialText } from "../ui/Alerts.jsx";
import { Ring, RingNames } from "../ui/charts.jsx";
import { Emoji, Tile } from "../ui/emoji.jsx";
import { openAdd } from "../ui/EntryDialog.jsx";
import { Ledger } from "../ui/Ledger.jsx";
import { count, grow } from "../ui/motion.js";
import { Outlook } from "../ui/Forecast.jsx";
import { Talk } from "../ui/Talk.jsx";
import { Welcome } from "../ui/Welcome.jsx";
import { Caught } from "../ui/Caught.jsx";
import { LastWeek } from "../ui/LastWeek.jsx";
import { ChooseHome, Favourites, useHome } from "../ui/Mine.jsx";
import { QuietNow } from "../ui/Quiet.jsx";
import { LastMonth, ThisYear } from "../ui/Story.jsx";
import { FamilyNow } from "../ui/Family.jsx";
import { TripNow } from "../ui/Trip.jsx";
import { HelpersToday } from "../ui/Helpers.jsx";
import { justPaid } from "../lib/payday.js";
import { namesOf } from "../lib/shopping.js";
import { useRepeats } from "../ui/Repeats.jsx";
import { Empty, Meter, Page, Section } from "../ui/Page.jsx";

m("{amount} is safe to spend today. {days} days are left this month.");

function Amount({ value }) {
  const [shown, setShown] = useState(value);
  const last = useRef(value);
  useEffect(() => { const from = last.current; last.current = value; return count(from, value, setShown); }, [value]);
  return <><span className="big num" aria-hidden="true">{rupees(shown)}</span><span className="sr">{rupees(value)}</span></>;
}


function Balance({ all }) {
  const t = useT();
  return (
    <section className="today balance">
      <h2>{t("Total Balance")}</h2>
      <Amount value={all.left} />
      <div className="two"><div><span><Emoji>💰</Emoji> {t("Income")}</span><strong className="num">{rupees(all.earned)}</strong></div><div><span><Emoji>💸</Emoji> {t("Expenses")}</span><strong className="num">{rupees(all.spent)}</strong></div></div>
    </section>
  );
}

/** One tip at a time, from the person's own figures. The round arrow shows the next one. */
function Tip({ advice }) {
  const t = useT();
  const [at, setAt] = useState(0);
  const general = [{ id: "save", text: m("Try to save at least 20% of your income every month."), values: {}, to: "/goals" }, { id: "track", text: m("Write down what you spend each day. Patterns show after a few weeks."), values: {}, to: "/expenses" }];
  const list = advice.length > 1 ? advice : [...advice, ...general];
  const a = list[at % list.length];
  return (
    <section className="tip-card">
      <Emoji>🤖</Emoji>
      <div aria-live="polite"><h2><Emoji>✨</Emoji> {t("Tip of the day")}</h2><p><Link to={a.to}><Emoji>💡</Emoji> {tipText(t, a)}</Link></p></div>
      <button type="button" onClick={() => setAt(at + 1)} aria-label={t("Next tip")}><Emoji>🔄</Emoji></button>
    </section>
  );
}

/** What is in the bank, in cash and in wallets. Only for people who added an account. */
function Accounts({ day }) {
  const t = useT();
  const rows = useData((s) => s.rows);
  const { list, sum } = useMemo(() => overview(rows, day), [rows, day]);
  if (!list.length) return null;
  return (
    <Section icon="🏦" title={t("My accounts")} side={<strong className="num">{rupees(sum)}</strong>}>
      <ul className="lines">{list.slice(0, 4).map((a) => <li key={a.id}><Link to="/accounts" className="row" style={{ textDecoration: "none" }}><Tile>{pictureOf(a.kind)}</Tile><span className="what"><strong>{a.name}</strong><small>{t(a.kind)}</small></span><span className={`amount num ${a.now < 0 ? "out" : ""}`}>{rupees(a.now)}</span></Link></li>)}</ul>
    </Section>
  );
}

/** What is still to buy, so the list is one tap away in the shop. */
function ToBuy() {
  const t = useT();
  const list = useData((s) => s.rows.shopping).filter((x) => x.wanted);
  if (!list.length) return null;
  return <Section icon="🛒" title={t("Shopping list")} side={<Link to="/shopping">{t("Open the list")}</Link>}><p>{namesOf(list, 120)}</p></Section>;
}

/** On the first days after the salary: the way to the plan for it. */
function NewSalary({ day }) {
  const t = useT();
  const income = useData((s) => s.rows.income);
  if (!justPaid(income, day)) return null;
  return <Section icon="💼" title={t("Your salary is here")} side={<Link to="/payday">{t("Make a plan")}</Link>}><p>{t("See what is already promised until the next one, and what is left for each day.")}</p></Section>;
}

/** The month's budget, and what of it is safe to spend today. */
function MonthlyBudget({ day }) {
  const t = useT();
  const stored = useData((s) => s.rows);
  const rows = useMemo(() => withHelpers(stored, day), [stored, day]);
  const budget = useData((s) => s.budget.total);
  const spent = total(inMonth(rows.expenses, monthOf(day)));
  const safe = safeToSpend({ budget, expenses: rows.expenses, bills: rows.bills, subscriptions: rows.subscriptions, today: day });
  if (!safe) {
    return <Section title={t("Monthly budget")} side={<Link to="/budget">{t("Set a budget")}</Link>}><p className="soft">{t("Set a monthly budget to see how much is safe to spend each day.")}</p></Section>;
  }
  const used = percent(spent, budget);
  return (
    <Section title={t("Monthly budget")} side={<span className={`badge ${used > 80 ? "bad" : ""}`}>{t("{percent}% used", { percent: Math.round(used) })}</span>}>
      <Meter value={used} label={t("Monthly budget")} />
      <div className="ends-of"><span className="num">{t("{amount} spent", { amount: rupees(spent) })}</span><span className="num">{t("of {amount}", { amount: rupees(budget) })}</span></div>
      <div className="row" style={{ paddingBottom: 0 }}><Tile>{safe.today < 0 ? "⚠️" : "✅"}</Tile><div className="what"><strong>{safe.today < 0 ? t("Over today's share by") : t("Safe to spend today")}</strong>
        <small>{safe.over ? t("This month's budget is used up.") : t("{left} of {budget} is left for {days} days.", { left: rupees(safe.left), budget: rupees(safe.budget), days: safe.daysLeft })}{safe.due > 0 && ` ${t("{amount} is set aside for bills and subscriptions.", { amount: rupees(safe.due) })}`}</small></div>
        <span className={`amount num ${safe.today < 0 ? "out" : "in"}`}>{rupees(Math.abs(safe.today))}</span></div>
    </Section>
  );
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
  // Rent would flatten every other day, so a day far above the rest is cut off at the top.
  const most = Math.max(...spent);
  const usual = [...spent].filter(Boolean).sort((a, b) => a - b);
  const top = Math.max(Math.min(most, Math.max(perDay, usual[Math.floor(usual.length * 0.8)] || 0) * 2), 1);
  const now = +day.slice(8);
  useEffect(() => grow(node.current?.children, "scaleY"), []);
  return (
    <div role="img" aria-label={most > 0 ? t("Spending per day in {month}. The most in one day was {amount}.", { month: showMonth(month, t.locale), amount: rupees(most) }) : t("Nothing spent yet in {month}", { month: showMonth(month, t.locale) })}>
      <div className="ruler" ref={node} style={{ "--days": days }}>
        {spent.map((v, i) => <i key={i} title={`${showDay(`${month}-${String(i + 1).padStart(2, "0")}`, t.locale, { day: "numeric", month: "short" })}: ${rupees(v)}`} className={`${i + 1 === now ? "now" : ""} ${perDay > 0 && v > perDay ? "high" : v > 0 ? "some" : ""}`} style={{ "--h": `${Math.min(v / top, 1) * 100}%`, transformOrigin: "bottom" }} />)}
      </div>
      {perDay > 0 && <p className="sr">{t("Orange days are above an even share of the budget.")}</p>}
      <div className="ruler-ends"><span>{showDay(`${month}-01`, t.locale, { day: "numeric", month: "short" })}</span><span>{showDay(`${month}-${days}`, t.locale, { day: "numeric", month: "short" })}</span></div>
    </div>
  );
}

function Upcoming({ day }) {
  const t = useT();
  const stored = useData((s) => s.rows);
  const rows = useMemo(() => withHelpers(stored, day), [stored, day]);
  const until = addDays(day, 14);
  const list = [
    ...rows.bills.filter((b) => !b.is_paid).map((b) => ({ id: b.id, name: b.name, amount: b.amount, date: b.due_date, to: b.to || "/bills" })),
    ...rows.creditcards.filter((c) => c.due_amount > 0).map((c) => ({ id: c.id, name: c.card_name, amount: c.due_amount, date: c.due_date, to: "/creditcard" })),
    ...rows.subscriptions.map((s) => ({ id: s.id, name: s.name, amount: s.amount, date: s.next_date, to: "/subscriptions", trial: isFree(s, day) })),
    ...rows.renewals.filter((r) => r.end_date >= day).map((r) => ({ id: r.id, name: r.name, date: r.end_date, to: "/renewals", ends: true })),
  ].filter((x) => x.date && x.date <= until).sort((a, b) => (a.date < b.date ? -1 : 1)).slice(0, 6);
  if (!list.length) return null;
  return (
    <Section icon="📅" title={t("Coming up")} side={<Link to="/calendar">{t("Money calendar")}</Link>}>
      <ul className="lines">{list.map((x) => <li key={x.id}><Link to={x.to} className="row" style={{ textDecoration: "none" }}><Tile>{x.to === "/creditcard" ? "💳" : { "/bills": "🧾", "/helpers": "🥛", "/renewals": "🛡️" }[x.to] || "🔁"}</Tile><span className="what"><strong>{x.name}</strong><small className={x.date < day ? "bad" : ""}>{(x.ends ? endText : x.trial ? trialText : dueText)(t, daysBetween(day, x.date))}</small></span>{!x.ends && <span className="amount num">{rupees(x.amount)}</span>}</Link></li>)}</ul>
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
  const all = useMemo(() => totals(rows.income, rows.expenses), [rows.income, rows.expenses]);
  const recent = useMemo(() => [...rows.expenses.slice(0, 5).map((r) => ({ ...r, kind: "expenses" })), ...rows.income.slice(0, 5).map((r) => ({ ...r, kind: "income" }))]
    .sort((a, b) => (a.date === b.date ? (a.created_at < b.created_at ? 1 : -1) : a.date < b.date ? 1 : -1)).slice(0, 5), [rows.expenses, rows.income]);
  const categories = useMemo(() => {
    const list = byCategory(inMonth(rows.expenses, month));
    // Eight colours: the rest shares the last one.
    return list.length > 8 ? [...list.slice(0, 7), { name: m("All others"), amount: total(list.slice(7)) }] : list;
  }, [rows.expenses, month]);
  const [choosing, setChoosing] = useState(false);
  const { on, hidden, setHidden } = useHome();
  const { list: [found] } = useRepeats();
  const advice = useMemo(() => {
    const list = tips({ rows, budget, today: day });
    if (!found) return list;
    const tip = { id: "found", text: m("{name} seems to come back every month. Add it to your subscriptions?"), values: { name: found.name }, to: "/subscriptions" };
    const urgent = list.filter((a) => ["over", "more", "ahead"].includes(a.id));
    return [...urgent, tip, ...list.filter((a) => !urgent.includes(a))];
  }, [rows, budget, day, found]);
  return (
    <Page name="">
      <div className="greeting"><p>{hello} <Emoji>👋</Emoji></p><h1 tabIndex={-1}>{name || "Spendly"}</h1></div>
      <Balance all={all} />
      {on("tip") && <Tip advice={advice} />}
      <div className="actions"><button type="button" className="button mint" onClick={() => openAdd("expenses")}><Emoji>🛍️</Emoji>{t("Add Transaction")}</button><Link to="/budget" className="button lilac"><Emoji>🏦</Emoji>{t("Set Budget")}</Link></div>
      <Caught />
      <Favourites />
      {on("talk") && <Section icon="🎤" title={t("Tell Spendly")} side={<button type="button" className="button small" onClick={() => openAdd("expenses")}><Emoji>📷</Emoji> {t("Scan a bill")}</button>}><Talk /></Section>}
      <NewSalary day={day} />
      {on("trip") && <TripNow day={day} />}
      {on("family") && <FamilyNow day={day} />}
      {on("helpers") && <HelpersToday day={day} />}
      {on("shopping") && <ToBuy />}
      {on("story") && +day.slice(8) <= 7 && <LastMonth month={addMonths(month, -1)} day={day} />}
      {on("story") && <ThisYear day={day} />}
      {on("accounts") && <Accounts day={day} />}
      {on("week") && daysBetween(startOfWeek(day), day) < 3 && <LastWeek />}
      {on("budget") && <MonthlyBudget day={day} />}
      <QuietNow day={day} />
      {on("categories") && categories.length > 0 && <Section title={t("Spending by Category")} side={<span className="soft small">{showMonth(month, t.locale)}</span>}><Ring rows={categories} /><RingNames rows={categories} limits={budget.limits} /></Section>}
      {on("recent") && <Section title={t("Recent Transactions")} side={recent.length > 0 && <Link to="/expenses">{t("All expenses")}</Link>}>
        {recent.length ? <Ledger rows={recent} tools={false} /> : <Empty icon="😊" title={t("Nothing recorded yet")} action={<button type="button" className="button main-action" onClick={() => openAdd()}>{t("Add the first expense")}</button>}>{t("Add what you spend and earn, or bring in a bank statement.")} <Link to="/import">{t("Import a statement")}</Link></Empty>}
      </Section>}
      {on("upcoming") && <Upcoming day={day} />}
      {rows.expenses.length > 0 && <>
        {on("forecast") && <Section icon="🔮" title={t("Will my money last?")} side={<Link to="/advisor">{t("See the forecast")}</Link>}><Outlook /></Section>}
        {on("month") && <Section title={t("Spent this month")} side={<strong className="num">{rupees(total(inMonth(rows.expenses, month)))}</strong>}><Ruler expenses={rows.expenses} day={day} perDay={budget.total > 0 ? budget.total / daysInMonth(month) : 0} /></Section>}
      </>}
      <p className="choose"><button type="button" className="button" onClick={() => setChoosing(true)}>{t("Choose what Home shows")}</button></p>
      <Welcome />
      {choosing && <ChooseHome hidden={hidden} setHidden={setHidden} onClose={() => setChoosing(false)} />}
    </Page>
  );
}

import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useData } from "../data/index.js";
import { calendar } from "../lib/calendar.js";
import { addMonths, monthOf, showDay, showMonth, today } from "../lib/dates.js";
import { median } from "../lib/forecast.js";
import { rupees, shortRupees, total } from "../lib/money.js";
import { useT } from "../i18n/index.js";
import { Emoji, Tile } from "../ui/emoji.jsx";
import { openAdd } from "../ui/EntryDialog.jsx";
import { Ledger } from "../ui/Ledger.jsx";
import { MonthGrid, Step } from "../ui/Month.jsx";
import { Figures, Page, Section } from "../ui/Page.jsx";
import { QuietGoal } from "../ui/Quiet.jsx";

const PICTURE = { "/bills": "🧾", "/creditcard": "💳", "/subscriptions": "🔁", "/helpers": "🥛", "/renewals": "🛡️" };

export default function Calendar() {
  const t = useT();
  const rows = useData((s) => s.rows);
  const day = today();
  const [month, setMonth] = useState(monthOf(day));
  const [picked, setPicked] = useState(day);
  const days = useMemo(() => calendar(rows, month, day), [rows, month, day]);
  const usual = useMemo(() => { const list = days.map((d) => d.spent).filter(Boolean); return list.length ? median(list) : 0; }, [days]);
  const go = (n) => { const next = addMonths(month, n); setMonth(next); setPicked(next === monthOf(day) ? day : `${next}-01`); };
  const at = days[+picked.slice(8) - 1];
  const entries = useMemo(() => [...rows.expenses.filter((r) => r.date === picked).map((r) => ({ ...r, kind: "expenses" })), ...rows.income.filter((r) => r.date === picked).map((r) => ({ ...r, kind: "income" }))], [rows.expenses, rows.income, picked]);
  const due = days.flatMap((d) => d.due);
  const cell = (date) => {
    const d = days[+date.slice(8) - 1];
    // Compared with a usual day of this month, so rent does not make every other day look empty.
    return { text: d.spent ? shortRupees(Math.max(Math.round(d.spent), 1)) : "", dot: d.due.length > 0, tone: !d.spent ? "" : d.spent > usual * 2 ? "high" : "some", says: [d.spent > 0 && t("{amount} spent", { amount: rupees(d.spent) }), d.earned > 0 && t("{amount} received", { amount: rupees(d.earned) }), d.due.length > 0 && t("To pay or renew: {count}", { count: d.due.length })].filter(Boolean).join(t.comma) };
  };
  return (
    <Page title={t("Money calendar")}>
      <section className="section">
        <Step title={showMonth(month, t.locale)} back={() => go(-1)} next={() => go(1)} />
        <MonthGrid month={month} today={day} picked={picked} onPick={setPicked} cell={cell} />
        <p className="soft small month-key"><i /> {t("Something to pay or renew")}</p>
      </section>
      <Figures items={[[t("Spent"), rupees(total(days, "spent")), "red"], [t("Received"), rupees(total(days, "earned")), "green"], [t("To pay"), rupees(total(due)), "amber"]]} />
      <Section title={showDay(picked, t.locale, { weekday: "long", day: "numeric", month: "long" })} side={at.spent > 0 && <strong className="num">{rupees(at.spent)}</strong>}>
        {at.due.length > 0 && <ul className="lines">{at.due.map((x) => <li key={x.id}><Link to={x.to} className="row" style={{ textDecoration: "none" }}><Tile>{PICTURE[x.to]}</Tile><span className="what"><strong>{x.name}</strong><small>{x.ends ? t("Last day") : t("To pay")}</small></span>{!x.ends && <span className="amount num">{rupees(x.amount)}</span>}</Link></li>)}</ul>}
        {entries.length > 0 && <Ledger rows={entries} tools={false} />}
        {!entries.length && !at.due.length && <p className="soft">{t("Nothing on this day.")}</p>}
        {picked <= day && <div className="row-actions"><button type="button" className="button" onClick={() => openAdd("expenses", "", picked)}><Emoji>➕</Emoji> {t("Add for this day")}</button></div>}
      </Section>
      <QuietGoal day={day} />
    </Page>
  );
}

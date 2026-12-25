import { useMemo, useState } from "react";
import { useData } from "../data/index.js";
import { addDays, addMonths, monthOf, showDay, showMonth, startOfWeek, today } from "../lib/dates.js";
import { rupees } from "../lib/money.js";
import { balanceOverTime, byCategory, health, inMonth, inRange, monthly, runway, totals, weekly } from "../lib/summary.js";
import { toCsv } from "../lib/statement.js";
import { saveFile } from "../lib/files.js";
import { m, useT } from "../i18n/index.js";
import { Bars, Columns, Line } from "../ui/charts.jsx";
import { Icon } from "../ui/icons.jsx";
import { Ledger } from "../ui/Ledger.jsx";
import { Empty, Figures, Meter, Page, Section, Segment } from "../ui/Page.jsx";
import { say } from "../ui/say.js";
import { toast } from "../ui/toast.jsx";

const PARTS = { savings: m("Income you keep"), budget: m("Budget used"), emergency: m("Emergency fund"), cards: m("Card limit used") };
const GOAL = { savings: m("Aim for 20% or more."), budget: m("Aim to stay under 100%."), emergency: m("Aim for six months of expenses."), cards: m("Aim for less than 30%.") };

function Two({ sum }) {
  const t = useT();
  return <Figures items={[[t("Money in"), rupees(sum.earned)], [t("Money out"), rupees(sum.spent)], [t("Left over"), rupees(sum.left), sum.left < 0 && "bad"], sum.savingsRate !== null && [t("Kept"), `${Math.round(sum.savingsRate)}%`]]} />;
}
const Categories = ({ rows }) => { const t = useT(); const list = byCategory(rows); return list.length ? <Section title={t("By category")}><Bars rows={list} /></Section> : null; };
function useSeries() { const t = useT(); return [{ key: "earned", name: t("Money in"), color: "var(--in)" }, { key: "spent", name: t("Money out"), color: "var(--out)" }]; }

function Week({ rows, day }) {
  const t = useT();
  const series = useSeries();
  const [start, setStart] = useState(startOfWeek(day));
  const days = weekly(rows.income, rows.expenses, start);
  const mine = inRange(rows.expenses, start, addDays(start, 6));
  const title = `${showDay(start, t.locale, { day: "numeric", month: "short" })} – ${showDay(addDays(start, 6), t.locale)}`;
  return (
    <>
      <Step title={title} back={() => setStart(addDays(start, -7))} next={start < startOfWeek(day) && (() => setStart(addDays(start, 7)))} />
      <Two sum={totals(inRange(rows.income, start, addDays(start, 6)), mine)} />
      <Section title={t("Day by day")}><Columns head={t("Day")} label={t("Money in and out on each day of the week")} series={series} rows={days.map((d) => ({ ...d, label: showDay(d.date, t.locale, { weekday: "short" }), long: showDay(d.date, t.locale) }))} /></Section>
      <Categories rows={mine} />
    </>
  );
}
function Step({ title, back, next }) {
  const t = useT();
  return <div className="step"><button type="button" className="icon-button" onClick={back} aria-label={t("Earlier")}><Icon name="back" /></button><h2 aria-live="polite">{title}</h2><button type="button" className="icon-button flip" onClick={next || undefined} disabled={!next} aria-label={t("Later")}><Icon name="back" /></button></div>;
}
function Month({ rows, day }) {
  const t = useT();
  const [month, setMonth] = useState(monthOf(day));
  const [now, before] = [month, addMonths(month, -1)].map((x) => totals(inMonth(rows.income, x), inMonth(rows.expenses, x)));
  const change = now.spent - before.spent;
  return (
    <>
      <Step title={showMonth(month, t.locale)} back={() => setMonth(addMonths(month, -1))} next={month < monthOf(day) && (() => setMonth(addMonths(month, 1)))} />
      <Two sum={now} />
      {before.spent > 0 && <p className="soft" style={{ marginTop: "0.875rem" }}>{change === 0 ? t("The same as the month before.") : change > 0 ? t("{amount} more spent than the month before.", { amount: rupees(change) }) : t("{amount} less spent than the month before.", { amount: rupees(-change) })}</p>}
      <Categories rows={inMonth(rows.expenses, month)} />
    </>
  );
}
function Year({ rows, day }) {
  const t = useT();
  const series = useSeries();
  const [year, setYear] = useState(+day.slice(0, 4));
  const range = (y) => [`${y}-01-01`, `${y}-12-31`];
  const mine = inRange(rows.expenses, ...range(year));
  const [now, before] = [year, year - 1].map((y) => totals(inRange(rows.income, ...range(y)), inRange(rows.expenses, ...range(y))));
  const months = monthly(rows.income, rows.expenses, `${year}-12`);
  return (
    <>
      <Step title={String(year)} back={() => setYear(year - 1)} next={year < +day.slice(0, 4) && (() => setYear(year + 1))} />
      <Two sum={now} />
      <Section title={t("Month by month")}><Columns key={year} head={t("Month")} label={t("Money in and out in each month")} series={series} rows={months.map((x) => ({ ...x, label: showMonth(x.month, t.locale, { month: "short" }), long: showMonth(x.month, t.locale) }))} /></Section>
      <Section title={t("Next to the year before")}><div className="table-wrap"><table><thead><tr><th><span className="sr">{t("Figure")}</span></th><th className="num">{year - 1}</th><th className="num">{year}</th></tr></thead><tbody>
        {[["earned", t("Money in")], ["spent", t("Money out")], ["left", t("Left over")]].map(([key, name]) => <tr key={key}><td>{name}</td><td className="num">{rupees(before[key])}</td><td className="num">{rupees(now[key])}</td></tr>)}</tbody></table></div></Section>
      <Categories rows={mine} />
    </>
  );
}
function Balance({ rows, day }) {
  const t = useT();
  const points = useMemo(() => {
    const all = balanceOverTime(rows.income, rows.expenses);
    if (all.length <= 60) return all;
    const last = new Map(all.map((p) => [monthOf(p.date), p])); // long histories show the last balance of each month
    return [...last.values()].slice(-60);
  }, [rows]);
  const ahead = runway(rows.income, rows.expenses, day);
  return (
    <>
      <p className="soft">{t("All money in minus all money out, as recorded here. It is not your bank balance unless you started from zero.")}</p>
      {points.length > 1 && <Section title={t("Balance over time")}><Line head={t("Day")} label={t("Balance after each day with an entry")} series={[{ key: "balance", name: t("Balance"), color: "var(--in)" }]} rows={points.map((p) => ({ ...p, label: showDay(p.date, t.locale, { day: "numeric", month: "short" }), long: showDay(p.date, t.locale) }))} /></Section>}
      <Section title={t("How long it lasts")}>
        {ahead ? <><Figures items={[[t("Days at this pace"), ahead.daysLeft > 3650 ? t("more than 10 years") : String(ahead.daysLeft)], [t("Spent a day, last 30 days"), rupees(ahead.perDay)], ahead.daysLeft <= 3650 && [t("Used up around"), showDay(ahead.until, t.locale)]]} /><p className="soft small" style={{ marginTop: "0.75rem" }}>{t("If no more money comes in and you keep spending as in the last 30 days.")}</p></>
          : <p className="soft">{t("This needs a balance above zero and at least a week of expenses in the last 30 days.")}</p>}
      </Section>
    </>
  );
}
function Health({ rows, day }) {
  const t = useT();
  const budget = useData((s) => s.budget.total);
  const result = health({ income: rows.income, expenses: rows.expenses, budget, emergency: rows.emergency[0], cards: rows.creditcards, today: day });
  if (!result) return <Empty title={t("Not enough to go on yet")}>{t("Record income and expenses from the last three months to see a score.")}</Empty>;
  const value = (p) => (p.id === "emergency" ? t("{months} months", { months: p.value.toFixed(1) }) : `${Math.round(p.value)}%`);
  return (
    <>
      <div className="today"><h2>{t("Score out of 100")}</h2><span className="big num">{result.score}</span><p className="soft">{t("From the last three months, counting only what can be measured. It is a guide, not a credit score.")}</p></div>
      <Section title={t("What it is made of")}><ul className="lines">{result.parts.map((p) => <li key={p.id} style={{ padding: "0.75rem 0" }}><div className="row" style={{ minHeight: 0 }}><div className="what"><strong>{t(PARTS[p.id])}</strong><small>{t(GOAL[p.id])}</small></div><span className="amount num">{value(p)}</span></div><Meter plain value={p.score} label={t(PARTS[p.id])} /></li>)}</ul></Section>
    </>
  );
}
function Dates({ rows, range, setRange }) {
  const t = useT();
  const { mine, sum, both } = useMemo(() => {
    const [out, inn] = [inRange(rows.expenses, range.from, range.to), inRange(rows.income, range.from, range.to)];
    return { mine: out, sum: totals(inn, out), both: [...out.map((r) => ({ ...r, kind: "expenses" })), ...inn.map((r) => ({ ...r, kind: "income" }))].sort((a, b) => ((a.date || "") < (b.date || "") ? 1 : -1)) };
  }, [rows, range]);
  return (
    <>
      <div className="pair" style={{ maxWidth: "26rem", marginBottom: "1.5rem" }}>{[["from", t("From")], ["to", t("To")]].map(([key, name]) => <label key={key} className="field">{name}<input type="date" className="input" value={range[key]} onChange={(e) => setRange({ ...range, [key]: e.target.value })} /></label>)}</div>
      {range.from && range.to && range.from > range.to ? <p className="form-error">{t("The first date is after the last one.")}</p> : <><Two sum={sum} /><Categories rows={mine} />{both.length > 0 && <Section title={t("Entries")}><Ledger rows={both} /></Section>}</>}
    </>
  );
}

export default function Reports() {
  const t = useT();
  const rows = useData((s) => s.rows);
  const day = today();
  const [view, setView] = useState("month");
  const [range, setRange] = useState({ from: `${monthOf(day)}-01`, to: day });
  const [busy, setBusy] = useState(false);
  const limited = view === "dates";
  const [out, inn] = limited ? [inRange(rows.expenses, range.from, range.to), inRange(rows.income, range.from, range.to)] : [rows.expenses, rows.income];
  const lines = () => [...inn.map((r) => [r.date, t("Income"), t(r.type || "Other"), r.description || "", r.amount]), ...out.map((r) => [r.date, t("Expense"), t(r.category || "Other"), r.description || "", r.amount])].sort((a, b) => ((a[0] || "") < (b[0] || "") ? 1 : -1));
  const head = [t("Date"), t("Kind"), t("Category"), t("Note"), t("Amount")];

  const save = async (kind) => {
    setBusy(true);
    try {
      const name = `spendly-${limited ? `${range.from || "start"}-${range.to || day}` : day}`;
      if (kind === "csv") await saveFile(`${name}.csv`, new Blob([toCsv([head, ...lines()])], { type: "text/csv;charset=utf-8" }));
      else await saveFile(`${name}.xlsx`, await (await import("../lib/excel.js")).workbook({ head, lines: lines(), sum: totals(inn, out), categories: byCategory(out), t }));
    } catch (error) { toast(say(error)); }
    setBusy(false);
  };
  const empty = !rows.expenses.length && !rows.income.length;
  return (
    <Page back={false} title={t("Reports")} actions={!empty && <>
      <button type="button" className="button" disabled={busy} onClick={() => save("xlsx")}><Icon name="sheet" />Excel</button><button type="button" className="button" disabled={busy} onClick={() => save("csv")}>CSV</button><button type="button" className="button wide-only" onClick={() => window.print()}><Icon name="print" />{t("Print or PDF")}</button></>}>
      {empty ? <Empty title={t("Nothing to report yet")}>{t("Reports appear after the first expense or income.")}</Empty> : <>
        <Segment label={t("Report")} value={view} onChange={setView} options={[["week", t("Week")], ["month", t("Month")], ["year", t("Year")], ["dates", t("Dates")], ["balance", t("Balance")], ["health", t("Health")]]} />
        {view === "week" ? <Week rows={rows} day={day} /> : view === "month" ? <Month rows={rows} day={day} /> : view === "year" ? <Year rows={rows} day={day} /> : view === "balance" ? <Balance rows={rows} day={day} /> : view === "health" ? <Health rows={rows} day={day} /> : <Dates rows={rows} range={range} setRange={setRange} />}
      </>}
    </Page>
  );
}

// "Will my money last?" and "Can I afford it?", worked out on the device from the person's own entries.
import { useMemo } from "react";
import { Link } from "react-router-dom";
import { useData } from "../data/index.js";
import { showDay, showMonth, today } from "../lib/dates.js";
import { afford, forecast } from "../lib/forecast.js";
import { withHelpers } from "../lib/helpers.js";
import { rupees } from "../lib/money.js";
import { useT } from "../i18n/index.js";
import { NumberField, useInputs } from "./Calculator.jsx";
import { Ahead } from "./charts.jsx";

/** An estimate is shown as one: ₹13,137 becomes ₹13,150. */
const about = (value) => { const step = Math.abs(value) >= 10000 ? 100 : Math.abs(value) >= 1000 ? 50 : 10; return rupees(Math.round(value / step) * step); };
const short = { day: "numeric", month: "short" };

function useForecast() {
  const stored = useData((s) => s.rows);
  const budget = useData((s) => s.budget.total);
  const day = today();
  return useMemo(() => forecast({ rows: withHelpers(stored, day), budget, today: day }), [stored, budget, day]);
}
function sentence(t, f) {
  const end = showDay(f.end, t.locale, short);
  const budget = f.limit?.kind === "budget";
  if (!f.limit) return ["", t("At this pace about {amount} goes out by {day}.", { amount: about(f.expected), day: end })];
  if (f.verdict === "lasts") return ["good", t("Yes."), budget ? t("Your budget lasts until {day}, with about {amount} to spare.", { amount: about(f.left), day: end }) : t("This month's income lasts until {day}, with about {amount} to spare.", { amount: about(f.left), day: end })];
  if (f.verdict === "close") return ["warn", t("Probably, but it's close."), t("About {amount} is left on {day} if nothing unexpected comes.", { amount: about(f.left), day: end })];
  if (f.verdict === "over") return ["bad", budget ? t("The budget is used up.") : t("More has gone out than came in."), f.daysLeft > 0 && t("About {amount} more will probably go out by {day}.", { amount: about(f.expected - f.spent), day: end })];
  return ["bad", t("Not at this pace."), `${budget ? t("The budget runs out around {day}.", { day: showDay(f.runsOut, t.locale, short) }) : t("This month's income runs out around {day}.", { day: showDay(f.runsOut, t.locale, short) })}${f.lessPerDay ? ` ${t("Spending {amount} less a day would keep it.", { amount: rupees(f.lessPerDay) })}` : ""}`];
}
const Verdict = ({ tone, head, children }) => <p className="verdict"><strong className={tone}>{head}</strong> {children}</p>;

export function Outlook({ full }) {
  const t = useT();
  const f = useForecast();
  if (!f) return <p className="soft">{t("Spendly can look ahead after two weeks of entries.")}</p>;
  const [tone, head, text] = sentence(t, f);
  return (
    <>
      <Verdict tone={tone} head={head}>{text}</Verdict>
      {full && <>
        {f.high > f.low && <p className="soft">{t("Probably between {low} and {high} by the end of the month. {spent} has gone out so far.", { low: about(f.low), high: about(f.high), spent: rupees(f.spent) })}</p>}
        <div style={{ marginTop: "1.25rem" }}><Ahead path={f.path} left={f.daysLeft} limit={f.limit} /></div>
        {f.coming.length > 0 && <><h3 className="small-head">{t("Still expected this month")}</h3>
          <ul className="lines">{f.coming.map((x, i) => <li key={i} className="row"><span className="what"><strong>{x.kind === x.name ? t(x.name) : x.name}</strong><small>{showDay(x.date, t.locale, short)}</small></span><span className="amount num">{rupees(x.amount)}</span></li>)}</ul></>}
        <p className="soft small" style={{ marginTop: "0.75rem" }}>{t("An estimate from your last twelve weeks, and payments that come back each month.")}{!f.limit && <> <Link to="/budget">{t("Set a budget")}</Link></>}</p>
      </>}
    </>
  );
}

/** The verdict on a price: its colour, a short answer and why. */
export function verdictText(t, a) {
  const free = a.usual && rupees(Math.round(a.usual.free));
  return {
    now: () => ["good", t("Yes, now."), t("About {amount} would still be left this month, even if it turns out expensive.", { amount: about(a.safe - a.price) })],
    tight: () => ["warn", t("Yes, but it's tight."), t("It fits if nothing unexpected comes this month.")],
    savings: () => ["good", t("Yes, from your savings."), t("This month has no room for it, but {amount} of what you have recorded would stay, enough for {months} months.", { amount: about(a.balance - a.price), months: Math.floor(a.cover) })],
    later: () => ["warn", t("Better to wait until {month}.", { month: showMonth(a.month, t.locale) }), t("Put aside about {each} a month. Usually {free} is left over.", { each: rupees(a.each), free })],
    far: () => ["bad", t("Not soon."), t("Usually {free} is left over each month, so it would take more than three years.", { free })],
    no: () => ["bad", t("Not at the moment."), t("Usually as much goes out as comes in, so nothing is left to pay for it.")],
    over: () => ["bad", t("Not this month."), t("This month has no room left. Add your income to see when it fits.")],
    unknown: () => ["", t("Not known yet."), t("Add a month of income and spending first.")],
  }[a.verdict]();
}
export function Afford() {
  const t = useT();
  const rows = useData((s) => s.rows);
  const budget = useData((s) => s.budget.total);
  const inputs = useInputs({ price: "", months: "6", rate: "15" });
  const day = today();
  const [price, rate, months] = [inputs.number("price"), inputs.number("rate", { zero: true, max: 100 }), Number(inputs.values.months)];
  const a = useMemo(() => afford({ price, rows: withHelpers(rows, day), budget, today: day, months, rate: rate ?? 0 }), [price, rows, budget, day, months, rate]);
  const [tone, head, text] = a ? verdictText(t, a) : [];
  return (
    <div className="form">
      <NumberField inputs={inputs} name="price" label={t("Price")} unit="₹" bad={inputs.values.price.trim() !== "" && price === null} />
      <div aria-live="polite">{a && <Verdict tone={tone} head={head}>{text}</Verdict>}</div>
      {a?.emi && <>
        <div className="pair">
          <div className="field"><label htmlFor="afford-months">{t("In instalments")}</label><select id="afford-months" className="input" value={inputs.values.months} onChange={(e) => inputs.set("months", e.target.value)}>{[3, 6, 9, 12, 18, 24, 36].map((n) => <option key={n} value={n}>{t("{count} months", { count: n })}</option>)}</select></div>
          <NumberField inputs={inputs} name="rate" label={t("Interest a year")} unit="%" bad={rate === null && t("Enter a rate from 0 to 100")} />
        </div>
        {rate !== null && <div aria-live="polite">
          <Verdict tone={{ yes: "good", tight: "warn", no: "bad" }[a.emi.fits]} head={t("{amount} a month.", { amount: rupees(Math.round(a.emi.emi)) })}>
            {a.emi.fits === "no" ? t("That is more than you usually have left over.") : t("That takes {percent}% of what you usually have left over.", { percent: Math.max(1, Math.round(a.emi.part)) })}
            {a.emi.interest >= 1 && ` ${t("It costs {amount} more than paying at once.", { amount: rupees(Math.round(a.emi.interest)) })}`}
          </Verdict></div>}
      </>}
      {a && <p className="soft small">{t("Only from your entries here. Check the seller's fees, and loans you have not recorded.")}</p>}
    </div>
  );
}

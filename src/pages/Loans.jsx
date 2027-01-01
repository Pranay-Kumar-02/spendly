import { loan, payMore } from "../lib/calculators.js";
import { rupees } from "../lib/money.js";
import { useT } from "../i18n/index.js";
import { NumberField, useInputs } from "../ui/Calculator.jsx";
import { Columns } from "../ui/charts.jsx";
import { Figures, Hero, Page, Section } from "../ui/Page.jsx";

export default function Loans() {
  const t = useT();
  const inputs = useInputs({ amount: "1000000", rate: "8.5", years: "20", extra: "0" });
  const [amount, rate, years] = [inputs.number("amount"), inputs.number("rate", { zero: true, max: 100 }), inputs.number("years", { max: 50 })];
  const result = amount !== null && rate !== null && years !== null ? loan(amount, rate, years) : null;
  const extra = inputs.number("extra", { zero: true });
  const more = result && extra !== null ? payMore(amount, rate, years, extra) : null;
  return (
    <Page title={t("Loan and EMI")} note={t("What a loan costs each month, and how much of it is interest.")}>
      <div className="split">
        <div className="form">
          <NumberField inputs={inputs} name="amount" label={t("Loan amount")} unit="₹" bad={amount === null} range={[50000, 10000000, 50000]} />
          <NumberField inputs={inputs} name="rate" label={t("Interest a year")} unit="%" bad={rate === null && t("Enter a rate from 0 to 100")} range={[0, 24, 0.1]} />
          <NumberField inputs={inputs} name="years" label={t("Years")} bad={years === null && t("Enter from 1 month (0.09) to 50 years")} range={[1, 30, 1]} />
        </div>
        <div aria-live="polite">{result ? <><Hero label={t("Each month")} value={rupees(result.emi)}></Hero><Figures items={[[t("Total interest"), rupees(Math.round(result.interest))], [t("Total to pay"), rupees(Math.round(result.total))]]} /></> : <p className="soft">{t("Correct the marked value to see the result.")}</p>}</div>
      </div>
      {result && <Section icon="⏩" title={t("Pay a little more each month")}>
        <NumberField inputs={inputs} name="extra" label={t("Extra each month")} unit="₹" bad={extra === null} range={[0, Math.max(5000, Math.ceil(result.emi / 5000) * 5000), 500]} />
        <div aria-live="polite" style={{ marginTop: 16 }}>{more ? <Figures items={[[t("Interest saved"), rupees(Math.round(more.saved)), "green"], [t("Months earlier"), String(more.sooner), "purple"]]} /> : <p className="soft small">{t("See how much interest you save and how much sooner the loan ends. Ask your bank first whether paying early costs a fee.")}</p>}</div>
      </Section>}
      {result && <Section title={t("Year by year")}><Columns key={result.schedule.length} head={t("Year")} label={t("Loan and interest paid in each year")} series={[{ key: "principal", name: t("Loan paid back"), color: "var(--in)" }, { key: "interest", name: t("Interest"), color: "var(--out)" }]} rows={result.schedule.map((y) => ({ ...y, label: String(y.year), long: t("Year {year}", { year: y.year }) }))} /></Section>}
    </Page>
  );
}

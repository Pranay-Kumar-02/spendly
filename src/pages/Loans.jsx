import { loan } from "../lib/calculators.js";
import { rupees } from "../lib/money.js";
import { useT } from "../i18n/index.js";
import { NumberField, useInputs } from "../ui/Calculator.jsx";
import { Columns } from "../ui/charts.jsx";
import { Figures, Page, Section } from "../ui/Page.jsx";

export default function Loans() {
  const t = useT();
  const inputs = useInputs({ amount: "1000000", rate: "8.5", years: "20" });
  const [amount, rate, years] = [inputs.number("amount"), inputs.number("rate", { zero: true, max: 100 }), inputs.number("years", { max: 50 })];
  const result = amount !== null && rate !== null && years !== null ? loan(amount, rate, years) : null;
  return (
    <Page title={t("Loan and EMI")} note={t("What a loan costs each month, and how much of it is interest.")}>
      <div className="split">
        <div className="form">
          <NumberField inputs={inputs} name="amount" label={t("Loan amount")} unit="₹" bad={amount === null} range={[50000, 10000000, 50000]} />
          <NumberField inputs={inputs} name="rate" label={t("Interest a year")} unit="%" bad={rate === null && t("Enter a rate from 0 to 100")} range={[0, 24, 0.1]} />
          <NumberField inputs={inputs} name="years" label={t("Years")} bad={years === null && t("Enter from 1 month (0.09) to 50 years")} range={[1, 30, 1]} />
        </div>
        <div aria-live="polite">{result ? <><div className="today"><h2>{t("Each month")}</h2><span className="big num">{rupees(result.emi)}</span></div><div style={{ marginTop: "1.25rem" }}><Figures items={[[t("Total interest"), rupees(Math.round(result.interest))], [t("Total to pay"), rupees(Math.round(result.total))]]} /></div></> : <p className="soft">{t("Correct the marked value to see the result.")}</p>}</div>
      </div>
      {result && <Section title={t("Year by year")}><Columns key={result.schedule.length} head={t("Year")} label={t("Loan and interest paid in each year")} series={[{ key: "principal", name: t("Loan paid back"), color: "var(--in)" }, { key: "interest", name: t("Interest"), color: "var(--out)" }]} rows={result.schedule.map((y) => ({ ...y, label: String(y.year), long: t("Year {year}", { year: y.year }) }))} /></Section>}
    </Page>
  );
}

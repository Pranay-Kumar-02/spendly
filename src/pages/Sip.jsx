import { sip } from "../lib/calculators.js";
import { rupees } from "../lib/money.js";
import { useT } from "../i18n/index.js";
import { NumberField, useInputs } from "../ui/Calculator.jsx";
import { Line } from "../ui/charts.jsx";
import { Figures, Page, Section } from "../ui/Page.jsx";

export default function Sip() {
  const t = useT();
  const inputs = useInputs({ amount: "5000", rate: "12", years: "10" });
  const [amount, rate, years] = [inputs.number("amount"), inputs.number("rate", { zero: true, max: 50 }), inputs.number("years", { max: 50 })];
  const result = amount !== null && rate !== null && years !== null ? sip(amount, rate, years) : null;
  return (
    <Page title={t("SIP")} note={t("What a fixed monthly investment could become. Real returns go up and down, and can be negative.")}>
      <div className="split">
        <div className="form">
          <NumberField inputs={inputs} name="amount" label={t("Each month")} unit="₹" bad={amount === null} range={[500, 100000, 500]} />
          <NumberField inputs={inputs} name="rate" label={t("Return a year you assume")} unit="%" bad={rate === null && t("Enter a rate from 0 to 50")} range={[0, 30, 0.5]} />
          <NumberField inputs={inputs} name="years" label={t("Years")} bad={years === null && t("Enter from 1 month (0.09) to 50 years")} range={[1, 40, 1]} />
        </div>
        <div aria-live="polite">{result ? <><div className="today"><h2>{t("Value at the end")}</h2><span className="big num">{rupees(Math.round(result.value))}</span></div><div style={{ marginTop: "1.25rem" }}><Figures items={[[t("You put in"), rupees(Math.round(result.invested))], [t("Growth"), rupees(Math.round(result.returns))]]} /></div></> : <p className="soft">{t("Correct the marked value to see the result.")}</p>}</div>
      </div>
      {result && <Section title={t("Year by year")}><Line head={t("Year")} label={t("Value and money put in after each year")} series={[{ key: "value", name: t("Value"), color: "var(--in)" }, { key: "invested", name: t("You put in"), color: "var(--out)" }]} rows={result.growth.map((y) => ({ ...y, label: String(y.year), long: t("Year {year}", { year: y.year }) }))} /></Section>}
    </Page>
  );
}

import { useState } from "react";
import { LIMITS, TAX_YEARS, incomeTax } from "../lib/tax.js";
import { rupees } from "../lib/money.js";
import { m, useT } from "../i18n/index.js";
import { NumberField, useInputs } from "../ui/Calculator.jsx";
import { Figures, Page, Section } from "../ui/Page.jsx";

const DEDUCTIONS = [["section80C", m("Section 80C: PF, ELSS, LIC and similar")], ["hra", m("House rent allowance that is exempt")], ["section80D", m("Section 80D: health insurance")], ["homeLoan", m("Home loan interest")], ["nps", m("NPS: 80CCD(1B)")]];

export default function Tax() {
  const t = useT();
  const inputs = useInputs({ income: "1200000", ...Object.fromEntries(DEDUCTIONS.map(([k]) => [k, ""])) });
  const [salaried, setSalaried] = useState(true);
  const income = inputs.number("income");
  const deductions = Object.fromEntries(DEDUCTIONS.map(([k]) => [k, inputs.values[k].trim() ? inputs.number(k, { zero: true }) : 0]));
  const usable = income !== null && !Object.values(deductions).includes(null);
  const [fresh, old] = ["new", "old"].map((regime) => (usable ? incomeTax({ income, regime, salaried, deductions }) : null));
  const less = fresh && (fresh.total <= old.total ? fresh : old);
  const lines = [["taxable", t("Taxable income")], ["slabTax", t("Tax on the slabs")], ["rebate", t("Rebate under section 87A")], ["surcharge", t("Surcharge")], ["cess", t("Health and education cess, 4%")], ["total", t("Tax for the year")], ["monthly", t("Tax each month")], ["afterTax", t("Left after tax")]];
  return (
    <Page title={t("Income tax")} note={t("For the years {years}. For a person under 60 who lives in India, with ordinary income.", { years: TAX_YEARS.join(t.comma) })}>
      <div className="split">
        <div className="form">
          <NumberField inputs={inputs} name="income" label={t("Income in a year")} unit="₹" bad={income === null} range={[300000, 6000000, 25000]} />
          <label className="switch"><span>{t("I get a salary or pension")}</span><input type="checkbox" role="switch" checked={salaried} onChange={(e) => setSalaried(e.target.checked)} /></label>
          <details><summary>{t("Deductions (old regime only)")}</summary><div className="form" style={{ marginTop: "0.5rem" }}>{DEDUCTIONS.map(([key, label]) => <NumberField key={key} inputs={inputs} name={key} unit="₹" label={`${t(label)}${LIMITS[key] < Infinity ? ` (${t("at most {amount}", { amount: rupees(LIMITS[key]) })})` : ""}`} bad={deductions[key] === null} />)}</div></details>
        </div>
        <div aria-live="polite">{less ? <><div className="today"><h2>{less.regime === "new" ? t("Least tax: new regime") : t("Least tax: old regime")}</h2><span className="big num">{rupees(less.total)}</span><p className="soft">{fresh.total === old.total ? t("Both regimes come to the same.") : t("{amount} less than the other regime.", { amount: rupees(Math.abs(fresh.total - old.total)) })}</p></div><div style={{ marginTop: "1.25rem" }}><Figures items={[[t("Each month"), rupees(less.monthly)], [t("Share of income"), `${less.rate.toFixed(1)}%`]]} /></div></> : <p className="soft">{t("Correct the marked value to see the result.")}</p>}</div>
      </div>
      {less && <Section title={t("How it is worked out")}><div className="table-wrap"><table><thead><tr><th><span className="sr">{t("Step")}</span></th><th className="num">{t("New regime")}</th><th className="num">{t("Old regime")}</th></tr></thead><tbody>{lines.map(([key, label]) => <tr key={key}><td>{label}</td>{[fresh, old].map((r) => <td key={r.regime} className="num">{key === "rebate" && r[key] > 0 ? "−" : ""}{rupees(r[key])}</td>)}</tr>)}</tbody></table></div>
        <p className="soft small" style={{ marginTop: "1rem" }}>{t("Slabs from incometax.gov.in, read on 25 December 2026. Capital gains, lottery income and other special cases are not covered. Check with the tax office or an accountant before you file.")}</p></Section>}
    </Page>
  );
}

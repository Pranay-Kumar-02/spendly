import { useState } from "react";
import { Link } from "react-router-dom";
import { fixedDeposit, recurringDeposit } from "../lib/deposits.js";
import { rupees } from "../lib/money.js";
import { m, useT } from "../i18n/index.js";
import { NumberField, useInputs } from "../ui/Calculator.jsx";
import { Figures, Hero, Page, Segment } from "../ui/Page.jsx";

m("FD and RD");
const TAXES = [0, 5, 10, 15, 20, 25, 30];

export default function Deposits() {
  const t = useT();
  const [kind, setKind] = useState("fixed");
  const inputs = useInputs({ once: "100000", monthly: "5000", rate: "6.5", months: "12" });
  const [tax, setTax] = useState(0);
  const field = kind === "fixed" ? "once" : "monthly";
  const [amount, rate, typed] = [inputs.number(field), inputs.number("rate", { zero: true, max: 20 }), inputs.number("months", { max: 240 })];
  const months = Number.isInteger(typed) ? typed : null;
  const result = amount !== null && rate !== null && months !== null ? (kind === "fixed" ? fixedDeposit : recurringDeposit)(amount, rate, months, tax) : null;
  return (
    <Page title={t("FD and RD")} note={t("What a fixed or a recurring deposit pays at the end, and what is left after tax.")}>
      <Segment label={t("Kind of deposit")} value={kind} onChange={setKind} options={[["fixed", t("Fixed deposit")], ["monthly", t("Recurring deposit")]]} />
      <div className="split">
        <div className="form">
          <NumberField key={field} inputs={inputs} name={field} label={kind === "fixed" ? t("Amount") : t("Each month")} unit="₹" bad={amount === null} range={kind === "fixed" ? [10000, 1000000, 10000] : [500, 50000, 500]} />
          <NumberField inputs={inputs} name="rate" label={t("Interest a year")} unit="%" bad={rate === null && t("Enter a rate from 0 to 20")} range={[2, 10, 0.05]} />
          <NumberField inputs={inputs} name="months" label={t("Months")} bad={months === null && t("Enter whole months from 1 to 240")} range={[1, 120, 1]} />
          <label className="field">{t("Your income tax rate")}<select className="input" value={tax} onChange={(e) => setTax(+e.target.value)}>{TAXES.map((x) => <option key={x} value={x}>{x ? `${x}%` : t("No tax")}</option>)}</select></label>
        </div>
        <div aria-live="polite">{result ? <><Hero label={t("You get at the end")} value={rupees(Math.round(result.after))}></Hero><Figures items={[[t("You put in"), rupees(Math.round(result.paid))], [t("Interest"), rupees(Math.round(result.interest)), "green"], result.tax > 0 && [t("Tax on the interest"), rupees(Math.round(result.tax)), "red"]]} /></> : <p className="soft">{t("Correct the marked value to see the result.")}</p>}</div>
      </div>
      <p className="note">{t("Interest is added every three months, as most banks in India do. For less than six months a fixed deposit gets simple interest. Banks round a little differently, and cess on the tax is not counted.")}</p>
      <p><Link className="button" to="/renewals">{t("Be reminded before it ends")}</Link></p>
    </Page>
  );
}

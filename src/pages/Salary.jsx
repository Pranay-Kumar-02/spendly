import { useState } from "react";
import { Link } from "react-router-dom";
import { rupees } from "../lib/money.js";
import { MOST_PROFESSIONAL, PF_LIMIT, inHand } from "../lib/salary.js";
import { m, useT } from "../i18n/index.js";
import { NumberField, useInputs } from "../ui/Calculator.jsx";
import { Figures, Hero, Page, Section } from "../ui/Page.jsx";

m("In-hand salary");

export default function Salary() {
  const t = useT();
  const inputs = useInputs({ ctc: "1200000", basic: "50", variable: "0", professional: "2400", other: "0" });
  const [pf, setPf] = useState("full");
  const [gratuity, setGratuity] = useState(true);
  const zero = { zero: true };
  const [ctc, basic] = [inputs.number("ctc"), inputs.number("basic", { max: 100 })];
  const [variable, professional, other] = [inputs.number("variable", zero), inputs.number("professional", { zero: true, max: MOST_PROFESSIONAL }), inputs.number("other", zero)];
  const usable = ![ctc, basic, variable, professional, other].includes(null);
  const r = usable ? inHand({ ctc, basic, variable, pf, gratuity, professional, other }) : null;
  const lines = r && [[t("Yearly package (CTC)"), ctc], [t("PF from your employer"), -r.employer], [t("Gratuity, paid when you leave"), -r.gratuity], [t("PF from your salary"), -r.pf], [t("Income tax"), -r.tax], [t("Professional tax"), -r.professional], [t("Other deductions"), -r.other], [t("Variable pay, paid apart"), -r.variable]].filter(([, v]) => v);
  return (
    <Page title={t("In-hand salary")} note={t("From the package in the offer letter to what reaches your bank each month.")}>
      <div className="split">
        <div className="form">
          <NumberField inputs={inputs} name="ctc" label={t("Yearly package (CTC)")} unit="₹" bad={ctc === null} range={[200000, 6000000, 25000]} />
          <NumberField inputs={inputs} name="basic" label={t("Basic pay, as a part of the package")} unit="%" bad={basic === null && t("Enter a number from 1 to 100")} range={[20, 80, 1]} />
          <NumberField inputs={inputs} name="variable" label={t("Bonus or variable pay in a year")} unit="₹" bad={variable === null} />
          <label className="field">{t("Provident fund (PF)")}<select className="input" value={pf} onChange={(e) => setPf(e.target.value)}><option value="full">{t("12% of the whole basic pay")}</option><option value="limit">{t("12% of at most {amount} a month", { amount: rupees(PF_LIMIT) })}</option><option value="none">{t("No PF")}</option></select></label>
          <label className="switch"><span>{t("Gratuity is part of the package")}</span><input type="checkbox" role="switch" checked={gratuity} onChange={(e) => setGratuity(e.target.checked)} /></label>
          <NumberField inputs={inputs} name="professional" label={t("Professional tax in a year")} unit="₹" bad={professional === null && t("At most {amount} a year. Some states have none.", { amount: rupees(MOST_PROFESSIONAL) })} />
          <NumberField inputs={inputs} name="other" label={t("Other deductions each month")} unit="₹" bad={other === null} />
        </div>
        <div aria-live="polite">{r ? <><Hero label={t("In hand each month")} value={rupees(r.month)}></Hero><Figures items={[[t("In hand in a year"), rupees(r.year)], r.variable > 0 && [t("Bonus"), rupees(r.variable), "green"], [t("Reaches you"), `${Math.round(r.share)}%`, "purple"]]} /></> : <p className="soft">{usable ? t("Nothing would be left. Check the amounts.") : t("Correct the marked value to see the result.")}</p>}</div>
      </div>
      {r && <Section icon="🧾" title={t("Where the rest goes")} side={<Link to="/tax">{t("Income tax")}</Link>}>
        <div className="table-wrap"><table><thead><tr><th>{t("In a year")}</th><th className="num">{t("Amount")}</th></tr></thead><tbody>{lines.map(([label, v]) => <tr key={label}><td>{label}</td><td className="num">{rupees(v)}</td></tr>)}<tr><td><strong>{t("In hand in a year")}</strong></td><td className="num"><strong>{rupees(r.year)}</strong></td></tr></tbody></table></div>
      </Section>}
      <p className="note">{t("Income tax by the new regime, spread over twelve months, for a person under 60. The law asks for PF on at most {amount} of basic pay a month; many employers pay it on all of it. PF and gratuity are your money too, only later. Your payslip decides.", { amount: rupees(PF_LIMIT) })}</p>
    </Page>
  );
}

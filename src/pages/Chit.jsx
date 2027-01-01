import { chitCheck } from "../lib/borrow.js";
import { rupees } from "../lib/money.js";
import { m, useT } from "../i18n/index.js";
import { NumberField, useInputs } from "../ui/Calculator.jsx";
import { Figures, Hero, Page } from "../ui/Page.jsx";

m("Chit fund");

export default function Chit() {
  const t = useT();
  const inputs = useInputs({ each: "4600", months: "20", take: "20", get: "95000", rate: "6.5" });
  const whole = (name, max) => { const v = inputs.number(name, { max }); return Number.isInteger(v) ? v : null; };
  const [each, months, get, rate] = [inputs.number("each"), whole("months", 120), inputs.number("get"), inputs.number("rate", { zero: true, max: 60 })];
  const take = months === null ? null : whole("take", months);
  const r = [each, months, take, get, rate].includes(null) ? null : chitCheck({ each, months, take, get, rate });
  const percent = (value) => t("{percent}% a year", { percent: value });
  return (
    <Page title={t("Chit fund")} note={t("What a chit really brings or costs, measured against plain interest.")}>
      <div className="split">
        <div className="form">
          <NumberField inputs={inputs} name="each" label={t("You pay each month, on average")} unit="₹" bad={each === null} range={[500, 50000, 100]} />
          <NumberField inputs={inputs} name="months" label={t("Months in all")} bad={(months === null || months < 2) && t("Enter whole months from 2 to {most}", { most: 120 })} range={[10, 60, 1]} />
          <NumberField inputs={inputs} name="take" label={t("Month in which you get the money")} bad={months !== null && take === null && t("Enter a month from 1 to {most}", { most: months })} range={[1, months || 60, 1]} />
          <NumberField inputs={inputs} name="get" label={t("Money you get")} unit="₹" bad={get === null} range={[10000, 1000000, 5000]} />
          <NumberField inputs={inputs} name="rate" label={t("Compare with interest of")} unit="%" bad={rate === null && t("Enter a rate from 0 to {most}", { most: 60 })} range={[0, 24, 0.5]} />
        </div>
        <div aria-live="polite">{r ? <><Hero label={r.better >= 0 ? t("Better than this interest by") : t("Worse than this interest by")} value={rupees(Math.round(Math.abs(r.better)))}><p>{t("Counted on the day of the last payment.")}</p></Hero>
          <Figures items={[[t("You pay in all"), rupees(r.paid)], [r.gain >= 0 ? t("You gain") : t("It costs you"), rupees(Math.abs(r.gain)), r.gain >= 0 ? "green" : "red"], r.yearly !== null && [r.kind === "save" ? t("Like a deposit at") : t("Like a loan at"), percent(r.yearly.toFixed(1)), "purple"]]} /></> : <p className="soft">{t("Correct the marked value to see the result.")}</p>}</div>
      </div>
      <p className="note">{t("If you join to save, compare with the interest of a deposit. If you need the money early, compare with the interest of a loan. Count the payments after the monthly discount, and the money after the organiser's commission.")}</p>
      <p className="note">{t("By law a chit has to be registered. Ask for the registration before you pay, and do not join one that has none.")}</p>
    </Page>
  );
}

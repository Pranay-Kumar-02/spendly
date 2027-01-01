import { emiCheck } from "../lib/borrow.js";
import { rupees } from "../lib/money.js";
import { m, useT } from "../i18n/index.js";
import { NumberField, useInputs } from "../ui/Calculator.jsx";
import { Figures, Hero, Page, Section } from "../ui/Page.jsx";

m("No-cost EMI check");

export default function Emi() {
  const t = useT();
  const inputs = useInputs({ price: "28000", emi: "5000", months: "6", fees: "235" });
  const [price, emi, typed, fees] = [inputs.number("price"), inputs.number("emi"), inputs.number("months", { max: 60 }), inputs.number("fees", { zero: true })];
  const months = Number.isInteger(typed) ? typed : null;
  const tooMuch = price !== null && fees !== null && fees >= price;
  const r = [price, emi, months, fees].includes(null) || tooMuch ? null : emiCheck({ price, emi, months, fees });
  return (
    <Page title={t("No-cost EMI check")} note={t("Is it really free? Compare the instalments with paying at once.")}>
      <div className="split">
        <div className="form">
          <NumberField inputs={inputs} name="price" label={t("Price if you pay at once, after every discount")} unit="₹" bad={price === null} range={[1000, 200000, 500]} />
          <NumberField inputs={inputs} name="emi" label={t("Each month")} unit="₹" bad={emi === null} />
          <NumberField inputs={inputs} name="months" label={t("Months")} bad={months === null && t("Enter whole months from 1 to {most}", { most: 60 })} range={[1, 36, 1]} />
          <NumberField inputs={inputs} name="fees" label={t("All fees and taxes on top")} unit="₹" bad={fees === null || (tooMuch && t("The fees are as high as the price. Check both."))} />
        </div>
        <div aria-live="polite">{r ? <><Hero label={r.extra > 0 ? t("The EMI costs more by") : r.extra < 0 ? t("The EMI is cheaper by") : t("The EMI costs nothing more")} value={rupees(Math.abs(r.extra))}></Hero><Figures items={[[t("You pay in all"), rupees(r.paid)], r.extra > 0 && r.yearly > 0 && [t("Like a loan at"), t("{percent}% a year", { percent: r.yearly.toFixed(1) }), "red"]]} /></> : <p className="soft">{t("Correct the marked value to see the result.")}</p>}</div>
      </div>
      <Section icon="🔍" title={t("Where the cost hides")}>
        <ul className="points"><li>{t("A discount that you only get when you pay at once.")}</li><li>{t("A processing fee, with 18% GST on it.")}</li><li>{t("On a credit card: 18% GST on the interest. The shop gives the interest back as a discount, but not this tax.")}</li></ul>
        <p className="soft small" style={{ marginTop: 12 }}>{t("The offer page or the card's EMI terms list these. Banks change their fees, so look before you buy.")}</p>
      </Section>
    </Page>
  );
}

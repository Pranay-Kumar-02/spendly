import { useState } from "react";
import { gst } from "../lib/calculators.js";
import { rupees } from "../lib/money.js";
import { useT } from "../i18n/index.js";
import { NumberField, useInputs } from "../ui/Calculator.jsx";
import { Figures, Page } from "../ui/Page.jsx";

export default function Gst() {
  const t = useT();
  const inputs = useInputs({ amount: "1000", rate: "18" });
  const [included, setIncluded] = useState(false);
  const [amount, rate] = [inputs.number("amount"), inputs.number("rate", { zero: true, max: 100 })];
  const result = amount !== null && rate !== null ? gst(amount, rate, included) : null;
  return (
    <Page title={t("GST")} note={t("Add GST to a price, or find the GST inside a price.")}>
      <div className="split">
        <div className="form">
          <fieldset className="choices"><legend className="sr">{t("The price")}</legend>{[[false, t("Price without GST")], [true, t("Price with GST")]].map(([value, text]) => <label key={text}><input type="radio" name="gst" checked={included === value} onChange={() => setIncluded(value)} />{text}</label>)}</fieldset>
          <NumberField inputs={inputs} name="amount" label={t("Price")} unit="₹" bad={amount === null} />
          <NumberField inputs={inputs} name="rate" label={t("GST rate")} unit="%" bad={rate === null && t("Enter a rate from 0 to 100")} />
          <div className="choices">{[5, 18, 40].map((r) => <button key={r} type="button" className="button" onClick={() => inputs.set("rate", String(r))}>{r}%</button>)}</div>
        </div>
        <div aria-live="polite">{result ? <><div className="today"><h2>{included ? t("Price without GST") : t("Price with GST")}</h2><span className="big num">{rupees(included ? result.net : result.gross)}</span></div><div style={{ marginTop: "1.25rem" }}><Figures items={[[t("GST"), rupees(result.tax)], ["CGST", rupees(result.cgst)], ["SGST", rupees(result.sgst)]]} /></div><p className="soft small" style={{ marginTop: "1rem" }}>{t("Between two states the whole amount is IGST.")}</p></> : <p className="soft">{t("Correct the marked value to see the result.")}</p>}</div>
      </div>
    </Page>
  );
}

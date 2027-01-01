import { useState } from "react";
import { parseAmount } from "../lib/money.js";
import { m, useT } from "../i18n/index.js";
import { NumberField, useInputs } from "../ui/Calculator.jsx";
import { Page, Section } from "../ui/Page.jsx";
import { PayCode, UpiForm, useUpi } from "../ui/Upi.jsx";

m("Get paid by UPI");

export default function Upi() {
  const t = useT();
  const [id, setId] = useUpi();
  const [edit, setEdit] = useState(false);
  const inputs = useInputs({ amount: "" });
  const [note, setNote] = useState("");
  const typed = inputs.values.amount.trim();
  const amount = parseAmount(typed);
  return (
    <Page title={t("Get paid by UPI")} note={t("Show this code to somebody who owes you money. It holds your UPI ID and, if you like, the amount.")}>
      {!id || edit ? <Section icon="🪪" title={t("Your UPI ID")}><UpiForm key={id} start={id} onClose={id ? () => setEdit(false) : undefined} onSave={async (v) => { await setId(v); setEdit(false); }} /></Section> : <>
        <Section><PayCode id={id} amount={amount} note={note} onChange={() => setEdit(true)} /></Section>
        <Section icon="✏️" title={t("What it asks for")}>
          <div className="form">
            <NumberField inputs={inputs} name="amount" label={t("Amount, or leave it empty")} unit="₹" bad={typed !== "" && amount === null} />
            <label className="field">{t("Note")}<input className="input" maxLength={40} autoComplete="off" value={note} onChange={(e) => setNote(e.target.value)} /></label>
          </div>
        </Section>
      </>}
      <p className="note">{t("Spendly moves no money and does not see the payment. Your UPI ID stays on this device and is removed when you sign out.")}</p>
    </Page>
  );
}

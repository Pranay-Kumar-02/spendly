import qrcode from "qrcode-generator";
import { useMemo, useState } from "react";
import { useData, useKept } from "../data/index.js";
import { shareText } from "../lib/files.js";
import { rupees } from "../lib/money.js";
import { readUpi, upiLink } from "../lib/upi.js";
import { m, useT } from "../i18n/index.js";
import { Dialog } from "./Dialog.jsx";
import { Emoji } from "./emoji.jsx";
import { Form } from "./Form.jsx";
import { toast } from "./toast.jsx";

const EDGE = 4; // the empty border that readers need
/** The ID stays on this device until the person signs out. */
export const useUpi = () => useKept("upi", "");

/** A code that every UPI app can read. It is black on white in every theme, or cameras would not find it. */
function Code({ text, label }) {
  const { size, path } = useMemo(() => {
    const code = qrcode(0, "M");
    code.addData(text);
    code.make();
    const n = code.getModuleCount();
    let d = "";
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (code.isDark(y, x)) d += `M${x + EDGE} ${y + EDGE}h1v1h-1z`;
    return { size: n + 2 * EDGE, path: d };
  }, [text]);
  return <svg className="qr" role="img" aria-label={label} viewBox={`0 0 ${size} ${size}`} shapeRendering="crispEdges"><path fill="#fff" d={`M0 0h${size}v${size}h-${size}z`} /><path fill="#000" d={path} /></svg>;
}

export function UpiForm({ start, onSave, onClose }) {
  const t = useT();
  return (
    <Form submit={t("Save")} start={{ id: start }} onClose={onClose} onSave={({ id }) => onSave(readUpi(id))}
      fields={[{ name: "id", label: m("Your UPI ID"), type: "text", required: true, focus: true, max: 100, hint: m("You find it in your UPI app, for example name@bank. Check every letter: with a wrong ID the money goes to somebody else."), check: (v) => (readUpi(v) ? null : m("A UPI ID looks like name@bank.")) }]} />
  );
}

/** The code with what it asks for, and the ID under it to compare. */
export function PayCode({ id, amount, note, onChange }) {
  const t = useT();
  const name = useData((s) => s.settings.display_name || s.user?.user_metadata?.display_name || "");
  const send = async () => {
    const text = amount > 0 ? t("Please pay {amount} by UPI to {id}", { amount: rupees(amount), id }) : t("Pay by UPI: {id}", { id });
    try { if ((await shareText(text)) === "copied") toast(t("Copied. Paste it into a chat.")); } catch { toast(text); }
  };
  return (
    <div className="pay-code">
      <Code text={upiLink({ id, name, amount, note })} label={t("QR code for a payment to {id}", { id })} />
      {amount > 0 && <strong className="big num">{rupees(amount)}</strong>}
      <bdi>{id}</bdi>
      <p className="soft small">{t("The other person scans it with a UPI app, checks the name and pays there. Some apps warn that the code is not signed.")}</p>
      <div className="row-actions"><button type="button" className="button" onClick={send}><Emoji>📤</Emoji>&nbsp;{t("Send the ID")}</button><button type="button" className="button" onClick={onChange}>{t("Change UPI ID")}</button></div>
    </div>
  );
}

/** For one open amount. The first time it asks for the ID. */
export function PayDialog({ who, amount, note, onClose }) {
  const t = useT();
  const [id, setId] = useUpi();
  const [edit, setEdit] = useState(false);
  return (
    <Dialog title={t("{name} pays you", { name: who })} onClose={onClose}>
      {!id || edit ? <UpiForm key={id} start={id} onClose={id ? () => setEdit(false) : onClose} onSave={async (v) => { await setId(v); setEdit(false); }} />
        : <><PayCode id={id} amount={amount} note={note} onChange={() => setEdit(true)} /><p className="soft small" style={{ marginTop: 12 }}>{t("Spendly does not see the payment. Mark it as paid when the money has come.")}</p></>}
    </Dialog>
  );
}

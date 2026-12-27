import { useState } from "react";
import { actions, useRows } from "../data/index.js";
import { add, percent, rupees } from "../lib/money.js";
import { m, useT } from "../i18n/index.js";
import { Emoji } from "../ui/emoji.jsx";
import { FormDialog } from "../ui/Form.jsx";
import { Empty, Figures, Hero, Meter, Page, Section } from "../ui/Page.jsx";
import { toast } from "../ui/toast.jsx";

const FIELDS = [
  { name: "monthly_expense", label: m("What you need for one month"), type: "money", required: true, focus: true },
  { name: "target", label: m("Amount to reach"), type: "money", required: true, hint: m("Three to six months of expenses is a common goal.") },
  { name: "saved", label: m("Saved so far"), type: "money", zero: true },
];

export default function Emergency() {
  const t = useT();
  const fund = useRows("emergency")[0]; // the newest; the first version could store more than one
  const [form, setForm] = useState(null);
  const change = (kind) => async ({ amount }) => {
    if (kind === "take" && amount > fund.saved) throw Object.assign(new Error("too much"), { shown: t("There is only {amount} in the fund.", { amount: rupees(fund.saved) }) });
    await actions.save("emergency", fund.id, { saved: add(fund.saved, kind === "take" ? -amount : amount), updated_at: new Date().toISOString() });
    toast(t("Emergency fund saved"));
  };
  const months = fund?.monthly_expense > 0 ? fund.saved / fund.monthly_expense : null;
  return (
    <Page title={t("Emergency fund")} note={t("Money kept aside for a lost job, a hospital bill or a repair.")}
      hero={fund && <Hero className="fire" label={t("Emergency fund")} value={rupees(fund.saved)}><p>{t("of {amount}", { amount: rupees(fund.target) })}</p></Hero>}>
      {!fund ? <Empty icon="🆘" title={t("No fund yet")} action={<button type="button" className="button main-action" onClick={() => setForm("setup")}>{t("Set up the fund")}</button>}>{t("Say what one month costs and how much you want to reach.")}</Empty> : (
        <>
          <Section title={t("Progress")} side={<span className="badge">{Math.round(percent(fund.saved, fund.target))}%</span>}>
            <div className="fire-bar"><Meter plain value={percent(fund.saved, fund.target)} label={t("Progress")} /></div>
            <div className="ends-of"><span className="num">{t("{amount} saved", { amount: rupees(fund.saved) })}</span><span>{t("Still needed")} <span className="num">{rupees(Math.max(add(fund.target, -fund.saved), 0))}</span></span></div>
          </Section>
          <Figures items={[[t("Covers"), months === null ? "—" : t("{months} months", { months: months.toFixed(1) }), "amber"], [t("What you need for one month"), rupees(fund.monthly_expense), "red"]]} />
          <div className="actions"><button type="button" className="button main-action" onClick={() => setForm("add")}><Emoji>➕</Emoji>{t("Add money")}</button><button type="button" className="button" onClick={() => setForm("take")}>{t("Take money out")}</button></div>
          <button type="button" className="button" style={{ width: "100%" }} onClick={() => setForm("setup")}><Emoji>✏️</Emoji>{t("Change")}</button>
        </>
      )}
      {form === "setup" && <FormDialog title={t("Emergency fund")} submit={t("Save fund")} fields={FIELDS} start={fund} onClose={() => setForm(null)} onSave={(v) => actions.save("emergency", fund?.id, { ...v, updated_at: new Date().toISOString() })} />}
      {(form === "add" || form === "take") && <FormDialog title={form === "add" ? t("Add money") : t("Take money out")} submit={form === "add" ? t("Add money") : t("Take money out")} fields={[{ name: "amount", label: m("Amount"), type: "money", required: true, big: true, focus: true }]} onClose={() => setForm(null)} onSave={change(form)} />}
    </Page>
  );
}

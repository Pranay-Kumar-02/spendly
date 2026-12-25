import { useState } from "react";
import { actions, useRows } from "../data/index.js";
import { add, percent, rupees } from "../lib/money.js";
import { m, useT } from "../i18n/index.js";
import { FormDialog } from "../ui/Form.jsx";
import { Icon } from "../ui/icons.jsx";
import { Empty, Figures, Meter, Page } from "../ui/Page.jsx";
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
    <Page narrow title={t("Emergency fund")} note={t("Money kept aside for a lost job, a hospital bill or a repair.")} actions={fund && <button type="button" className="button" onClick={() => setForm("setup")}>{t("Change")}</button>}>
      {!fund ? <Empty title={t("No fund yet")} action={<button type="button" className="button main-action" onClick={() => setForm("setup")}>{t("Set up the fund")}</button>}>{t("Say what one month costs and how much you want to reach.")}</Empty> : (
        <>
          <div className="today"><h2>{t("Covers")}</h2><span className="big num">{months === null ? "—" : months.toFixed(1)}</span><p className="soft">{months === null ? t("Add what one month costs to see this.") : t("months of expenses")}</p></div>
          <div style={{ margin: "1.5rem 0 1.25rem" }}><Meter plain value={percent(fund.saved, fund.target)} label={t("Progress")} /></div>
          <Figures items={[[t("Saved"), rupees(fund.saved)], [t("Goal"), rupees(fund.target)], [t("Still needed"), rupees(Math.max(add(fund.target, -fund.saved), 0))]]} />
          <div className="row-actions" style={{ marginTop: "1.5rem" }}><button type="button" className="button main-action" onClick={() => setForm("add")}><Icon name="plus" />{t("Add money")}</button><button type="button" className="button" onClick={() => setForm("take")}>{t("Take money out")}</button></div>
        </>
      )}
      {form === "setup" && <FormDialog title={t("Emergency fund")} submit={t("Save fund")} fields={FIELDS} start={fund} onClose={() => setForm(null)} onSave={(v) => actions.save("emergency", fund?.id, { ...v, updated_at: new Date().toISOString() })} />}
      {(form === "add" || form === "take") && <FormDialog title={form === "add" ? t("Add money") : t("Take money out")} submit={form === "add" ? t("Add money") : t("Take money out")} fields={[{ name: "amount", label: m("Amount"), type: "money", required: true, big: true, focus: true }]} onClose={() => setForm(null)} onSave={change(form)} />}
    </Page>
  );
}

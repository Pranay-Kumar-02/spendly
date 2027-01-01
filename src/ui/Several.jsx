import { useState } from "react";
import { actions, useRows } from "../data/index.js";
import { rupees, total } from "../lib/money.js";
import { INCOME_TYPES } from "../lib/summary.js";
import { m, useT } from "../i18n/index.js";
import { useCategories } from "./category.js";
import { Confirm } from "./Dialog.jsx";
import { emojiOf } from "./emoji.jsx";
import { FormDialog } from "./Form.jsx";
import { say } from "./say.js";
import { toast } from "./toast.jsx";

const NONE = "none"; // takes the trip or the account off
/** The bar over the list while entries are ticked: change or delete them together. */
export function Several({ kind, chosen, all, onAll, onDone }) {
  const t = useT();
  const categories = useCategories();
  const trips = useRows("trips");
  const accounts = useRows("accounts");
  const [open, setOpen] = useState(null);
  const field = kind === "expenses" ? "category" : "type";
  const kinds = kind === "expenses" ? categories : [...new Set([...INCOME_TYPES, ...chosen.map((r) => r.type).filter(Boolean)])];
  const ids = chosen.map((r) => r.id);
  const amount = rupees(total(chosen));
  const undo = (back) => ({ undo: () => back().catch((error) => toast(say(error))) });
  const asItIs = { "": t("As it is") };
  const list = (name, label, rows, icon) => ({ name, label, type: "select", optional: false, options: ["", NONE, ...rows.map((x) => x.id)], names: { ...asItIs, [NONE]: t("None"), ...Object.fromEntries(rows.map((x) => [x.id, `${icon} ${x.name}`])) } });
  const fields = [
    { name: field, label: kind === "expenses" ? m("Category") : m("Type"), type: "select", optional: false, options: ["", ...kinds], names: { ...asItIs, ...Object.fromEntries(kinds.map((x) => [x, `${emojiOf(x)} ${t(x)}`])) } },
    ...(kind === "expenses" && trips.length ? [list("trip_id", m("Trip or event"), trips, "🧳")] : []),
    ...(accounts.length ? [list("account_id", m("Account"), accounts, "🏦")] : []),
  ];
  const change = async (values) => {
    const next = Object.fromEntries(Object.entries(values).filter(([, v]) => v).map(([name, v]) => [name, v === NONE ? null : v]));
    if (!Object.keys(next).length) throw Object.assign(new Error("nothing"), { shown: t("Choose what should change.") });
    const back = await actions.changeMany(kind, ids, next);
    toast(t("Changed: {count}", { count: ids.length }), undo(back));
    onDone();
  };
  const remove = async () => {
    const back = await actions.removeMany(kind, ids);
    toast(t("Deleted: {count}", { count: ids.length }), undo(back));
    onDone();
  };
  return (
    <div className="several" role="group" aria-label={t("Select several")}>
      <strong aria-live="polite">{t("Selected: {count}", { count: ids.length })}{ids.length > 0 && <> • <span className="num">{amount}</span></>}</strong>
      <button type="button" className="icon-button" onClick={onDone} aria-label={t("Close")}><span aria-hidden="true">✕</span></button>
      <div className="row-actions">
        <button type="button" className="button" onClick={() => onAll(!all)}>{all ? t("Select none") : t("Select all")}</button>
        <button type="button" className="button main-action" disabled={!ids.length} onClick={() => setOpen("change")}>{t("Change")}</button>
        <button type="button" className="button danger" disabled={!ids.length} onClick={() => setOpen("delete")}>{t("Delete")}</button>
      </div>
      {open === "change" && <FormDialog title={t("Change several")} submit={t("Save changes")} fields={fields} onClose={() => setOpen(null)} onSave={change} intro={<span className="soft small">{t("Selected: {count}", { count: ids.length })} • <span className="num">{amount}</span></span>} />}
      {open === "delete" && <Confirm title={t("Delete several")} text={t("Entries to delete: {count}, together {amount}. You can undo it only right afterwards.", { count: ids.length, amount })} action={t("Delete")} onClose={() => setOpen(null)} onConfirm={remove} />}
    </div>
  );
}

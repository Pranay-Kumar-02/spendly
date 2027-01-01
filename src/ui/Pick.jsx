import { useState } from "react";
import { showDay } from "../lib/dates.js";
import { rupees, total } from "../lib/money.js";
import { useT } from "../i18n/index.js";
import { Dialog } from "./Dialog.jsx";
import { Tile } from "./emoji.jsx";
import { say } from "./say.js";

const SHORT = { day: "numeric", month: "short" };
/** Ticks some of the expenses of a list. `onSave(on)` gets the ids that are ticked. */
export function PickExpenses({ title, intro, none, list, start, onSave, onClose }) {
  const t = useT();
  const [on, setOn] = useState(() => new Set(start));
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const turn = (id) => { const next = new Set(on); if (!next.delete(id)) next.add(id); setOn(next); };
  const save = async (event) => {
    event.preventDefault();
    setBusy(true);
    try { await onSave(on); onClose(); } catch (error) { setProblem(say(error)); setBusy(false); }
  };
  return (
    <Dialog title={title} onClose={onClose}>
      <form className="form" onSubmit={save}>
        <p>{list.length ? intro : none}</p>
        {list.length > 0 && <ul className="lines pick">{list.map((r) => <li key={r.id}><label className="row"><input type="checkbox" checked={on.has(r.id)} onChange={() => turn(r.id)} /><Tile of={r.category} /><span className="what"><strong>{r.description || t(r.category || "Other")}</strong><small>{showDay(r.date, t.locale, SHORT)}</small></span><span className="amount num">{rupees(r.amount)}</span></label></li>)}</ul>}
        {problem && <p className="form-error" role="alert">{problem}</p>}
        <div className="ends"><button type="button" className="button quiet" onClick={onClose}>{t("Cancel")}</button>{list.length > 0 && <button type="submit" className="button main-action" disabled={busy}>{busy ? t("Saving…") : <>{t("Save")} • <bdi>{rupees(total(list.filter((r) => on.has(r.id))))}</bdi></>}</button>}</div>
      </form>
    </Dialog>
  );
}

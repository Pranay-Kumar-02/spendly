import { memo, useEffect, useRef, useState } from "react";
import { showDay } from "../lib/dates.js";
import { rupees } from "../lib/money.js";
import { useT } from "../i18n/index.js";
import { Tile } from "./emoji.jsx";
import { openEdit, removeRow } from "./EntryDialog.jsx";
import { flash } from "./motion.js";
import { Tools } from "./Page.jsx";

const Row = memo(function Row({ row, kind, tools }) {
  const t = useT();
  const node = useRef(null);
  const label = row.category || row.type || "Other";
  const name = row.description || t(label);
  useEffect(() => { if (row.created_at && Date.now() - Date.parse(row.created_at) < 2500) flash(node.current); }, [row.created_at]);
  return (
    <li ref={node}>
      <div className="row">
        <Tile of={label} />
        <div className="what"><strong>{name}</strong><small>{tools && row.description && <>{t(label)} • </>}{row.date ? showDay(row.date, t.locale) : t("No date")}{row.waiting && ` ${t("(waiting to be sent)")}`}</small></div>
        <span className={`amount num ${kind === "income" ? "in" : "out"}`}>{kind === "income" ? "+" : "−"}{rupees(row.amount)}</span>
        {tools && <Tools name={name} onEdit={() => openEdit(kind, row)} onDelete={() => removeRow(kind, row)} />}
      </div>
    </li>
  );
});

/** Entries, newest first. With `tools` each one is its own card. `rows` hold their own kind when the list mixes both. */
export function Ledger({ rows, kind, tools = true, step = 100 }) {
  const t = useT();
  const [shown, setShown] = useState(step);
  return (
    <>
      <ul className={tools ? "cards" : "lines"}>{rows.slice(0, shown).map((row) => <Row key={row.id} row={row} kind={kind || row.kind} tools={tools} />)}</ul>
      {rows.length > shown && <p style={{ marginTop: "1rem", textAlign: "center" }}><button type="button" className="button" onClick={() => setShown(shown + step)}>{t("Show {count} more", { count: Math.min(step, rows.length - shown) })}</button></p>}
    </>
  );
}

import { memo, useEffect, useRef, useState } from "react";
import { showDay } from "../lib/dates.js";
import { rupees } from "../lib/money.js";
import { useT } from "../i18n/index.js";
import { Tile } from "./emoji.jsx";
import { openEdit, removeRow } from "./EntryDialog.jsx";
import { flash } from "./motion.js";
import { Tools } from "./Page.jsx";

const Row = memo(function Row({ row, kind, tools, onPick, on }) {
  const t = useT();
  const node = useRef(null);
  const label = row.category || row.type || "Other";
  const name = row.description || t(label);
  useEffect(() => { if (row.created_at && Date.now() - Date.parse(row.created_at) < 2500) flash(node.current); }, [row.created_at]);
  const Line = onPick ? "label" : "div";
  return (
    <li ref={node}>
      <Line className="row">
        {onPick && <input type="checkbox" checked={on} onChange={() => onPick(row.id)} />}
        <Tile of={label} />
        <div className="what"><strong>{name}</strong><small>{tools && row.description && <>{t(label)} • </>}{row.date ? showDay(row.date, t.locale) : t("No date")}{row.waiting && ` ${t("(waiting to be sent)")}`}</small></div>
        <span className={`amount num ${kind === "income" ? "in" : "out"}`}>{kind === "income" ? "+" : "−"}{rupees(row.amount)}</span>
        {tools && !onPick && <Tools name={name} onEdit={() => openEdit(kind, row)} onDelete={() => removeRow(kind, row)} />}
      </Line>
    </li>
  );
});

/** Entries, newest first. With `tools` each one is its own card. `rows` hold their own kind when the list mixes both. With `onPick` they are ticked instead of changed one by one. */
export function Ledger({ rows, kind, tools = true, step = 100, onPick, picked }) {
  const t = useT();
  const [shown, setShown] = useState(step);
  return (
    <>
      <ul className={tools ? `cards ${onPick ? "pick whole" : ""}` : "lines"}>{rows.slice(0, shown).map((row) => <Row key={row.id} row={row} kind={kind || row.kind} tools={tools} onPick={onPick} on={Boolean(picked?.has(row.id))} />)}</ul>
      {rows.length > shown && <p style={{ marginTop: "1rem", textAlign: "center" }}><button type="button" className="button" onClick={() => setShown(shown + step)}>{t("Show {count} more", { count: Math.min(step, rows.length - shown) })}</button></p>}
    </>
  );
}

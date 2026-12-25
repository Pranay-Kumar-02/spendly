import { memo, useEffect, useRef, useState } from "react";
import { showDay, today, addDays } from "../lib/dates.js";
import { rupees } from "../lib/money.js";
import { useT } from "../i18n/index.js";
import { openEdit, removeRow } from "./EntryDialog.jsx";
import { Icon } from "./icons.jsx";
import { flash } from "./motion.js";

const Row = memo(function Row({ row, kind, tools }) {
  const t = useT();
  const node = useRef(null);
  const label = row.category || row.type || "Other";
  useEffect(() => { if (row.created_at && Date.now() - Date.parse(row.created_at) < 2500) flash(node.current); }, [row.created_at]);
  return (
    <li ref={node}>
      <div className="row">
        <div className="what"><strong>{row.description || t(label)}</strong>{(row.description || row.waiting) && <small>{row.description && t(label)}{row.waiting && ` ${t("(waiting to be sent)")}`}</small>}</div>
        <span className={`amount num ${kind === "income" ? "in" : ""}`}>{kind === "income" && "+"}{rupees(row.amount)}</span>
        {tools && <span className="tools">
          <button type="button" className="icon-button" onClick={() => openEdit(kind, row)} aria-label={t("Change {name}", { name: row.description || t(label) })}><Icon name="edit" /></button>
          <button type="button" className="icon-button" onClick={() => removeRow(kind, row)} aria-label={t("Delete {name}", { name: row.description || t(label) })}><Icon name="trash" /></button>
        </span>}
      </div>
    </li>
  );
});

/** Entries under their days. `rows` hold their own kind when the list mixes both. */
export function Ledger({ rows, kind, tools = true, byDay = true, step = 100 }) {
  const t = useT();
  const [shown, setShown] = useState(step);
  const part = rows.slice(0, shown);
  const now = today();
  const name = (day) => (!day ? t("No date") : day === now ? t("Today") : day === addDays(now, -1) ? t("Yesterday") : showDay(day, t.locale, { day: "numeric", month: "short", ...(day.slice(0, 4) !== now.slice(0, 4) && { year: "numeric" }) }));
  const days = [];
  for (const row of part) {
    const last = days.at(-1);
    if (byDay && last?.day === row.date) last.rows.push(row);
    else days.push({ day: row.date, rows: [row] });
  }
  return (
    <>
      <div className="ledger">
        {days.map((d) => (
          <section className="day" key={byDay ? d.day : d.rows[0].id}><h3>{name(d.day)}</h3><ul>{d.rows.map((row) => <Row key={row.id} row={row} kind={kind || row.kind} tools={tools} />)}</ul></section>
        ))}
      </div>
      {rows.length > shown && <p style={{ marginTop: "1rem" }}><button type="button" className="button" onClick={() => setShown(shown + step)}>{t("Show {count} more", { count: Math.min(step, rows.length - shown) })}</button></p>}
    </>
  );
}

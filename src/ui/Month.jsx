import { addDays, daysInMonth, showDay, startOfWeek } from "../lib/dates.js";
import { useT } from "../i18n/index.js";
import { Icon } from "./icons.jsx";

/** The name of a month or a week between two arrows. */
export function Step({ title, back, next }) {
  const t = useT();
  return <div className="step"><button type="button" className="icon-button" onClick={back || undefined} disabled={!back} aria-label={t("Earlier")}><Icon name="back" /></button><h2 aria-live="polite">{title}</h2><button type="button" className="icon-button flip" onClick={next || undefined} disabled={!next} aria-label={t("Later")}><Icon name="back" /></button></div>;
}

/** A month to tap on, Monday first. `cell(day)` says what stands under the number: { text, says, tone, dot, off }. */
export function MonthGrid({ month, today, picked, onPick, cell }) {
  const t = useT();
  const first = `${month}-01`;
  const monday = startOfWeek(first);
  const before = (Date.parse(first) - Date.parse(monday)) / 86400000;
  return (
    <div className="month">
      {Array.from({ length: 7 }, (_, i) => <span key={i} className="soft" aria-hidden="true">{showDay(addDays(monday, i), t.locale, { weekday: "short" })}</span>)}
      {Array.from({ length: daysInMonth(month) }, (_, i) => {
        const day = addDays(first, i);
        const x = cell(day) || {};
        return (
          <button key={day} type="button" className={`${x.tone || ""} ${day === today ? "now" : ""}`} style={i ? undefined : { gridColumnStart: before + 1 }} disabled={x.off} aria-pressed={picked === day} onClick={() => onPick(day)}
            aria-label={[showDay(day, t.locale, { weekday: "long", day: "numeric", month: "long" }), x.says].filter(Boolean).join(t.comma)}>
            <b>{i + 1}</b><small className="num">{x.text}</small>{x.dot && <i />}
          </button>
        );
      })}
    </div>
  );
}

// One answer of the adviser: a sentence, the days it covers and the entries behind it.
import { Link } from "react-router-dom";
import { daysInMonth, monthOf, showDay, showMonth, today } from "../lib/dates.js";
import { rupees } from "../lib/money.js";
import { m, useT } from "../i18n/index.js";
import { Emoji, emojiOf } from "./emoji.jsx";
import { verdictText } from "./Forecast.jsx";

const MONEY = ["amount", "left", "budget", "owed", "owe", "income", "spent"];
const GO = { "/budget": m("Budget"), "/subscriptions": m("Subscriptions"), "/bills": m("Bills"), "/accounts": m("My accounts"), "/split": m("Split bills"), "/advisor": m("Can I afford it?") };

/** "November 2026", "2026", "27 Dec 2026" or "22 Dec 2026 – 28 Dec 2026". */
export function daysText(t, { from, to }) {
  if (!from) return t("All entries");
  if (from === to) return showDay(from, t.locale);
  const month = monthOf(to);
  if (from === `${month}-01` && (to === today() || to === `${month}-${daysInMonth(month)}`)) return showMonth(month, t.locale);
  const year = to.slice(0, 4);
  if (from === `${year}-01-01` && (to === today() || to === `${year}-12-31`)) return showDay(from, t.locale, { year: "numeric" });
  return `${showDay(from, t.locale)} – ${showDay(to, t.locale)}`;
}
export function answerText(t, a) {
  const values = { ...a.values };
  for (const key of MONEY) if (typeof values[key] === "number") values[key] = rupees(values[key]);
  if (values.day) values.day = showDay(values.day, t.locale);
  if (a.own) values.name = t(a.own);
  return t(a.text, values);
}

export function Answer({ a }) {
  const t = useT();
  const said = a.afford ? verdictText(t, a.afford) : null;
  return (
    <div className="bubble">
      {said ? <p><strong>{said[1]}</strong> {said[2]}</p> : <p>{answerText(t, a)}</p>}
      {a.days && <small className="num">{daysText(t, a.days)}</small>}
      {a.sums?.length > 0 && <ul>{a.sums.map((x, i) => <li key={i}><span>{x.own ? <><Emoji>{emojiOf(x.own)} </Emoji>{t(x.own)}</> : x.days ? daysText(t, x.days) : x.name}{x.day && <small>{showDay(x.day, t.locale)}</small>}</span><b className="num">{rupees(x.amount)}</b></li>)}</ul>}
      {a.rows?.length > 0 && <ul>{a.rows.map((r) => <li key={r.id}><span><Emoji>{emojiOf(r.category || r.type)} </Emoji>{r.description || t(r.category || r.type || "Other")}<small>{showDay(r.date, t.locale)}</small></span><b className="num">{rupees(r.amount)}</b></li>)}</ul>}
      {a.count > (a.rows?.length ?? 0) && <small>{t("and {count} more", { count: a.count - a.rows.length })}</small>}
      {a.to && <Link to={a.to}>{t(GO[a.to])}</Link>}
    </div>
  );
}

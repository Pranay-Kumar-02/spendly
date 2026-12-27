import { useMemo } from "react";
import { useData } from "../data/index.js";
import { showDay, today } from "../lib/dates.js";
import { lastWeek } from "../lib/forecast.js";
import { rupees } from "../lib/money.js";
import { useT } from "../i18n/index.js";
import { Tile } from "./emoji.jsx";
import { Section } from "./Page.jsx";

const SHORT = { day: "numeric", month: "short" };
/** Where last week's money went, in three lines. */
export function LastWeek() {
  const t = useT();
  const expenses = useData((s) => s.rows.expenses);
  const day = today();
  const w = useMemo(() => lastWeek(expenses, day), [expenses, day]);
  if (!w) return null;
  return (
    <Section icon="🗓️" title={t("Your last week")} side={<span className="soft small">{showDay(w.start, t.locale, SHORT)} – {showDay(w.end, t.locale, SHORT)}</span>}>
      <div className="row"><Tile>{w.change > 0 ? "📈" : "📉"}</Tile><div className="what"><strong>{t("{amount} spent", { amount: rupees(w.spent) })}</strong><small className={w.change > 0 ? "warn" : ""}>{w.change === 0 ? t("The same as the week before.") : w.change > 0 ? t("{amount} more than the week before.", { amount: rupees(w.change) }) : t("{amount} less than the week before.", { amount: rupees(-w.change) })}</small></div></div>
      <p className="soft small">{t("Most went to {category}: {amount}.", { category: t(w.top.name), amount: rupees(w.top.amount) })}{w.free > 0 && ` ${t("Days without spending: {count}.", { count: w.free })}`}{w.leftOut && ` ${t("Rent and other monthly payments are left out.")}`}</p>
    </Section>
  );
}

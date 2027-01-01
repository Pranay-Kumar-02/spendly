// Days on which nothing was spent: how many, how long in a row, and a goal for the month that stays on this device.
import { useMemo } from "react";
import { Link } from "react-router-dom";
import { useKept, useRows } from "../data/index.js";
import { quietDays } from "../lib/habits.js";
import { percent } from "../lib/money.js";
import { useT } from "../i18n/index.js";
import { Figures, Meter, Section } from "./Page.jsx";

const GOALS = [5, 8, 10, 15];
function useQuiet(day) {
  const expenses = useRows("expenses");
  const [goal, setGoal] = useKept("quiet", 0);
  const days = useMemo(() => quietDays(expenses, day), [expenses, day]);
  return { days, goal, setGoal };
}
/** What today can still do for the goal. */
const note = (t, { month, now }, goal) => (month >= goal ? t("Goal reached. Well done!") : now ? t("Nothing spent so far today. If it stays that way, this day counts too.") : t("Today does not count, because something was spent."));

/** On the calendar page: the figures and the choice of a goal. */
export function QuietGoal({ day }) {
  const t = useT();
  const { days, goal, setGoal } = useQuiet(day);
  if (!days) return null;
  return (
    <Section icon="🌿" title={t("Days without spending")} side={goal > 0 && <strong className="num">{t("{count} of {goal}", { count: days.month, goal })}</strong>}>
      {goal > 0 && <><Meter plain value={percent(days.month, goal)} label={t("Days without spending")} /><p className="soft small">{note(t, days, goal)}</p></>}
      <Figures className="in-card" items={[[t("This month"), String(days.month), "green"], [t("In a row until yesterday"), String(days.streak), "purple"], [t("Longest in 4 months"), String(days.best)]]} />
      <fieldset className="choices"><legend>{t("Goal for each month")}</legend>{[0, ...GOALS].map((n) => <button key={n} type="button" aria-pressed={goal === n} onClick={() => setGoal(n)}>{n ? t("{count} days", { count: n }) : t("No goal")}</button>)}</fieldset>
      <p className="soft small" style={{ marginTop: 12 }}>{t("Rent, subscriptions and other payments that come every month do not count as spending here.")}</p>
    </Section>
  );
}
/** On Home, only for people who chose a goal. */
export function QuietNow({ day }) {
  const t = useT();
  const { days, goal } = useQuiet(day);
  if (!days || !goal) return null;
  return <Section icon="🌿" title={t("Days without spending")} side={<Link to="/calendar">{t("{count} of {goal}", { count: days.month, goal })}</Link>}><Meter plain value={percent(days.month, goal)} label={t("Days without spending")} /><p className="soft small">{note(t, days, goal)}</p></Section>;
}

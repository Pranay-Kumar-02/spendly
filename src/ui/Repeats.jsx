// Payments that come back every month, found in the expenses. Offered once: what is turned down stays away on this device.
import { useEffect, useMemo, useState } from "react";
import { keep, kept } from "../data/device.js";
import { useData } from "../data/index.js";
import { today } from "../lib/dates.js";
import { repeats } from "../lib/forecast.js";
import { rupees } from "../lib/money.js";
import { useT } from "../i18n/index.js";
import { Tile } from "./emoji.jsx";
import { Section } from "./Page.jsx";

export function useRepeats() {
  const user = useData((s) => s.user?.id);
  const { expenses, subscriptions, bills } = useData((s) => s.rows);
  const [hidden, setHidden] = useState(null); // not read yet
  const key = `norepeat:${user}`;
  useEffect(() => { let on = true; kept(key).then((list) => on && setHidden(list || [])); return () => { on = false; }; }, [key]);
  const day = today();
  const all = useMemo(() => repeats({ expenses, subscriptions, bills }, day), [expenses, subscriptions, bills, day]);
  return { list: hidden ? all.filter((x) => !hidden.includes(x.key)) : [], hide: (x) => { const next = [...hidden, x.key]; setHidden(next); keep(key, next); } };
}
export function Repeats({ onAdd }) {
  const t = useT();
  const { list, hide } = useRepeats();
  if (!list.length) return null;
  return (
    <Section icon="🔎" title={t("Found in your expenses")}>
      <p className="soft small" style={{ marginBottom: 12 }}>{t("These seem to come back every month. Add them to see them coming.")}</p>
      <ul className="lines">{list.map((x) => (
        <li key={x.key}>
          <div className="row"><Tile of={x.category} /><div className="what"><strong>{x.name}</strong><small>{t("Around day {day} of the month", { day: x.day })}{x.rise > 0 && <> • <span className="warn">{t("{amount} more than before", { amount: rupees(x.rise) })}</span></>}</small></div><span className="amount num">{rupees(x.amount)}</span></div>
          <div className="row-actions" style={{ marginTop: 0, paddingBottom: 12 }}><button type="button" className="button" onClick={() => onAdd(x)}>{t("Add subscription")}</button><button type="button" className="button" onClick={() => hide(x)}>{t("Not this one")}</button></div>
        </li>))}</ul>
    </Section>
  );
}

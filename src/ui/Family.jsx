import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { actions, useData, useKept, useRows } from "../data/index.js";
import { monthOf } from "../lib/dates.js";
import { familyMonth } from "../lib/family.js";
import { rupees } from "../lib/money.js";
import { useT } from "../i18n/index.js";
import { Meter, Section } from "./Page.jsx";

/** What the family spent in a month, or null while it is not known. The last answer stays on the device for a moment without a connection. */
export function useFamilyMonth(month, today) {
  const family = useData((s) => s.family);
  const own = useRows("expenses");
  const busy = useData((s) => s.refreshing);
  const [last, setLast] = useKept("family", null);
  const [got, setGot] = useState(null);
  const [problem, setProblem] = useState(null);
  const [looks, setLooks] = useState(0);
  const id = family?.id;
  const shared = own.filter((r) => r.family_id === id).length; // with something new of one's own, the others are asked for too
  // The others may have added something while this was in the background.
  useEffect(() => {
    const back = () => { if (!document.hidden) setLooks((n) => n + 1); };
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
  }, []);
  useEffect(() => {
    if (!id || busy) return undefined;
    let here = true;
    actions.familyMonth(month).then((rows) => {
      if (!here) return;
      const found = { id, month, rows };
      setGot(found);
      setProblem(null);
      if (month === monthOf(today)) setLast(found);
    }, (error) => { if (here) setProblem(error); });
    return () => { here = false; };
  }, [id, month, busy, looks, shared]); // eslint-disable-line react-hooks/exhaustive-deps
  const known = [got, last].find((x) => x && x.id === id && x.month === month);
  const money = useMemo(() => (family && known ? familyMonth(family, known.rows, own, month, today) : null), [family, known, own, month, today]);
  return { family, money, problem };
}

/** What the family spent, against its budget, and what each day still allows. */
export function FamilyMoney({ family, money: x }) {
  const t = useT();
  return (
    <>
      {family.budget > 0 ? <>
        <Meter value={x.used} label={family.name} />
        <div className="ends-of"><span className="num">{t("{amount} spent", { amount: rupees(x.spent) })}</span><span className="num">{t("of {amount}", { amount: rupees(family.budget) })}</span></div>
      </> : <p className="num"><strong>{t("{amount} spent", { amount: rupees(x.spent) })}</strong></p>}
      {(x.left < 0 || x.share) && <p className="soft small">{x.left < 0 ? t("{amount} over the budget.", { amount: rupees(-x.left) }) : x.days === 1 ? t("Today is the last day. {amount} is left for it.", { amount: rupees(x.share) }) : t("{amount} a day is left for {days} days.", { amount: rupees(x.share), days: x.days })}</p>}
    </>
  );
}
/** On Home, for somebody who shares a budget. */
export function FamilyNow({ day }) {
  const t = useT();
  const { family, money } = useFamilyMonth(monthOf(day), day);
  if (!family || !money) return null;
  return <Section icon="🏡" title={family.name} side={<Link to="/family">{t("Family budget")}</Link>}><FamilyMoney family={family} money={money} /></Section>;
}

import { useMemo } from "react";
import { Link } from "react-router-dom";
import { useKept, useRows } from "../data/index.js";
import { today } from "../lib/dates.js";
import { habits } from "../lib/habits.js";
import { rupees, total } from "../lib/money.js";
import { m, useT } from "../i18n/index.js";
import { Tile } from "../ui/emoji.jsx";
import { Empty, Hero, Page } from "../ui/Page.jsx";

m("What habits cost");
const CUTS = [[0, m("As now")], [0.5, m("Half")], [1, m("Stop")]];

export default function Habits() {
  const t = useT();
  const expenses = useRows("expenses");
  const day = today();
  const found = useMemo(() => habits(expenses, day), [expenses, day]);
  const [cuts, setCuts] = useKept("habits", {});
  const list = found?.list || [];
  const saved = total(list.map((x) => ({ amount: x.year * (cuts[x.key] || 0) })));
  return (
    <Page title={t("What habits cost")} note={t("Small things you buy again and again, and what they come to in a year.")}
      hero={list.length > 0 && <div aria-live="polite"><Hero label={saved > 0 ? t("You would keep in a year") : t("In a year at this pace")} value={rupees(Math.round(saved > 0 ? saved : total(list, "year")))}>{saved > 0 ? <p>{t("{amount} a month", { amount: rupees(Math.round(saved / 12)) })} • <Link to="/goals">{t("Make it a goal")}</Link></p> : <p>{t("Try what changes if you do something less often.")}</p>}</Hero></div>}>
      {!list.length && <Empty icon="☕" title={found ? t("No habits found") : t("Not enough to go on yet")}>{found ? t("Something appears here when you buy it on six different days in three months. It needs a note, like Tea.") : t("This needs four weeks of entries with a note, like Tea.")}</Empty>}
      <ul className="cards">{list.map((x) => (
        <li key={x.key}>
          <div className="row"><Tile of={x.category} /><div className="what"><strong>{x.name}</strong><small>{t("{count} times a month, about {amount} each", { count: x.perMonth, amount: rupees(x.each) })}</small></div><span className="amount num">{rupees(x.year)}</span></div>
          <div className="choices habit" role="group" aria-label={x.name}>{CUTS.map(([cut, text]) => <button key={cut} type="button" aria-pressed={(cuts[x.key] || 0) === cut} onClick={() => setCuts({ ...cuts, [x.key]: cut })}>{t(text)}</button>)}</div>
        </li>
      ))}</ul>
      {list.length > 0 && <p className="note">{t("Counted from the last {count} days. Rent, bills, health, school and what comes once a month are left out.", { count: found.days })}</p>}
    </Page>
  );
}

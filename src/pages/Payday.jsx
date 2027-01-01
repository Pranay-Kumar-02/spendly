import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useData, useKept } from "../data/index.js";
import { overview, pictureOf } from "../lib/accounts.js";
import { addDays, addMonths, monthOf, showDay, today } from "../lib/dates.js";
import { parseAmount, rupees } from "../lib/money.js";
import { moneyNow, payday, plan, promised, putAside } from "../lib/payday.js";
import { m, useT } from "../i18n/index.js";
import { Tile } from "../ui/emoji.jsx";
import { Empty, Hero, Page, Section } from "../ui/Page.jsx";

const SHORT = { day: "numeric", month: "short" };
const ICONS = { "/bills": "🧾", "/helpers": "🥛", "/creditcard": "💳", "/subscriptions": "🔁", "/renewals": "🛡️", "/split": "👥", "/expenses": "🔄", "/goals": "🎯" };
m("Payday plan");

export default function Payday() {
  const t = useT();
  const rows = useData((s) => s.rows);
  const day = today();
  // What the person chose stays on this device: other money, another day, and what should not count.
  const [own, setOwn] = useKept("payday", { off: [], without: [] });
  const [typed, setTyped] = useState(null);
  const found = useMemo(() => payday(rows.income, day), [rows.income, day]);
  const next = own.next > day ? own.next : found?.next ?? `${addMonths(monthOf(day), 1)}-01`;
  const need = useMemo(() => promised(rows, day, next), [rows, day, next]);
  const later = useMemo(() => putAside(rows, day, next), [rows, day, next]);
  const accounts = useMemo(() => overview(rows, day).list, [rows, day]);
  const counted = moneyNow(rows, day, { without: own.without, last: found?.last });
  const have = accounts.length ? counted : typed === null ? counted : parseAmount(typed, { zero: true });
  const turn = (list, id) => setOwn({ ...own, [list]: own[list].includes(id) ? own[list].filter((x) => x !== id) : [...own[list], id] });
  const result = have === null ? null : plan({ have, need, aside: later.filter((x) => !own.off.includes(x.id)), today: day, next });
  const until = showDay(next, t.locale, SHORT);
  const nameOf = (x) => (x.own ? t(x.name) : x.name);
  return (
    <Page title={t("Payday plan")} note={t("From one salary to the next: what is already promised, and what is left for each day.")}
      hero={result && <div aria-live="polite"><Hero label={result.free < 0 ? t("Missing until {date}", { date: until }) : t("For each day until {date}", { date: until })} value={rupees(result.free < 0 ? -result.free : result.perDay)}>
        <p>{result.free < 0 ? t("More is promised than there is. Untick what can wait.") : t("{amount} is free for {count} days.", { amount: rupees(result.free), count: result.days })}</p></Hero></div>}>
      <Section icon="💰" title={t("Money you have now")} side={accounts.length > 0 && <strong className="num">{rupees(counted)}</strong>}>
        {accounts.length > 0 ? <>
          <ul className="lines pick whole">{accounts.map((a) => <li key={a.id} className="row"><label className="row what"><input type="checkbox" checked={!own.without.includes(a.id)} onChange={() => turn("without", a.id)} /><span className="what"><strong>{pictureOf(a.kind)} {a.name}</strong></span></label><span className={`amount num ${a.now < 0 ? "out" : ""}`}>{rupees(a.now)}</span></li>)}</ul>
          <p className="soft small" style={{ marginTop: 8 }}>{t("Untick an account whose money you do not want to touch.")}</p>
        </> : <>
          <div className="with-unit"><span aria-hidden="true">₹</span><input className="input num" inputMode="decimal" autoComplete="off" maxLength={18} aria-label={t("Money you have now")} aria-invalid={(typed !== null && have === null) || undefined} value={typed ?? (counted === null ? "" : String(counted))} onChange={(e) => setTyped(e.target.value)} /></div>
          <p className="soft small" style={{ marginTop: 8 }}>{counted === null ? t("In the bank and in cash, without savings you do not want to touch.") : t("What is left of your last salary, from your entries. Correct it if it is different.")} <Link to="/accounts">{t("Add account")}</Link></p>
        </>}
        <label className="field" style={{ marginTop: 16 }}>{t("Next salary on")}<input type="date" className="input" value={next} min={addDays(day, 1)} max={addDays(day, 92)} onChange={(e) => { const v = e.target.value; if (v > day && v <= addDays(day, 92)) setOwn({ ...own, next: v }); }} /></label>
      </Section>
      <Section icon="📌" title={t("Already promised")} side={result && <strong className="num">{rupees(result.need)}</strong>}>
        {need.length ? <ul className="lines">{need.map((x) => <li key={x.id}><Link to={x.to} className="row" style={{ textDecoration: "none" }}><Tile>{ICONS[x.to]}</Tile><span className="what"><strong>{nameOf(x)}</strong><small className={x.date && x.date < day ? "bad" : ""}>{x.date ? showDay(x.date, t.locale, SHORT) : x.to === "/split" ? t("You owe this") : t("No date")}</small></span><span className="amount num">{rupees(x.amount)}</span></Link></li>)}</ul>
          : <p className="soft">{t("Nothing is due before the next salary.")}</p>}
        <p className="soft small" style={{ marginTop: 8 }}>{t("Bills, cards, subscriptions, deliveries, what you owe, and what comes back every month.")}</p>
      </Section>
      <Section icon="🐷" title={t("Put aside")} side={result && <strong className="num">{rupees(result.aside)}</strong>}>
        {later.length ? <ul className="lines pick whole">{later.map((x) => <li key={x.id} className="row"><label className="row what"><input type="checkbox" checked={!own.off.includes(x.id)} onChange={() => turn("off", x.id)} /><span className="what"><strong>{ICONS[x.to]} {x.name}</strong><small>{x.whole === x.amount ? t("Due on {date}", { date: showDay(x.date, t.locale) }) : x.whole ? t("{amount} on {date}, a part each month", { amount: rupees(x.whole), date: showDay(x.date, t.locale) }) : t("Goal for {date}", { date: showDay(x.date, t.locale) })}</small></span></label><span className="amount num">{rupees(x.amount)}</span></li>)}</ul>
          : <Empty icon="🐷" title={t("Nothing to put aside yet")}>{t("Goals with a date, yearly subscriptions and renewals with a price appear here, so a big payment does not come as a surprise.")} <Link to="/goals">{t("Add goal")}</Link></Empty>}
      </Section>
    </Page>
  );
}

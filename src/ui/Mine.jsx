// What the person chose to see: the parts of Home, and the pages that are one tap away. Both stay on this device.
import { useState } from "react";
import { Link } from "react-router-dom";
import { useKept } from "../data/index.js";
import { m, useT } from "../i18n/index.js";
import { GROUPS } from "../routes.jsx";
import { Dialog } from "./Dialog.jsx";
import { Section, Switch } from "./Page.jsx";

// In the order in which they stand on Home. The balance and the buttons are always there.
const PARTS = [["tip", "✨", m("Tip of the day")], ["talk", "🎤", m("Tell Spendly")], ["budget", "🎯", m("Monthly budget")], ["trip", "🧳", m("Trips and events")], ["family", "🏡", m("Family budget")], ["helpers", "🥛", m("Milk, maid and more")], ["shopping", "🛒", m("Shopping list")], ["upcoming", "📅", m("Coming up")],
  ["categories", "🍩", m("Spending by Category")], ["recent", "🧾", m("Recent Transactions")], ["accounts", "🏦", m("My accounts")], ["story", "🎬", m("Story of the month")], ["week", "🗓️", m("Your last week")], ["forecast", "🔮", m("Will my money last?")], ["month", "📊", m("Spent this month")]];
const MOST = 8;
const PAGES = GROUPS.flatMap(([, links]) => links);

/** `on(part)` waits until the device was asked, so that nothing appears and goes away again. */
export function useHome() {
  const [hidden, setHidden, asked] = useKept("home", []);
  return { hidden, setHidden, on: (part) => asked && !hidden.includes(part) };
}
export function ChooseHome({ hidden, setHidden, onClose }) {
  const t = useT();
  return (
    <Dialog title={t("Choose what Home shows")} onClose={onClose}>
      <p className="soft small" style={{ marginBottom: 16 }}>{t("Some parts appear only when there is something to show. This choice stays on this device.")}</p>
      {PARTS.map(([id, icon, name]) => <Switch key={id} icon={icon} label={t(name)} on={!hidden.includes(id)} onChange={(e) => setHidden(e.target.checked ? hidden.filter((x) => x !== id) : [...hidden, id])} />)}
      <div className="ends" style={{ marginTop: 20 }}>{hidden.length > 0 && <button type="button" className="button quiet" onClick={() => setHidden([])}>{t("Show everything")}</button>}<button type="button" className="button main-action" onClick={onClose}>{t("Done")}</button></div>
    </Dialog>
  );
}

/** The chosen pages. On Home only when there are some; `always` also shows the way to choose them. */
export function Favourites({ always }) {
  const t = useT();
  const [chosen, setChosen, asked] = useKept("favourites", []);
  const [open, setOpen] = useState(false);
  const pages = chosen.flatMap((to) => PAGES.filter((p) => p[0] === to)); // a page may be gone in a later version
  if (!asked || (!pages.length && !always)) return null;
  return (
    <>
      <Section icon="⭐" title={t("Your favourites")} side={<button type="button" className="link" onClick={() => setOpen(true)}>{t("Choose")}</button>}>
        {pages.length ? <ul className="quick">{pages.map(([to, name, icon, colour]) => <li key={to}><Link to={to}><span className="tile" style={{ "--own": colour }} aria-hidden="true">{icon}</span>{t(name)}</Link></li>)}</ul>
          : <p className="soft small">{t("Pick the pages you use most. They show here and on Home.")}</p>}
      </Section>
      {open && <Dialog title={t("Your favourites")} onClose={() => setOpen(false)}>
        <p className="soft small" aria-live="polite" style={{ marginBottom: 12 }}>{t("{count} of {most} chosen", { count: pages.length, most: MOST })}</p>
        <ul className="lines pick">{PAGES.map(([to, name, icon]) => { const on = chosen.includes(to); return <li key={to} className="row"><label className="row what"><input type="checkbox" checked={on} disabled={!on && pages.length >= MOST} onChange={() => setChosen(on ? chosen.filter((x) => x !== to) : [...pages.map((p) => p[0]), to])} /><span className="what"><strong>{icon} {t(name)}</strong></span></label></li>; })}</ul>
        <div className="ends" style={{ marginTop: 20 }}><button type="button" className="button main-action" onClick={() => setOpen(false)}>{t("Done")}</button></div>
      </Dialog>}
    </>
  );
}

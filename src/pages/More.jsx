import { useDeferredValue, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { actions, myName, useData, useKept } from "../data/index.js";
import { rupees, total } from "../lib/money.js";
import { removePin } from "../lib/pin.js";
import { findAll } from "../lib/search.js";
import { m, useT } from "../i18n/index.js";
import { GROUPS } from "../routes.jsx";
import { Confirm } from "../ui/Dialog.jsx";
import { Emoji } from "../ui/emoji.jsx";
import { Ledger } from "../ui/Ledger.jsx";
import { Favourites } from "../ui/Mine.jsx";
import { Empty, Page } from "../ui/Page.jsx";

export function Face({ large }) {
  const settings = useData((s) => s.settings);
  const user = useData((s) => s.user);
  const name = myName({ settings, user }) || user?.email || "?";
  return <span className={`face ${large ? "large" : ""}`} aria-hidden="true">{settings.profile_pic ? <img src={settings.profile_pic} alt="" width="80" height="80" /> : name[0].toUpperCase()}</span>;
}
export function SignOut({ onClose }) {
  const t = useT();
  const go = useNavigate();
  return <Confirm title={t("Sign out")} text={t("The copy of your data on this device is removed. Everything stays on the server.")} action={t("Sign out")} onClose={onClose} onConfirm={async () => { await actions.signOut(); removePin(); go("/login", { replace: true }); }} />;
}

// The pages of the bar at the bottom can be found too.
const PAGES = [["/", m("Home"), "📊", "#7C3AED"], ["/expenses", m("Expenses"), "💸", "#EF4444"], ["/budget", m("Budget"), "🏦", "#8B5CF6"], ["/reports", m("Reports"), "📉", "#3B82F6"], ["/advisor", m("AI Financial Advisor"), "🤖", "#EC4899"], ...GROUPS.flatMap(([, links]) => links)].filter(([to], i, all) => all.findIndex((x) => x[0] === to) === i);
const Links = ({ list }) => <ul>{list.map(([to, text, icon, colour, key = to]) => <li key={key}><Link to={to}><span className="tile" style={{ "--own": colour }} aria-hidden="true">{icon}</span>{text}</Link></li>)}</ul>;

/** What was found: pages, people and papers, and the entries, which can be changed right here. */
function Found({ typed }) {
  const t = useT();
  const rows = useData((s) => s.rows);
  const found = useMemo(() => findAll(typed, rows, PAGES, t), [typed, rows, t]);
  if (!found) return null;
  const { pages, things, entries } = found;
  const spent = total(entries.filter((r) => r.kind === "expenses"));
  return (
    <div aria-live="polite">
      {!pages.length && !things.length && !entries.length && <Empty icon="🔍" title={t("Nothing matches")}>{t("Try a shorter word, a name or an amount.")}</Empty>}
      {(pages.length > 0 || things.length > 0) && <div className="menu">
        {things.length > 0 && <section><h2>{t("Yours")}</h2><Links list={things.map((x) => [x.to, x.name, x.icon, "#8B5CF6", x.id])} /></section>}
        {pages.length > 0 && <section><h2>{t("Pages")}</h2><Links list={pages.map(([to, text, ...rest]) => [to, t(text), ...rest])} /></section>}
      </div>}
      {entries.length > 0 && <><h2 className="heading" style={{ marginTop: 20 }}>{t("Entries: {count}", { count: entries.length })}{spent > 0 && <> • <span className="num">{t("{amount} spent", { amount: rupees(spent) })}</span></>}</h2><Ledger key={typed} rows={entries} step={10} /></>}
    </div>
  );
}

/** A long group shows its most used pages. Opened once, it stays open on this device. */
function Group({ group: [title, links, first = links.length] }) {
  const t = useT();
  const [open, setOpen] = useKept(`more:${title}`, false);
  const shown = open ? links : links.slice(0, first);
  return (
    <section>
      <h2>{t(title)}</h2>
      <Links list={shown.map(([to, text, ...rest]) => [to, t(text), ...rest])} />
      {shown.length < links.length && <p className="choose"><button type="button" className="button" onClick={() => setOpen(true)}>{t("Show {count} more", { count: links.length - shown.length })}</button></p>}
    </section>
  );
}

export default function More() {
  const t = useT();
  const name = useData(myName);
  const email = useData((s) => s.user?.email);
  const [leaving, setLeaving] = useState(false);
  const [typed, setTyped] = useState("");
  const query = useDeferredValue(typed.trim());
  return (
    <Page title={t("More")}>
      <div className="find"><input className="input" type="search" maxLength={80} placeholder={t("Search everything")} aria-label={t("Search everything")} value={typed} onChange={(e) => setTyped(e.target.value)} /></div>
      {query ? <Found typed={query} /> : <>
      <section className="card profile"><Face /><div><strong>{name || t("No name")}</strong><p>{email}</p></div></section>
      <Favourites always />
      <div className="menu">{GROUPS.map((group) => <Group key={group[0]} group={group} />)}</div>
      <button type="button" className="sign-out" onClick={() => setLeaving(true)}><Emoji>🚪</Emoji> {t("Sign out")}</button>
      </>}
      {leaving && <SignOut onClose={() => setLeaving(false)} />}
    </Page>
  );
}

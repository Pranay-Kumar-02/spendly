import { useCallback, useDeferredValue, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useRows } from "../data/index.js";
import { monthOf, showMonth, today } from "../lib/dates.js";
import { rupees, total } from "../lib/money.js";
import { m, useT } from "../i18n/index.js";
import { Emoji, emojiOf } from "../ui/emoji.jsx";
import { openAdd } from "../ui/EntryDialog.jsx";
import { Ledger } from "../ui/Ledger.jsx";
import { Empty, Hero, Page } from "../ui/Page.jsx";
import { Several } from "../ui/Several.jsx";

const TEXT = {
  expenses: { title: m("Expenses"), add: m("Add expense"), search: m("Search expenses"), group: m("Category"), all: m("All categories"), none: m("No expenses yet"), sum: m("Spent") },
  income: { title: m("Income"), add: m("Add income"), search: m("Search income"), group: m("Type"), all: m("All types"), none: m("No income yet"), sum: m("Received") },
};

/** Expenses and income are the same list with other words. */
export default function Entries({ kind }) {
  const t = useT();
  const text = TEXT[kind];
  const rows = useRows(kind);
  const field = kind === "expenses" ? "category" : "type";
  const [month, setMonth] = useState(monthOf(today()));
  const [group, setGroup] = useState("");
  const [order, setOrder] = useState("new");
  const [typed, setTyped] = useState("");
  const query = useDeferredValue(typed.trim().toLowerCase());

  const months = useMemo(() => [...new Set([monthOf(today()), ...rows.filter((r) => r.date).map((r) => monthOf(r.date))])].sort().reverse(), [rows]);
  const groups = useMemo(() => [...new Set(rows.map((r) => r[field]).filter(Boolean))].sort(), [rows, field]);
  const found = useMemo(() => {
    const list = rows.filter((r) => (!month || (r.date && monthOf(r.date) === month)) && (!group || r[field] === group) &&
      (!query || `${r.description || ""} ${r[field] || ""} ${t(r[field] || "")} ${r.amount}`.toLowerCase().includes(query)));
    return order === "new" ? list : order === "old" ? list.reverse() : list.sort((a, b) => b.amount - a.amount);
  }, [rows, month, group, query, order, field, t]);

  // While entries are ticked, only those that can be seen in the list count, so nothing hidden is changed.
  const [picked, setPicked] = useState(null);
  const turn = useCallback((id) => setPicked((old) => { const next = new Set(old); if (!next.delete(id)) next.add(id); return next; }), []);
  const chosen = picked ? found.filter((r) => picked.has(r.id)) : [];
  const sum = [t(text.sum), rupees(total(found))];
  return (
    <Page title={t(text.title)} hero={rows.length > 0 && <div aria-live="polite"><Hero label={sum[0]} value={sum[1]}><p>{t("Entries: {count}", { count: found.length })}</p></Hero></div>}
      actions={kind === "income" && <button type="button" className="button main-action" onClick={() => openAdd(kind)}><Emoji>➕</Emoji>{t(text.add)}</button>}>
      <nav className="segment" aria-label={t("Kind of entry")}><Link to="/expenses" replace aria-current={kind === "expenses" ? "page" : undefined}>{t("Expenses")}</Link><Link to="/income" replace aria-current={kind === "income" ? "page" : undefined}>{t("Income")}</Link></nav>
      {rows.length === 0 ? <Empty icon={kind === "income" ? "💰" : "😊"} title={t(text.none)} action={<><button type="button" className="button main-action" onClick={() => openAdd(kind)}>{t(text.add)}</button> <Link className="button" to="/import">{t("Import")}</Link></>}>{t("Add one by hand, or bring in a bank statement.")}</Empty> : (
        <>
          <div className="find">
            <input className="input" type="search" placeholder={t(text.search)} aria-label={t(text.search)} value={typed} onChange={(e) => setTyped(e.target.value)} />
            {kind === "expenses" && <button type="button" className="button main-action" onClick={() => openAdd(kind)} aria-label={t(text.add)}><Emoji>➕</Emoji>{t("Add")}</button>}
          </div>
          <div className="filters">
            <select className="input" aria-label={t("Order")} value={order} onChange={(e) => setOrder(e.target.value)}><option value="new">{t("Newest first")}</option><option value="old">{t("Oldest first")}</option><option value="big">{t("Largest first")}</option></select>
            <select className="input" aria-label={t("Month")} value={month} onChange={(e) => setMonth(e.target.value)}><option value="">{t("All months")}</option>{months.map((x) => <option key={x} value={x}>{showMonth(x, t.locale)}</option>)}</select>
          </div>
          <div className="choices row-of" role="group" aria-label={t(text.group)}>{["", ...groups].map((x) => <button key={x} type="button" aria-pressed={group === x} onClick={() => setGroup(x)}>{x ? <><Emoji>{emojiOf(x)}</Emoji>&nbsp;{t(x)}</> : t(text.all)}</button>)}</div>
          {picked ? <Several kind={kind} chosen={chosen} all={chosen.length === found.length} onAll={(all) => setPicked(new Set(all ? found.map((r) => r.id) : []))} onDone={() => setPicked(null)} />
            : found.length > 1 && <p className="select-line"><button type="button" className="button small" onClick={() => setPicked(new Set())}><Emoji>☑️</Emoji>&nbsp;{t("Select several")}</button></p>}
          {found.length ? <Ledger key={`${month}${group}${order}${query}`} rows={found} kind={kind} onPick={picked ? turn : undefined} picked={picked} />
            : <Empty icon="🔍" title={t("Nothing matches")} action={<button type="button" className="button" onClick={() => { setTyped(""); setGroup(""); setMonth(""); }}>{t("Show everything")}</button>}>{t("Try another month or a shorter search.")}</Empty>}
          <p className="note" style={{ textAlign: "center", marginTop: "1rem" }}><Link to="/import">{t("Import a statement")}</Link></p>
        </>
      )}
    </Page>
  );
}

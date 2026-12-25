import { useDeferredValue, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useRows } from "../data/index.js";
import { monthOf, showMonth, today } from "../lib/dates.js";
import { rupees, total } from "../lib/money.js";
import { m, useT } from "../i18n/index.js";
import { openAdd } from "../ui/EntryDialog.jsx";
import { Icon } from "../ui/icons.jsx";
import { Ledger } from "../ui/Ledger.jsx";
import { Empty, Page } from "../ui/Page.jsx";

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

  return (
    <Page back={false} title={t(text.title)} actions={<><Link className="button" to="/import"><Icon name="import" />{t("Import")}</Link><button type="button" className="button main-action" onClick={() => openAdd(kind)}><Icon name="plus" />{t(text.add)}</button></>}>
      <nav className="segment only-narrow" aria-label={t("Kind of entry")}><Link to="/expenses" replace aria-current={kind === "expenses" ? "page" : undefined}>{t("Expenses")}</Link><Link to="/income" replace aria-current={kind === "income" ? "page" : undefined}>{t("Income")}</Link></nav>
      {rows.length === 0 ? <Empty title={t(text.none)} action={<button type="button" className="button" onClick={() => openAdd(kind)}>{t(text.add)}</button>}>{t("Add one by hand, or bring in a bank statement.")}</Empty> : (
        <>
          <div className="filters">
            <input className="input" type="search" placeholder={t(text.search)} aria-label={t(text.search)} value={typed} onChange={(e) => setTyped(e.target.value)} />
            <select className="input" aria-label={t("Month")} value={month} onChange={(e) => setMonth(e.target.value)}><option value="">{t("All months")}</option>{months.map((x) => <option key={x} value={x}>{showMonth(x, t.locale)}</option>)}</select>
            <select className="input" aria-label={t(text.group)} value={group} onChange={(e) => setGroup(e.target.value)}><option value="">{t(text.all)}</option>{groups.map((x) => <option key={x} value={x}>{t(x)}</option>)}</select>
            <select className="input" aria-label={t("Order")} value={order} onChange={(e) => setOrder(e.target.value)}><option value="new">{t("Newest first")}</option><option value="old">{t("Oldest first")}</option><option value="big">{t("Largest first")}</option></select>
          </div>
          <p className="list-sum" aria-live="polite"><span>{t(text.sum)}</span> <strong className="num">{rupees(total(found))}</strong> <span className="soft">{t("Entries: {count}", { count: found.length })}</span></p>
          {found.length ? <Ledger key={`${month}${group}${order}${query}`} rows={found} kind={kind} byDay={order !== "big"} />
            : <Empty title={t("Nothing matches")} action={<button type="button" className="button" onClick={() => { setTyped(""); setGroup(""); setMonth(""); }}>{t("Show everything")}</button>}>{t("Try another month or a shorter search.")}</Empty>}
        </>
      )}
    </Page>
  );
}

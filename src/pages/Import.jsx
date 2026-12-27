import { useState } from "react";
import { Link } from "react-router-dom";
import { actions, useData } from "../data/index.js";
import { showDay } from "../lib/dates.js";
import { rupees, total } from "../lib/money.js";
import { CATEGORIES, INCOME_TYPES } from "../lib/summary.js";
import { readStatement } from "../lib/statement.js";
import { useT } from "../i18n/index.js";
import { emojiOf } from "../ui/emoji.jsx";
import { Page, Section } from "../ui/Page.jsx";
import { say } from "../ui/say.js";
import { toast } from "../ui/toast.jsx";

const STEP = 100;
export default function Import() {
  const t = useT();
  const rows = useData((s) => s.rows);
  const [list, setList] = useState(null);
  const [info, setInfo] = useState(null);
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  const [shown, setShown] = useState(STEP);

  const open = async (event) => {
    const file = event.target.files[0];
    event.target.value = "";
    if (!file) return;
    setProblem("");
    setList(null);
    if (file.size > 5e6) { setProblem(t("This file is larger than 5 MB. Choose a shorter period.")); return; }
    const text = await file.text();
    if (["%PDF", "PK\u0003\u0004"].some((start) => text.startsWith(start)) || text.includes("\u0000")) { setProblem(t("This is not a CSV file. In your bank's website, choose CSV when you download the statement.")); return; }
    const { entries, skipped, problem: wrong } = readStatement(text, rows);
    if (wrong) { setProblem(wrong === "columns" ? t("No columns for the date and the amount were found in this file.") : t("No payments were found in this file.")); return; }
    setList(entries.map((e, id) => ({ ...e, id, on: !e.duplicate })));
    setInfo({ name: file.name, skipped, double: entries.filter((e) => e.duplicate).length });
    setShown(STEP);
  };
  const change = (id, value) => setList((all) => all.map((e) => (e.id === id ? { ...e, ...value } : e)));
  const chosen = list?.filter((e) => e.on) || [];
  const save = async () => {
    setBusy(true);
    setProblem("");
    const done = new Set();
    try {
      for (const kind of ["expenses", "income"]) {
        const part = chosen.filter((e) => e.kind === kind);
        if (!part.length) continue;
        await actions.addMany(kind, part.map(({ date, amount, description, category, type }) => (kind === "expenses" ? { date, amount, description, category } : { date, amount, description, type })));
        part.forEach((e) => done.add(e.id));
      }
      toast(t("Entries added: {count}", { count: done.size }));
      setList(null);
    } catch (error) {
      setProblem(say(error));
      setList((all) => all.filter((e) => !done.has(e.id))); // what is already stored must not be sent again
    }
    setBusy(false);
  };
  return (
    <Page title={t("Import a statement")} note={t("Choose a CSV statement from your bank. It is read on your device; only the entries you tick are saved.")}>
      <label className="button main-action file" style={{ width: "100%", marginBottom: 16 }}><span aria-hidden="true">📥</span>{list ? t("Choose another file") : t("Choose a CSV file")}<input type="file" className="sr" accept=".csv,.txt,text/csv,text/plain" onChange={open} /></label>
      {problem && <p className="form-error" role="alert" style={{ marginTop: "1rem" }}>{problem}</p>}
      {!list && <p className="card soft small">{t("Most banks offer CSV next to PDF when you download a statement. Dates like 05/12/2026 are read as 5 December.")}</p>}
      {list && <Section title={info.name} side={<span className="soft small">{[info.double > 0 && t("Already recorded, not ticked: {count}", { count: info.double }), info.skipped > 0 && t("Lines that are not payments: {count}", { count: info.skipped })].filter(Boolean).join(". ")}</span>}>
        <div className="table-wrap"><table className="import"><thead><tr><th><input type="checkbox" aria-label={t("Tick all")} checked={chosen.length === list.length} onChange={(e) => setList(list.map((x) => ({ ...x, on: e.target.checked })))} /></th><th>{t("Date")}</th><th>{t("Note")}</th><th>{t("Category")}</th><th className="num">{t("Amount")}</th></tr></thead>
          <tbody>{list.slice(0, shown).map((e) => <tr key={e.id} className={e.on ? "" : "off"}>
            <td><input type="checkbox" checked={e.on} aria-label={`${e.description || t("Entry")} ${rupees(e.amount)}`} onChange={(x) => change(e.id, { on: x.target.checked })} /></td>
            <td className="num" style={{ textAlign: "start" }}>{showDay(e.date, t.locale)}</td><td className="note">{e.description}{e.duplicate && <small className="warn"> {t("Already recorded")}</small>}</td>
            <td><select className="input" aria-label={t("Category")} value={e.category || e.type} onChange={(x) => change(e.id, { [e.kind === "expenses" ? "category" : "type"]: x.target.value })}>{(e.kind === "expenses" ? CATEGORIES : INCOME_TYPES).map((c) => <option key={c} value={c}>{emojiOf(c)} {t(c)}</option>)}</select></td>
            <td className={`num ${e.kind === "income" ? "good" : ""}`}>{e.kind === "income" ? "+" : "−"}{rupees(e.amount)}</td></tr>)}</tbody></table></div>
        {list.length > shown && <p style={{ marginTop: "1rem" }}><button type="button" className="button" onClick={() => setShown(shown + STEP)}>{t("Show {count} more", { count: Math.min(STEP, list.length - shown) })}</button></p>}
        <div className="save-bar" style={{ alignItems: "center", flexWrap: "wrap" }}><button type="button" className="button main-action" disabled={busy || !chosen.length} onClick={save}>{busy ? t("Saving…") : t("Add {count} entries", { count: chosen.length })}</button><span className="soft num">{t("Money in")} {rupees(total(chosen.filter((e) => e.kind === "income")))}{t.comma}{t("Money out")} {rupees(total(chosen.filter((e) => e.kind === "expenses")))}</span></div>
      </Section>}
      <p className="soft small" style={{ marginTop: "2rem" }}><Link to="/expenses">{t("Back to expenses")}</Link></p>
    </Page>
  );
}

import { useState } from "react";
import { Link } from "react-router-dom";
import { actions, store, useData } from "../data/index.js";
import { showDay } from "../lib/dates.js";
import { rupees, total } from "../lib/money.js";
import { INCOME_TYPES } from "../lib/summary.js";
import { readRows, readStatement } from "../lib/statement.js";
import { loadAi } from "../ai/load.js";
import { m, useT } from "../i18n/index.js";
import { useCategories } from "../ui/category.js";
import { emojiOf } from "../ui/emoji.jsx";
import { Form } from "../ui/Form.jsx";
import { Page, Section } from "../ui/Page.jsx";
import { say } from "../ui/say.js";
import { toast } from "../ui/toast.jsx";

const STEP = 100;
const startsWith = (bytes, text) => [...text].every((c, i) => bytes[i] === c.charCodeAt(0));
const LOCK = [{ name: "password", label: m("Password of the file"), type: "secret", required: true, focus: true, complete: "off", max: 100, hint: m("The email from your bank says what it is, often a part of your name and birth date. It opens the file on this device and is not kept.") }];
const pdfText = (t, error) => (error.kind === "broken" ? t("This PDF could not be read. Download the statement again, or choose CSV.") : error.kind === "missing" ? t("The PDF reader could not be loaded. Connect to the internet and try again.") : say(error));
async function readPdfRows(data, password) {
  const [{ readPdf }, { tableOf }] = await Promise.all([import("../lib/pdf.js"), import("../lib/table.js")]);
  const pages = await readPdf(data, password);
  return { picture: !pages.some((p) => p.length), rows: tableOf(pages) };
}

export default function Import() {
  const t = useT();
  const rows = useData((s) => s.rows);
  const categories = useCategories();
  const [list, setList] = useState(null);
  const [info, setInfo] = useState(null);
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  const [shown, setShown] = useState(STEP);
  const [locked, setLocked] = useState(null);

  const open = async (event) => {
    const file = event.target.files[0];
    event.target.value = "";
    if (!file) return;
    setProblem("");
    setList(null);
    setLocked(null);
    if (file.size > 15e6) { setProblem(t("This file is larger than 15 MB. Choose a shorter period.")); return; }
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (startsWith(bytes, "%PDF")) {
      setBusy(true);
      try { await openPdf(file.name, bytes); } catch (error) { if (error.kind === "locked") setLocked({ name: file.name, bytes }); else setProblem(pdfText(t, error)); }
      setBusy(false);
      return;
    }
    const text = new TextDecoder().decode(bytes);
    if (text.startsWith("PK\u0003\u0004") || text.includes("\u0000") || text.includes("\uFFFD\uFFFD")) { setProblem(t("This is neither a PDF nor a CSV file. Choose one of them when you download the statement from your bank.")); return; }
    await show(file.name, readStatement(text, rows));
  };
  // The reader takes the bytes away with it, so it gets a copy: a wrong password can be typed again.
  const openPdf = async (name, bytes, password) => {
    const { picture, rows: found } = await readPdfRows(bytes.slice(), password);
    setLocked(null);
    if (picture) setProblem(t("This PDF holds only pictures of pages. Choose one that was downloaded from your bank, not scanned."));
    else await show(name, found ? readRows(found, rows) : { problem: "columns" });
  };
  const show = async (name, { entries, skipped, checked, odd, problem: wrong }) => {
    if (wrong) { setProblem(wrong === "columns" ? t("No columns for the date and the amount were found in this file.") : t("No payments were found in this file.")); return; }
    let sorted = entries;
    try { const ai = await loadAi(); sorted = ai.understandLines(entries, { sort: ai.sort, lesson: ai.learn({ ...rows, limits: store.get().budget.limits }) }); } catch { /* the simple categories do as well */ }
    setList(sorted.map((e, id) => ({ ...e, id, on: !e.duplicate && !e.moved && !e.odd })));
    setInfo({ name, skipped, checked, odd, double: entries.filter((e) => e.duplicate).length });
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
    <Page title={t("Import a statement")} note={t("Choose the PDF or CSV statement from your bank, card or payment app. It is read on your device; only the entries you tick are saved.")}>
      <label className="button main-action file" style={{ width: "100%", marginBottom: 16 }}><span aria-hidden="true">📥</span>{list || locked ? t("Choose another file") : t("Choose a file")}<input type="file" className="sr" accept=".pdf,.csv,.txt,application/pdf,text/csv,text/plain" disabled={busy} onChange={open} /></label>
      {problem && <p className="form-error" role="alert" style={{ marginTop: "1rem" }}>{problem}</p>}
      {busy && !list && !locked && <p className="soft" role="status">{t("Reading the statement…")}</p>}
      {locked && <Section icon="🔒" title={locked.name}><Form fields={LOCK} waiting submit={t("Open")} intro={t("This file is protected with a password.")} onSave={async ({ password }) => {
        try { await openPdf(locked.name, locked.bytes, password); } catch (error) { throw Object.assign(new Error("open"), { shown: error.kind === "wrong" ? t("This password does not open the file.") : pdfText(t, error) }); }
      }} /></Section>}
      {!list && !locked && <p className="card soft small">{t("A PDF that asks for a password works too. Dates like 05/12/2026 are read as 5 December.")}</p>}
      {list && <Section title={info.name} side={<span className="soft small">{[info.double > 0 && t("Already recorded, not ticked: {count}", { count: info.double }), info.skipped > 0 && t("Lines that are not payments: {count}", { count: info.skipped })].filter(Boolean).join(". ")}</span>}>
        {info.checked && <p className={info.odd ? "notice" : "soft small"} style={info.odd ? undefined : { marginBottom: 12 }}>{info.odd ? t("Amounts that do not fit the balance in the statement: {count}. They are not ticked. Compare them with the file.", { count: info.odd }) : <><span aria-hidden="true">✅ </span>{t("Every amount fits the balance in the statement.")}</>}</p>}
        <div className="table-wrap"><table className="import"><thead><tr><th><input type="checkbox" aria-label={t("Tick all")} checked={chosen.length === list.length} onChange={(e) => setList(list.map((x) => ({ ...x, on: e.target.checked })))} /></th><th>{t("Date")}</th><th>{t("Note")}</th><th>{t("Category")}</th><th className="num">{t("Amount")}</th></tr></thead>
          <tbody>{list.slice(0, shown).map((e) => <tr key={e.id} className={e.on ? "" : "off"}>
            <td><input type="checkbox" checked={e.on} aria-label={`${e.description || t("Entry")} ${rupees(e.amount)}`} onChange={(x) => change(e.id, { on: x.target.checked })} /></td>
            <td className="num" style={{ textAlign: "start" }}>{showDay(e.date, t.locale)}</td><td className="note">{e.description}{(e.duplicate || e.odd || e.moved) && <small className="warn"> {e.duplicate ? t("Already recorded") : e.odd ? t("Check this amount") : t("Card bill or own transfer, not spending")}</small>}</td>
            <td><select className="input" aria-label={t("Category")} value={e.category || e.type} onChange={(x) => change(e.id, { [e.kind === "expenses" ? "category" : "type"]: x.target.value })}>{(e.kind === "expenses" ? categories : INCOME_TYPES).map((c) => <option key={c} value={c}>{emojiOf(c)} {t(c)}</option>)}</select></td>
            <td className={`num ${e.kind === "income" ? "good" : ""}`}>{e.kind === "income" ? "+" : "−"}{rupees(e.amount)}</td></tr>)}</tbody></table></div>
        {list.length > shown && <p style={{ marginTop: "1rem" }}><button type="button" className="button" onClick={() => setShown(shown + STEP)}>{t("Show {count} more", { count: Math.min(STEP, list.length - shown) })}</button></p>}
        <div className="save-bar" style={{ alignItems: "center", flexWrap: "wrap" }}><button type="button" className="button main-action" disabled={busy || !chosen.length} onClick={save}>{busy ? t("Saving…") : t("Add {count} entries", { count: chosen.length })}</button><span className="soft">{t("Money in")} <bdi className="num">{rupees(total(chosen.filter((e) => e.kind === "income")))}</bdi>{t.comma}{t("Money out")} <bdi className="num">{rupees(total(chosen.filter((e) => e.kind === "expenses")))}</bdi></span></div>
      </Section>}
      <p className="soft small" style={{ marginTop: "2rem" }}><Link to="/expenses">{t("Back to expenses")}</Link></p>
    </Page>
  );
}

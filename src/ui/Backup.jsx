// Everything in one file that the person keeps, and the way back. Both work on the device.
import { useRef, useState } from "react";
import { TABLES } from "../data/api.js";
import { actions, store, useKept } from "../data/index.js";
import { makeBackup, missing, readBackup } from "../lib/backup.js";
import { dayOf, showDay, today } from "../lib/dates.js";
import { saveFile } from "../lib/files.js";
import { m, useT } from "../i18n/index.js";
import { Dialog } from "./Dialog.jsx";
import { Emoji } from "./emoji.jsx";
import { Figures } from "./Page.jsx";
import { say } from "./say.js";
import { toast } from "./toast.jsx";

const NAMES = {
  expenses: m("Expenses"), income: m("Income"), goals: m("Goals"), bills: m("Bills"), creditcards: m("Credit cards"), subscriptions: m("Subscriptions"), emergency: m("Emergency fund"), networth: m("Net worth"), shares: m("Split bills"),
  accounts: m("My accounts"), trips: m("Trips and events"), helpers: m("Milk, maid and more"), vehicles: m("Vehicles and fuel"), renewals: m("Renewals and warranties"), shopping: m("Shopping list"), wishes: m("Wish list"),
};

/** What the file holds, before anything is written. */
function Restore({ file, found, onClose }) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const go = async () => {
    setBusy(true);
    setProblem("");
    try {
      const skipped = await actions.restore(found);
      const count = found.count - skipped.reduce((n, x) => n + found.rows[x].length, 0);
      toast(skipped.length ? t("Restored: {count}. Not possible yet: {names}", { count, names: skipped.map((x) => t(NAMES[x])).join(t.comma) }) : t("Restored: {count}", { count }));
      onClose();
    } catch (error) { setProblem(say(error)); setBusy(false); }
  };
  const nothing = !found.count && !found.budget;
  return (
    <Dialog title={t("Restore a backup")} onClose={onClose}>
      <div className="form">
        {file.made && <p>{t("Backup from {date}", { date: showDay(dayOf(file.made), t.locale) })}</p>}
        {nothing ? <p>{t("Everything in this file is already here.")}</p> : <>
          <p className="soft small">{t("Only what is missing is added. Nothing that is here is changed or deleted.")}</p>
          <Figures items={[...Object.entries(found.rows).map(([name, list]) => [t(NAMES[name]), String(list.length)]), found.budget && [t("Budget"), "✓"]]} />
        </>}
        {!nothing && found.there > 0 && <p className="soft small">{t("Already here: {count}", { count: found.there })}</p>}
        {file.broken > 0 && <p className="warn small">{t("Could not be read: {count}", { count: file.broken })}</p>}
        {problem && <p className="form-error" role="alert">{problem}</p>}
        <div className="ends"><button type="button" className="button quiet" onClick={onClose}>{nothing ? t("Close") : t("Cancel")}</button>{!nothing && <button type="button" className="button main-action" disabled={busy} onClick={go}>{busy ? t("One moment…") : t("Restore")}</button>}</div>
      </div>
    </Dialog>
  );
}

export function Backup() {
  const t = useT();
  const [last, setLast] = useKept("backup", null);
  const [open, setOpen] = useState(null);
  const [problem, setProblem] = useState("");
  const input = useRef(null);
  const save = async () => {
    setProblem("");
    try {
      await saveFile(`spendly-backup-${today()}.json`, new Blob([makeBackup(store.get(), __VERSION__)], { type: "application/json" }));
      setLast(today());
    } catch (error) { setProblem(say(error)); }
  };
  const read = async (event) => {
    const file = event.target.files[0];
    event.target.value = "";
    if (!file) return;
    setProblem("");
    try {
      const backup = file.size > 5e7 ? { problem: "other" } : readBackup(await file.text(), TABLES);
      if (backup.problem) setProblem(backup.problem === "newer" ? t("A newer version of Spendly made this file. Update Spendly first.") : t("This is not a Spendly backup. Choose the file whose name starts with spendly-backup."));
      else setOpen({ file: backup, found: await missing(backup, store.get()) });
    } catch (error) { setProblem(say(error)); }
  };
  return (
    <>
      <div className="setting" style={{ marginTop: 12 }}><div>{t("Backup")}<small>{last ? t("Last saved on this device: {date}", { date: showDay(last, t.locale) }) : t("All you entered, in one file that you keep. Anyone who has the file can read it.")}</small></div><button type="button" className="button" onClick={save}><Emoji>💾</Emoji>{t("Save a backup")}</button></div>
      <div className="setting" style={{ marginBottom: 16 }}><div>{t("Restore a backup")}<small>{t("Adds what is missing here, also in a new account.")}</small></div><button type="button" className="button" onClick={() => input.current.click()}><Emoji>📂</Emoji>{t("Choose a file")}</button><input ref={input} type="file" className="sr" tabIndex={-1} aria-label={t("Restore a backup")} accept=".json,application/json" onChange={read} /></div>
      {problem && <p className="form-error" role="alert" style={{ marginBottom: 16 }}>{problem}</p>}
      {open && <Restore {...open} onClose={() => setOpen(null)} />}
    </>
  );
}

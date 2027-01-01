// Payments that the Android app has caught from notifications: the list on Home and the switch in Settings.
import { useState } from "react";
import { caught, useCaught } from "../data/caught.js";
import { actions, useRows } from "../data/index.js";
import { m, useT } from "../i18n/index.js";
import { accountFor } from "../lib/accounts.js";
import { Dialog } from "./Dialog.jsx";
import { Section, Switch } from "./Page.jsx";
import { Line } from "./Talk.jsx";
import { say } from "./say.js";
import { toast } from "./toast.jsx";

/** What still needs a look. Nothing is shown when there is nothing to do. */
export function Caught() {
  const t = useT();
  const { ask } = useCaught();
  const accounts = useRows("accounts");
  const [busy, setBusy] = useState(false);
  if (!ask.length) return null;
  const chosen = ask.filter((e) => !e.off);
  const save = async () => {
    setBusy(true);
    try {
      const { stored = [], failed = [], problem, settled = 0 } = (await caught().save()) || {};
      if (settled) toast(t("Shared bills settled: {count}", { count: settled }));
      const undo = async () => { for (const { table, id } of stored) await actions.remove(table, { id }); };
      if (stored.length) toast(t("Entries added: {count}", { count: stored.length }), { undo: () => undo().catch((error) => toast(say(error))) });
      if (failed.length) toast(say(problem));
    } catch (error) { toast(say(error)); }
    setBusy(false);
  };
  return (
    <Section icon="📲" title={t("From your notifications")} side={<span className="badge theme num">{ask.length}</span>}>
      <p className="soft small">{t("Check these payments before they are added.")}</p>
      <ul className="lines told-list">{ask.map((e) => <Line key={e.id} entry={e} account={accountFor(accounts, e.tails)} change={(value) => caught().change(e.id, value)} />)}</ul>
      <div className="save-bar">
        {chosen.length > 0 && <button type="button" className="button main-action" disabled={busy} onClick={save}>{busy ? t("Saving…") : chosen.length === 1 ? t("Add 1 entry") : t("Add {count} entries", { count: chosen.length })}</button>}
        <button type="button" className="button" disabled={busy} onClick={() => caught().drop()}>{t("Dismiss all")}</button>
      </div>
    </Section>
  );
}

// Since Android 15: other apps get a placeholder instead of a notification that has a code in it.
const HIDDEN = m("Android can hide a payment message when a one-time code comes with it. If a payment is missing, add it yourself or share the message with Spendly.");

/** Only shown in the edition of the app that can do it. */
export function CaughtSettings() {
  const t = useT();
  const { available, allowed, on, auto } = useCaught();
  const [ask, setAsk] = useState(false);
  if (!available) return null;
  const run = (job) => Promise.resolve(job).catch((error) => toast(say(error)));
  const start = async () => { setAsk(false); await run(caught().turn(true)); if (!allowed) await run(caught().open()); };
  return (
    <Section icon="📲" title={t("Payments from notifications")}>
      <Switch icon="📲" label={t("Read payment notifications")} hint={t("From your SMS app, bank and UPI apps. Read on this phone.")} on={on} onChange={(e) => { if (e.target.checked) setAsk(true); else run(caught().turn(false)); }} />
      {on && <Switch icon="⚡" label={t("Add clear payments by itself")} hint={t("Anything doubtful waits on Home until you check it.")} on={auto} onChange={(e) => run(caught().setAuto(e.target.checked))} />}
      {on && <p className="soft small" style={{ marginTop: 12 }}>{t(HIDDEN)}</p>}
      {on && !allowed && <div className="notice" style={{ marginTop: 12 }}>
        <span><strong>{t("Your phone does not allow it yet.")}</strong> {t("Switch on Spendly in the list that opens. If it is grey, open the phone's settings, Apps, Spendly, tap the three dots and choose “Allow restricted settings”.")}</span>
        <button type="button" className="button" onClick={() => run(caught().open())}>{t("Open the phone's settings")}</button>
      </div>}
      {ask && <Dialog title={t("Read payment notifications")} onClose={() => setAsk(false)}>
        <div className="form">
          <ul className="points">
            <li>{t("Spendly reads the notifications of your SMS app and of known bank and UPI apps, to find money that went out or came in.")}</li>
            <li>{t("Codes, chats and all other apps are left out.")}</li>
            <li>{t("The text stays on this phone. Only the entry is saved in your account.")}</li>
            <li>{t("Banks word their messages differently, so some payments will be missed. Compare with your bank now and then.")}</li>
            <li>{t(HIDDEN)}</li>
            <li>{t("You can switch it off here at any time. Signing out switches it off too.")}</li>
          </ul>
          <div className="ends"><button type="button" className="button quiet" onClick={() => setAsk(false)}>{t("Cancel")}</button><button type="button" className="button main-action" onClick={start}>{t("Switch on")}</button></div>
        </div>
      </Dialog>}
    </Section>
  );
}

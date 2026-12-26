import { useEffect, useState } from "react";
import { flushSync } from "react-dom";
import { Link, useNavigate } from "react-router-dom";
import { actions, client, useData } from "../data/index.js";
import { hasPin, removePin, setPin } from "../lib/pin.js";
import { MODES, THEMES, applyLook, savedLook, shade, useLook } from "../look.js";
import { LANGUAGES, covered, m, nameOf, useT } from "../i18n/index.js";
import { API, BACK } from "../server.js";
import { Confirm } from "../ui/Dialog.jsx";
import { Engraving } from "../ui/Engraving.jsx";
import { FormDialog } from "../ui/Form.jsx";
import { Icon } from "../ui/icons.jsx";
import { Page, Section } from "../ui/Page.jsx";
import { reveal } from "../ui/motion.js";
import { say } from "../ui/say.js";
import { toast } from "../ui/toast.jsx";
import { authText } from "./Login.jsx";

/** Makes the photo small enough to load with the settings: a square of 192 pixels. */
async function smallPhoto(file) {
  const picture = await createImageBitmap(file);
  const side = Math.min(picture.width, picture.height);
  const canvas = Object.assign(document.createElement("canvas"), { width: 192, height: 192 });
  canvas.getContext("2d").drawImage(picture, (picture.width - side) / 2, (picture.height - side) / 2, side, side, 0, 0, 192, 192);
  picture.close();
  return canvas.toDataURL("image/jpeg", 0.85);
}
const Switch = ({ label, hint, on, onChange }) => <label className="switch"><span>{label}{hint && <small className="soft" style={{ display: "block" }}>{hint}</small>}</span><input type="checkbox" role="switch" checked={on} onChange={(e) => onChange(e.target.checked)} /></label>;

function Status() {
  const t = useT();
  const [state, setState] = useState(null);
  useEffect(() => {
    const stop = new AbortController();
    fetch(API("/health"), { signal: stop.signal }).then((r) => r.json()).then(setState).catch(() => { if (!stop.signal.aborted) setState({}); });
    return () => stop.abort();
  }, []);
  const word = (ok, yes, no) => (state === null ? t("Checking…") : ok === undefined ? t("Not known") : ok ? yes : no);
  return <dl className="pairs"><div><dt>{t("Database")}</dt><dd>{word(state?.database, t("Answers"), t("Does not answer"))}</dd></div><div><dt>{t("Version")}</dt><dd>{__VERSION__}</dd></div></dl>;
}

export default function Settings() {
  const t = useT();
  const go = useNavigate();
  const settings = useData((s) => s.settings);
  const user = useData((s) => s.user);
  const look = useLook();
  const [open, setOpen] = useState(null);
  const [locked, setLocked] = useState(hasPin);
  const name = settings.display_name || user?.user_metadata?.display_name || "";
  const save = async (change, text) => { try { await actions.saveSettings(change); if (text) toast(text); } catch (error) { toast(say(error)); } };
  // The new look opens from the choice that was touched.
  const wear = (change) => (event) => {
    const { left, top, width, height } = event.currentTarget.parentElement.getBoundingClientRect();
    reveal(() => flushSync(() => applyLook(change)), left + width / 2, top + height / 2);
    save(savedLook({ ...look, ...change }));
  };
  const close = () => setOpen(null);
  const photo = async (event) => {
    const file = event.target.files[0];
    event.target.value = "";
    if (!file) return;
    let small;
    try { small = await smallPhoto(file); } catch { toast(t("This picture could not be read. Choose a JPG or PNG.")); return; }
    save({ profile_pic: small }, t("Photo saved"));
  };
  /** The server does not ask for the old password, so it is checked here first by signing in with it. */
  const confirmPassword = async (password) => {
    const { error } = await client.auth.signInWithPassword({ email: user.email, password });
    if (error) throw Object.assign(new Error("check"), { shown: error.code === "invalid_credentials" ? t("The current password is wrong.") : authText(t, error) });
  };
  const change = async (values, text) => { const { error } = await client.auth.updateUser(values, { emailRedirectTo: `${BACK()}/settings` }); if (error) throw Object.assign(new Error("change"), { shown: authText(t, error) }); toast(text); };

  return (
    <Page narrow title={t("Settings")}>
      <Section title={t("Profile")}>
        <div className="profile">
          {settings.profile_pic ? <img src={settings.profile_pic} alt="" width="72" height="72" /> : <span aria-hidden="true">{(name || user?.email || "?")[0].toUpperCase()}</span>}
          <div><strong>{name || t("No name")}</strong><p className="soft">{user?.email}</p></div>
        </div>
        <div className="row-actions"><button type="button" className="button" onClick={() => setOpen("name")}>{t("Change name")}</button><label className="button file">{t("Choose a photo")}<input type="file" className="sr" accept="image/*" onChange={photo} /></label>{settings.profile_pic && <button type="button" className="button quiet" onClick={() => save({ profile_pic: null }, t("Photo removed"))}>{t("Remove photo")}</button>}<button type="button" className="button" onClick={() => setOpen("email")}>{t("Change email")}</button><button type="button" className="button" onClick={() => setOpen("password")}>{t("Change password")}</button></div>
      </Section>
      <Section title={t("Look")}>
        <fieldset className="choices"><legend>{t("Background")}</legend>{MODES.map(([id, name]) => <label key={id}><input type="radio" name="mode" checked={look.mode === id} onChange={wear({ mode: id })} />{t(name)}</label>)}</fieldset>
        <fieldset className="notes"><legend>{t("Theme, from a banknote")}</legend>{THEMES.map(([id, note, place]) => <label key={id}><input type="radio" name="accent" checked={look.accent === id} onChange={wear({ accent: id })} /><i data-accent={id} data-look={shade(look.mode)}><Engraving theme={id} /></i><span>{t(place)} <small className="soft num">{note}</small></span></label>)}</fieldset>
      </Section>
      <Section title={t("Language")}>
        <select className="input" aria-label={t("Language")} value={look.language} onChange={(e) => { applyLook({ language: e.target.value }); save({ language: e.target.value }); }}>{LANGUAGES.map(([code, label]) => <option key={code} value={code}>{label}{covered(code) < 100 ? ` (${covered(code)}%)` : ""}</option>)}</select>
        {covered(look.language) < 100 && <p className="soft small" style={{ marginTop: "0.5rem" }}>{t("{percent}% of the app is translated into {language}. The rest is in English.", { percent: covered(look.language), language: nameOf(look.language) })}</p>}
      </Section>
      <Section title={t("Alerts")}>
        <Switch label={t("Budget")} hint={t("At 80% of the budget or of a category limit")} on={settings.budget_alerts !== false} onChange={(on) => save({ budget_alerts: on })} />
        <Switch label={t("Bills, cards and subscriptions")} hint={t("Three days before they are due")} on={settings.bill_reminders !== false} onChange={(on) => save({ bill_reminders: on })} />
      </Section>
      <Section title={t("Privacy")}>
        <Switch label={t("PIN lock")} hint={t("Asks for a PIN on this device when Spendly opens, and after a minute away. It does not encrypt your data.")} on={locked} onChange={(on) => { if (on) setOpen("pin"); else { removePin(); setLocked(false); toast(t("PIN removed")); } }} />
        <p style={{ marginTop: "0.75rem" }}><Link to="/privacy">{t("What Spendly knows about you")}</Link></p>
      </Section>
      <Section title={t("Your data")}>
        <div className="row-actions"><Link className="button" to="/import">{t("Import a statement")}</Link><Link className="button" to="/reports">{t("Export from Reports")}</Link><button type="button" className="button danger" onClick={() => setOpen("clear")}>{t("Delete all entries")}</button><button type="button" className="button danger" onClick={() => setOpen("gone")}>{t("Delete account")}</button></div>
      </Section>
      <Section title={t("About")}><Status /><p style={{ marginTop: "0.75rem" }}><Link to="/developer">{t("About the developer")}</Link></p></Section>
      <p style={{ marginTop: "2rem" }}><button type="button" className="button" onClick={() => setOpen("leave")}><Icon name="exit" />{t("Sign out")}</button></p>

      {open === "name" && <FormDialog title={t("Change name")} submit={t("Save changes")} start={{ name }} fields={[{ name: "name", label: m("Your name"), type: "text", required: true, focus: true, max: 80 }]} onClose={close} onSave={(v) => actions.saveSettings({ display_name: v.name })} />}
      {open === "email" && <SecretDialog title={t("Change email")} fields={[["email", t("New email"), "email"], ["now", t("Current password"), "current-password"]]} onClose={close} onSave={async (v) => { if (!/^\S+@\S+\.\S+$/.test(v.email)) throw Object.assign(new Error("email"), { shown: t("Check the email address.") }); await confirmPassword(v.now); await change({ email: v.email.trim() }, t("Open the link in the email to finish the change.")); }} />}
      {open === "password" && <SecretDialog title={t("Change password")} fields={[["now", t("Current password"), "current-password"], ["next", t("New password"), "new-password"]]} onClose={close} onSave={async (v) => { if (v.next.length < 8) throw Object.assign(new Error("short"), { shown: t("Use at least 8 characters for the password.") }); await confirmPassword(v.now); await change({ password: v.next }, t("Password changed")); }} />}
      {open === "pin" && <SecretDialog title={t("Set a PIN")} fields={[["pin", t("PIN, 4 to 8 digits"), "off", "numeric"], ["again", t("The same PIN again"), "off", "numeric"]]} onClose={close} onSave={async (v) => { if (!/^\d{4,8}$/.test(v.pin)) throw Object.assign(new Error("pin"), { shown: t("Use 4 to 8 digits.") }); if (v.pin !== v.again) throw Object.assign(new Error("pin"), { shown: t("The two PINs are not the same.") }); await setPin(v.pin); setLocked(true); toast(t("PIN set")); }} />}
      {open === "clear" && <Confirm title={t("Delete all entries")} text={t("This deletes all expenses, income, bills, goals, cards, subscriptions, the budget, the emergency fund and net worth from the server. It cannot be undone. Export them first if you may need them.")} action={t("Delete everything")} word="DELETE" onClose={close} onConfirm={async () => { await actions.clearData(); toast(t("All entries are deleted")); }} />}
      {open === "gone" && <SecretDialog danger title={t("Delete account")} submit={t("Delete account")} text={t("This deletes your account, your photo and everything you entered, from the server and from this device. It cannot be undone. Export your entries first if you may need them.")} fields={[["now", t("Current password"), "current-password"]]} onClose={close} onSave={async (v) => { await confirmPassword(v.now); await actions.deleteAccount(); removePin(); toast(t("Your account is deleted")); go("/login", { replace: true }); }} />}
      {open === "leave" && <Confirm title={t("Sign out")} text={t("The copy of your data on this device is removed. Everything stays on the server.")} action={t("Sign out")} onClose={close} onConfirm={async () => { await actions.signOut(); removePin(); go("/login", { replace: true }); }} />}
    </Page>
  );
}

function SecretDialog({ title, text, submit, danger, fields, onSave, onClose }) {
  const t = useT();
  return <FormDialog title={title} submit={submit || t("Save changes")} danger={danger} onClose={onClose} onSave={onSave} intro={text} fields={fields.map(([name, label, complete, mode], i) => ({ name, label, type: "secret", complete, mode, required: true, focus: i === 0, max: 200 }))} />;
}

import { useEffect, useState } from "react";
import { flushSync } from "react-dom";
import { Link, useNavigate } from "react-router-dom";
import { hasPassword } from "../data/google.js";
import { actions, client, myName, useData } from "../data/index.js";
import { canFinger, turnOnFinger } from "../lib/finger.js";
import { allowFinger, fingerAllowed, hasPin, removePin, setPin } from "../lib/pin.js";
import { THEMES, applyLook, isLive, savedLook, useLook } from "../look.js";
import { covered, m, nameOf, useT } from "../i18n/index.js";
import { API, BACK } from "../server.js";
import { authText } from "../ui/auth.js";
import { Backup } from "../ui/Backup.jsx";
import { Confirm } from "../ui/Dialog.jsx";
import { CaughtSettings } from "../ui/Caught.jsx";
import { WidgetSettings } from "../ui/WidgetSettings.jsx";
import { Emoji, Tile } from "../ui/emoji.jsx";
import { Evening } from "../ui/Evening.jsx";
import { FormDialog } from "../ui/Form.jsx";
import { Languages } from "../ui/Languages.jsx";
import { Figures, Page, Section, Switch } from "../ui/Page.jsx";
import { reveal } from "../ui/motion.js";
import { say } from "../ui/say.js";
import { toast } from "../ui/toast.jsx";
import { Guide } from "../ui/Welcome.jsx";
import { Face, SignOut } from "./More.jsx";

/** Makes the photo small enough to load with the settings: a square of 192 pixels. */
async function smallPhoto(file) {
  const picture = await createImageBitmap(file);
  const side = Math.min(picture.width, picture.height);
  const canvas = Object.assign(document.createElement("canvas"), { width: 192, height: 192 });
  canvas.getContext("2d").drawImage(picture, (picture.width - side) / 2, (picture.height - side) / 2, side, side, 0, 0, 192, 192);
  picture.close();
  return canvas.toDataURL("image/jpeg", 0.85);
}

/** The ten colours and the ten moving themes, as round samples. */
function Themes({ wear }) {
  const t = useT();
  const { accent } = useLook();
  const [open, setOpen] = useState(false);
  const [, name, emoji, about, c1, c2] = THEMES.find(([id]) => id === accent);
  const orbs = (title, live) => (
    <fieldset className="orbs"><legend>{title}</legend>{THEMES.filter(([id]) => isLive(id) === live).map(([id, label, icon, , a, b]) => (
      <label key={id}><input type="radio" name="accent" checked={accent === id} onChange={wear({ accent: id })} /><span className="orb" style={{ "--c1": a, "--c2": b }} aria-hidden="true">{icon}{live && <b>3D</b>}</span>{t(label)}</label>))}</fieldset>
  );
  return (
    <section className="section">
      <button type="button" className="theme-now" aria-expanded={open} onClick={() => setOpen(!open)}><Tile>{emoji}</Tile><span><Emoji>🎨</Emoji> {t("App Theme")}<small>{t(name)}{isLive(accent) && " • 3D Live"} • {t("tap to change")}</small></span><span className="round" aria-hidden="true">▼</span></button>
      {open && <>
        <div className="preview" style={{ "--c1": c1, "--c2": c2 }}><Emoji>{emoji}</Emoji><strong>{t(name)}</strong><small>{t(about)}</small></div>
        {orbs(<><Emoji>🎨</Emoji> {t("Color Themes")}</>, false)}
        {orbs(<><Emoji>✨</Emoji> {t("3D Live Themes")}</>, true)}
        <p className="hint-box"><Emoji>💡</Emoji><span>{t("3D Live themes move behind every page. They are always dark.")}</span></p>
      </>}
    </section>
  );
}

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
  const rows = useData((x) => x.rows);
  const counts = { expenses: rows.expenses.length, income: rows.income.length, bills: rows.bills.length };
  const [open, setOpen] = useState(null);
  const theme = THEMES.find(([id]) => id === look.accent);
  const [locked, setLocked] = useState(hasPin);
  const [finger, setFinger] = useState(fingerAllowed);
  const [fingerReady, setFingerReady] = useState(false);
  useEffect(() => { canFinger().then(setFingerReady); }, []);
  const turnFinger = async (on) => {
    if (!on) allowFinger(false);
    else if (!(await turnOnFinger(t("Confirm that it is you"), t("Cancel")))) { toast(t("It was not switched on.")); return; }
    setFinger(on);
  };
  const name = myName({ settings, user });
  const save = async (change, text) => { try { await actions.saveSettings(change); if (text) toast(text); } catch (error) { toast(say(error)); } };
  // The new look opens from the choice that was touched.
  const wear = (change) => (event) => {
    const { left, top, width, height } = event.currentTarget.parentElement.getBoundingClientRect();
    reveal(() => flushSync(() => applyLook(change)), left + width / 2, top + height / 2);
    save(savedLook({ ...look, ...change }));
  };
  const close = () => setOpen(null);
  const own = hasPassword(user); // without one, the email and the sign-in belong to the Google account
  const gone = async () => { await actions.deleteAccount(); removePin(); toast(t("Your account is deleted")); go("/login", { replace: true }); };
  const GONE = t("This deletes your account, your photo and everything you entered, from the server and from this device. It cannot be undone. Export your entries first if you may need them.");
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
    <Page title={t("Settings")}>
      <Section icon="👤" title={t("Profile")}>
        <div className="profile"><Face large /><div><strong>{name || t("No name")}</strong><p>{user?.email}</p><div className="badges"><span className="badge theme"><Emoji>{theme[2]}</Emoji> {t(theme[1])}</span><span className="badge plain"><Emoji>🌐</Emoji> {nameOf(look.language)}</span></div></div></div>
        <div className="photo"><label className="button file"><Emoji>📷</Emoji>{t("Choose a photo")}<input type="file" className="sr" accept="image/*" onChange={photo} /></label>{settings.profile_pic && <button type="button" className="button danger" onClick={() => save({ profile_pic: null }, t("Photo removed"))}><Emoji>🗑️</Emoji>{t("Remove photo")}</button>}</div>
        <div className="setting"><div>{t("Your name")}<small>{name || t("No name")}</small></div><button type="button" className="button" onClick={() => setOpen("name")} aria-label={t("Change name")}><Emoji>✏️</Emoji>{t("Edit")}</button></div>
        <div className="setting"><div>{t("Email")}<small>{user?.email}</small></div>{own && <button type="button" className="button" onClick={() => setOpen("email")} aria-label={t("Change email")}><Emoji>✏️</Emoji>{t("Edit")}</button>}</div>
      </Section>
      <Themes wear={wear} />
      <Section icon="⚙️" title={t("Appearance")}>
        <Switch icon={look.mode === "dark" ? "🌙" : "☀️"} label={t("Dark mode")} hint={isLive(look.accent) ? t("3D Live themes move behind every page. They are always dark.") : look.mode === "dark" ? t("Dark theme is active") : t("Light theme is active")} on={look.mode === "dark" || isLive(look.accent)} off={isLive(look.accent)} onChange={(e) => wear({ mode: e.target.checked ? "dark" : "light" })(e)} />
      </Section>
      <Section icon="🌐" title={t("Language")}>
        <Languages />
        {covered(look.language) < 100 && <p className="soft small" style={{ marginTop: "0.5rem" }}>{t("{percent}% of the app is translated into {language}. The rest is in English.", { percent: covered(look.language), language: nameOf(look.language) })}</p>}
      </Section>
      <Section icon="🔔" title={t("Alerts")}>
        <Switch icon="💰" label={t("Budget")} hint={t("At 80% of the budget or of a category limit")} on={settings.budget_alerts !== false} onChange={(e) => save({ budget_alerts: e.target.checked })} />
        <Switch icon="📅" label={t("Bills, cards and subscriptions")} hint={t("Three days before they are due")} on={settings.bill_reminders !== false} onChange={(e) => save({ bill_reminders: e.target.checked })} />
        <Evening />
      </Section>
      <CaughtSettings />
      <WidgetSettings />
      <Section icon="🔑" title={t("Security & Privacy")}>
        <Switch icon={locked ? "🔒" : "🔓"} label={t("PIN lock")} hint={t("Asks for a PIN on this device when Spendly opens, and after a minute away. It does not encrypt your data.")} on={locked} onChange={(e) => { if (e.target.checked) setOpen("pin"); else { removePin(); setLocked(false); setFinger(false); dispatchEvent(new Event("planagain")); toast(t("PIN removed")); } }} />
        {locked && fingerReady && <Switch icon="👆" label={t("Fingerprint or face")} hint={t("Opens the lock without typing the PIN. Your phone does the checking; Spendly only learns yes or no.")} on={finger} onChange={(e) => turnFinger(e.target.checked)} />}
        <div className="setting" style={{ marginTop: 16 }}><div>{t("Password")}<small>{own ? "••••••••" : t("You sign in with Google, so Spendly has no password of yours.")}</small></div>{own && <button type="button" className="button" onClick={() => setOpen("password")}>{t("Change password")}</button>}</div>
        <div className="setting"><Link className="link" to="/privacy">{t("What Spendly knows about you")}</Link></div>
      </Section>
      <Section icon="💾" title={t("Your data")}>
        <Figures items={[[t("Expenses"), String(counts.expenses), "red"], [t("Income"), String(counts.income), "green"], [t("Bills"), String(counts.bills), "purple"]]} />
        <Link className="button" to="/reports"><Emoji>📤</Emoji>{t("Export from Reports")}</Link><Link className="button" to="/import"><Emoji>📥</Emoji>{t("Import a statement")}</Link>
        <Backup />
        <button type="button" className="button danger" onClick={() => setOpen("clear")}><Emoji>🗑️</Emoji>{t("Delete all entries")}</button><button type="button" className="button danger" onClick={() => setOpen("gone")}>{t("Delete account")}</button>
      </Section>
      <Section icon="ℹ️" title={t("About")}><Status /><div className="setting" style={{ marginTop: 16 }}><div>{t("Welcome guide")}<small>{t("Income, budget and what Home shows, step by step")}</small></div><button type="button" className="button" onClick={() => setOpen("guide")} aria-label={t("Open the welcome guide")}>{t("Open")}</button></div><p style={{ marginTop: "0.75rem" }}><Link to="/developer">{t("About the developer")}</Link></p></Section>
      <button type="button" className="sign-out" onClick={() => setOpen("leave")}><Emoji>🚪</Emoji> {t("Sign out")}</button>

      {open === "name" && <FormDialog title={t("Change name")} submit={t("Save changes")} start={{ name }} fields={[{ name: "name", label: m("Your name"), type: "text", required: true, focus: true, max: 80 }]} onClose={close} onSave={(v) => actions.saveSettings({ display_name: v.name })} />}
      {open === "email" && <SecretDialog title={t("Change email")} fields={[["email", t("New email"), "email"], ["now", t("Current password"), "current-password"]]} onClose={close} onSave={async (v) => { if (!/^\S+@\S+\.\S+$/.test(v.email)) throw Object.assign(new Error("email"), { shown: t("Check the email address.") }); await confirmPassword(v.now); await change({ email: v.email.trim() }, t("Open the link in the email to finish the change.")); }} />}
      {open === "password" && <SecretDialog title={t("Change password")} fields={[["now", t("Current password"), "current-password"], ["next", t("New password"), "new-password"]]} onClose={close} onSave={async (v) => { if (v.next.length < 8) throw Object.assign(new Error("short"), { shown: t("Use at least 8 characters for the password.") }); await confirmPassword(v.now); await change({ password: v.next }, t("Password changed")); }} />}
      {open === "pin" && <SecretDialog title={t("Set a PIN")} fields={[["pin", t("PIN, 4 to 8 digits"), "off", "numeric"], ["again", t("The same PIN again"), "off", "numeric"]]} onClose={close} onSave={async (v) => { if (!/^\d{4,8}$/.test(v.pin)) throw Object.assign(new Error("pin"), { shown: t("Use 4 to 8 digits.") }); if (v.pin !== v.again) throw Object.assign(new Error("pin"), { shown: t("The two PINs are not the same.") }); await setPin(v.pin); setLocked(true); dispatchEvent(new Event("planagain")); toast(t("PIN set")); }} />}
      {open === "clear" && <Confirm title={t("Delete all entries")} text={t("This deletes all expenses, income, bills, shared bills, goals, trips, cards, subscriptions, accounts, deliveries and helpers, vehicles, renewals, shopping and wish lists, the budget, the emergency fund and net worth from the server. It cannot be undone. Export them first if you may need them.")} action={t("Delete everything")} word="DELETE" onClose={close} onConfirm={async () => { await actions.clearData(); toast(t("All entries are deleted")); }} />}
      {open === "gone" && !own && <Confirm title={t("Delete account")} text={GONE} action={t("Delete account")} word="DELETE" onClose={close} onConfirm={gone} />}
      {open === "gone" && own && <SecretDialog danger title={t("Delete account")} submit={t("Delete account")} text={GONE} fields={[["now", t("Current password"), "current-password"]]} onClose={close} onSave={async (v) => { await confirmPassword(v.now); await gone(); }} />}
      {open === "leave" && <SignOut onClose={close} />}
      {open === "guide" && <Guide onClose={close} />}
    </Page>
  );
}

function SecretDialog({ title, text, submit, danger, fields, onSave, onClose }) {
  const t = useT();
  return <FormDialog title={title} submit={submit || t("Save changes")} danger={danger} onClose={onClose} onSave={onSave} intro={text} fields={fields.map(([name, label, complete, mode], i) => ({ name, label, type: "secret", complete, mode, required: true, focus: i === 0, max: 200 }))} />;
}

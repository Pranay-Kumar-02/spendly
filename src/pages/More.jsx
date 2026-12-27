import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { actions, useData } from "../data/index.js";
import { removePin } from "../lib/pin.js";
import { useT } from "../i18n/index.js";
import { GROUPS } from "../routes.jsx";
import { Confirm } from "../ui/Dialog.jsx";
import { Emoji } from "../ui/emoji.jsx";
import { Page } from "../ui/Page.jsx";

export function Face({ large }) {
  const settings = useData((s) => s.settings);
  const user = useData((s) => s.user);
  const name = settings.display_name || user?.user_metadata?.display_name || user?.email || "?";
  return <span className={`face ${large ? "large" : ""}`} aria-hidden="true">{settings.profile_pic ? <img src={settings.profile_pic} alt="" width="80" height="80" /> : name[0].toUpperCase()}</span>;
}
export function SignOut({ onClose }) {
  const t = useT();
  const go = useNavigate();
  return <Confirm title={t("Sign out")} text={t("The copy of your data on this device is removed. Everything stays on the server.")} action={t("Sign out")} onClose={onClose} onConfirm={async () => { await actions.signOut(); removePin(); go("/login", { replace: true }); }} />;
}

export default function More() {
  const t = useT();
  const name = useData((s) => s.settings.display_name || s.user?.user_metadata?.display_name || "");
  const email = useData((s) => s.user?.email);
  const [leaving, setLeaving] = useState(false);
  return (
    <Page title={t("More")}>
      <section className="card profile"><Face /><div><strong>{name || t("No name")}</strong><p>{email}</p></div></section>
      <div className="menu">{GROUPS.map(([title, links]) => <section key={title}><h2>{t(title)}</h2><ul>{links.map(([to, text, icon, colour]) => <li key={to}><Link to={to}><span className="tile" style={{ "--own": colour }} aria-hidden="true">{icon}</span>{t(text)}</Link></li>)}</ul></section>)}</div>
      <button type="button" className="sign-out" onClick={() => setLeaving(true)}><Emoji>🚪</Emoji> {t("Sign out")}</button>
      {leaving && <SignOut onClose={() => setLeaving(false)} />}
    </Page>
  );
}

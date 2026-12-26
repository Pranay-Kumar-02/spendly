import { useEffect, useState } from "react";
import { newer } from "../lib/version.js";
import { API } from "../server.js";
import { useT } from "../i18n/index.js";
import { isApp } from "../worker.js";

const KEY = "spendly-later";
let asked;
/** The newest published Android app: { version, file }, or null while it is not known or there is none. */
export function useAndroidApp(wanted) {
  const [app, setApp] = useState(null);
  useEffect(() => {
    if (!wanted) return undefined;
    let gone = false;
    asked ??= fetch(API("/android")).then((r) => r.json()).catch(() => { asked = undefined; return null; });
    asked.then((x) => { if (!gone && x?.version && x.file) setApp(x); });
    return () => { gone = true; };
  }, [wanted]);
  return app;
}
/** The app from the APK does not update itself, so it says when there is a newer one. "Not now" hides that version. */
export function NewVersion() {
  const t = useT();
  const app = useAndroidApp(isApp());
  const [later, setLater] = useState(() => { try { return localStorage.getItem(KEY); } catch { return null; } });
  if (!app || app.version === later || !newer(app.version, __VERSION__)) return null;
  const hide = () => { setLater(app.version); try { localStorage.setItem(KEY, app.version); } catch { /* storage is full or blocked */ } };
  return (
    <div className="notice" role="status">
      <span>{t("Version {version} of Spendly is ready. Install it over this one; your data stays.", { version: app.version })}</span>
      <a className="button" href={app.file} target="_blank" rel="noreferrer">{t("Download")}</a>
      <button type="button" className="button quiet" onClick={hide}>{t("Not now")}</button>
    </div>
  );
}

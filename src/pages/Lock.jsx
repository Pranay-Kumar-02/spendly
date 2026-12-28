import { useCallback, useEffect, useRef, useState } from "react";
import { actions } from "../data/index.js";
import { openWithFinger } from "../lib/finger.js";
import { checkPin, fingerAllowed, removePin } from "../lib/pin.js";
import { useT } from "../i18n/index.js";
import { Emoji } from "../ui/emoji.jsx";
import { Logo } from "../ui/Page.jsx";
import { say } from "../ui/say.js";

export default function Lock({ onOpen }) {
  const t = useT();
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(0);
  const [error, setError] = useState("");
  useEffect(() => { document.title = "Spendly"; }, []);
  useEffect(() => { if (wait <= 0) return undefined; const id = setTimeout(() => setWait(wait - 1), 1000); return () => clearTimeout(id); }, [wait]);
  const touch = useCallback(async () => { if (await openWithFinger(t("Open Spendly"), t("Use the PIN"))) onOpen(); }, [t, onOpen]);
  const asked = useRef(false);
  useEffect(() => { if (!asked.current) { asked.current = true; touch(); } }, [touch]);
  const open = async (event) => {
    event.preventDefault();
    setBusy(true);
    const result = await checkPin(pin);
    setBusy(false);
    setPin("");
    if (result.ok) onOpen();
    else { setWait(result.wait || 0); setError(result.wait ? "" : t("Wrong PIN. Tries left: {count}", { count: result.left })); }
  };
  const leave = async () => { try { await actions.signOut(); removePin(); } catch (problem) { setError(say(problem)); } };
  return (
    <main className="lock"><div><Logo to={null} /><h1>{t("Enter your PIN")}</h1>
      <form className="form" onSubmit={open}>
        <input className="input num" type="password" inputMode="numeric" autoComplete="off" maxLength={8} autoFocus aria-label={t("Enter your PIN")} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} disabled={busy || wait > 0} />
        <p className="form-error" role="alert">{wait > 0 ? t("Too many tries. Wait {count} seconds.", { count: wait }) : error}</p>
        <button className="button main-action" disabled={busy || wait > 0 || pin.length < 4}>{t("Open")}</button>
      </form>
      {fingerAllowed() && <button type="button" className="button" onClick={touch}><Emoji>👆</Emoji>{t("Use fingerprint or face")}</button>}
      <button type="button" className="link" onClick={leave}>{t("Forgot it? Sign out, then sign in with your password.")}</button>
    </div></main>
  );
}

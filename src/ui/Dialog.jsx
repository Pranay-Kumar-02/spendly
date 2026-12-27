import { useEffect, useId, useRef, useState } from "react";
import { useT } from "../i18n/index.js";
import { say } from "./say.js";
import { holdScroll, rise } from "./motion.js";

export function Dialog({ title, onClose, wide, children }) {
  const t = useT();
  const node = useRef(null);
  const id = useId();
  useEffect(() => {
    const dialog = node.current;
    const from = document.activeElement;
    if (!dialog.open) dialog.showModal();
    holdScroll(true);
    rise(dialog);
    return () => { holdScroll(false); dialog.close(); from?.focus?.(); };
  }, []);
  return (
    <dialog ref={node} className={wide ? "wide" : undefined} aria-labelledby={id} data-lenis-prevent onCancel={(e) => { e.preventDefault(); onClose(); }}
      onPointerDown={(e) => { if (e.target === node.current) onClose(); }}>
      <div className="head"><h2 id={id}>{title}</h2><button type="button" className="icon-button" onClick={onClose} aria-label={t("Close")}><span aria-hidden="true">✕</span></button></div>
      <div className="body">{children}</div>
    </dialog>
  );
}

/** Asks before something that cannot be taken back. */
export function Confirm({ title, text, action, onConfirm, onClose, word }) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [typed, setTyped] = useState("");
  const go = async () => {
    setBusy(true);
    try { await onConfirm(); onClose(); } catch (problem) { setError(say(problem)); setBusy(false); }
  };
  return (
    <Dialog title={title} onClose={onClose}>
      <div className="form">
        <p>{text}</p>
        {word && <label className="field">{t("Type {word} to confirm", { word })}<input className="input" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" /></label>}
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="ends">
          <button type="button" className="button quiet" onClick={onClose}>{t("Cancel")}</button>
          <button type="button" className="button danger" onClick={go} disabled={busy || (word && typed.trim().toUpperCase() !== word)}>{action}</button>
        </div>
      </div>
    </Dialog>
  );
}

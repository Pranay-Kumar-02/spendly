// The microphone next to a text field: one hook and two small pieces, used wherever something can be said.
import { useEffect, useState } from "react";
import { SPOKEN, canListen, keepSpoken, listen, spokenFor } from "../lib/speech.js";
import { m, useT } from "../i18n/index.js";
import { Emoji } from "./emoji.jsx";

const NO_SOUND = {
  blocked: m("The microphone is blocked. Allow it in your browser's settings, or type."), missing: m("This device has no speech service. Type, or use the microphone on your keyboard."),
  language: m("Speech in this language isn't available here. Choose another one, or type."), offline: m("Speech needs an internet connection here. Typing works offline."), failed: m("That didn't work. Try again, or type."),
};

/** `heard(text)` is called while the person speaks, `problem(text)` when it does not work. */
export function useEar(heard, problem) {
  const t = useT();
  const [ear, setEar] = useState(null);
  const [lang, setLang] = useState(() => spokenFor(t.code));
  useEffect(() => () => ear?.stop(), [ear]);
  const hear = async () => {
    if (ear) { ear.stop(); return ""; }
    problem("");
    const it = listen(lang, heard);
    setEar(it);
    let said = "";
    try { said = await it.done; if (!said) problem(t("Nothing was heard. Try again, or type.")); } catch (error) { problem(t(NO_SOUND[error.reason] || NO_SOUND.failed)); }
    setEar(null);
    return said;
  };
  return { on: Boolean(ear), hear, stop: () => ear?.stop(), lang, choose: (tag) => { setLang(tag); keepSpoken(tag); } };
}
export function EarButton({ ear, onClick = ear.hear }) {
  const t = useT();
  return canListen() && <button type="button" className={`icon-button ${ear.on ? "on" : ""}`} aria-pressed={ear.on} aria-label={ear.on ? t("Stop listening") : t("Speak")} onClick={onClick}><Emoji>🎤</Emoji></button>;
}
export function EarLanguage({ ear }) {
  const t = useT();
  return canListen() && <select className="input" aria-label={t("Language you speak")} value={ear.lang} onChange={(e) => ear.choose(e.target.value)}>{SPOKEN.map(([tag, name]) => <option key={tag} value={tag}>{name}</option>)}</select>;
}

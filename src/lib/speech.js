// Speech becomes text through the phone's or the browser's own service. Nothing here records or stores sound.
import { isApp } from "../worker.js";

export const SPOKEN = [["en-IN", "English"], ["hi-IN", "हिंदी"], ["te-IN", "తెలుగు"]];
const KEY = "spendly-speech";
export const spokenFor = (code) => localStorage.getItem(KEY) || SPOKEN.find(([tag]) => tag.startsWith(`${code}-`))?.[0] || "en-IN";
export const keepSpoken = (tag) => localStorage.setItem(KEY, tag);

const Recognition = globalThis.SpeechRecognition || globalThis.webkitSpeechRecognition;
export const canListen = () => isApp() || Boolean(Recognition);

/** Listens once. `heard(text)` is called while the person speaks. Resolves with the whole text, empty when nothing was said. */
export function listen(lang, heard) {
  let stop = () => {};
  const done = isApp()
    ? import("../native-speech.js").then(({ Speech }) => Speech.listen({ lang })).then(({ text }) => { heard(text); return text; })
    : new Promise((resolve, reject) => {
      const it = new Recognition();
      let text = "";
      it.lang = lang;
      it.interimResults = true;
      it.onresult = (event) => { text = Array.from(event.results, (r) => r[0].transcript).join(" ").trim(); heard(text); };
      it.onerror = ({ error }) => (error === "no-speech" || error === "aborted" ? resolve(text) : reject(Object.assign(new Error(error), { reason: { "not-allowed": "blocked", "service-not-allowed": "blocked", "audio-capture": "missing", "language-not-supported": "language", network: "offline" }[error] || "failed" })));
      it.onend = () => resolve(text);
      stop = () => it.stop();
      it.start();
    });
  return { done, stop: () => stop() };
}

// The English text is the key. A text without a translation is shown in English, and Settings says how
// much of the app each language covers.
import { useSyncExternalStore } from "react";
import coverage from "./coverage.json";

export const LANGUAGES = [
  ["en", "English"], ["hi", "हिंदी"], ["te", "తెలుగు"], ["ta", "தமிழ்"], ["kn", "ಕನ್ನಡ"], ["ml", "മലയാളം"], ["mr", "मराठी"],
  ["bn", "বাংলা"], ["gu", "ગુજરાતી"], ["pa", "ਪੰਜਾਬੀ"], ["fr", "Français"], ["es", "Español"], ["de", "Deutsch"], ["ar", "العربية"],
];
const TEXTS = import.meta.glob("./texts/*.json", { import: "default" });
const devanagari = () => Promise.all([import("@fontsource/poppins/devanagari-400.css"), import("@fontsource/poppins/devanagari-500.css"), import("@fontsource/poppins/devanagari-600.css"), import("@fontsource/poppins/devanagari-700.css"), import("@fontsource/poppins/devanagari-800.css")]);
const FONTS = {
  hi: devanagari, mr: devanagari,
  te: () => import("@fontsource-variable/anek-telugu"), ta: () => import("@fontsource-variable/anek-tamil"), kn: () => import("@fontsource-variable/anek-kannada"),
  ml: () => import("@fontsource-variable/anek-malayalam"), bn: () => import("@fontsource-variable/anek-bangla"), gu: () => import("@fontsource-variable/anek-gujarati"), pa: () => import("@fontsource-variable/anek-gurmukhi"),
};

/** Settings saved by the first version hold the language's name, not its code. */
export const codeOf = (saved) => LANGUAGES.find(([code, name]) => saved === code || saved === name)?.[0] || "en";
export const nameOf = (code) => LANGUAGES.find(([c]) => c === code)?.[1] || "English";
export const covered = (code) => (code === "en" ? 100 : coverage[code] || 0);

/** The device's own language when the whole app is translated into it, else English. */
export const deviceLanguage = (wanted = globalThis.navigator?.languages ?? []) => {
  const code = wanted[0]?.slice(0, 2).toLowerCase();
  return LANGUAGES.some(([c]) => c === code) && covered(code) === 100 ? code : "en";
};

const fill = (text, values) => (values ? text.replace(/\{(\w+)\}/g, (all, key) => values[key] ?? all) : text);
// In a sentence that runs from right to left, an amount still reads "₹2,341" and a date "05/12/2026".
const whole = (text) => text.replace(/(?<![\w{])[+−-]?₹?\d+(?:[.,/-]\d+)*%?(?!\w)/g, "\u2066$&\u2069");
const make = (code, texts) => {
  const plain = (text, values) => fill(texts[text] || text, values);
  const t = code === "ar" ? (text, values) => whole(plain(text, values)) : plain;
  t.comma = code === "ar" ? "، " : ", ";
  t.code = code;
  t.locale = code === "en" ? "en-IN" : ["fr", "es", "de"].includes(code) ? code : `${code}-u-nu-latn`;
  return t;
};
let current = make("en", {});
let wanted = "en";
const listeners = new Set();

export async function setLanguage(code) {
  wanted = code;
  if (code === current.code) return;
  let texts = {};
  if (code !== "en") {
    [texts] = await Promise.all([TEXTS[`./texts/${code}.json`](), FONTS[code]?.()]);
    if (wanted !== code) return;
  }
  current = make(code, texts);
  document.documentElement.lang = code;
  document.documentElement.dir = code === "ar" ? "rtl" : "ltr";
  listeners.forEach((f) => f());
}
export const t = (...args) => current(...args);
/** The same with its language and locale, which change when another language is chosen. */
export const words = () => current;
export const useT = () => useSyncExternalStore((f) => { listeners.add(f); return () => listeners.delete(f); }, () => current);

/** Marks a text that is translated later, where it is shown. */
export const m = (text) => text;

// The theme: a colour world from an Indian banknote, on a dark, black or light background.
// Kept on the device too, so the first paint is already right.
import { useSyncExternalStore } from "react";
import { deviceLanguage, m, setLanguage } from "./i18n/index.js";

/** Each theme with its note and what the back of that note shows. The colours are in styles.css. */
export const THEMES = [
  ["lavender", "₹100", m("Rani ki Vav")], ["blue", "₹50", m("Hampi")], ["orange", "₹200", m("Sanchi")], ["grey", "₹500", m("Red Fort")],
  ["green", "₹20", m("Ellora")], ["brown", "₹10", m("Konark")], ["pink", "₹2,000", m("Mangalyaan")], ["leaf", "₹5", m("Farmland")],
];
export const MODES = [["auto", m("Automatic")], ["dark", m("Dark")], ["black", m("Black")], ["light", m("Light")]];
// The first version had 20 themes. A saved one becomes the nearest colour.
const OLD = [[/blue|ocean|snow|aurora|teal/, "blue"], [/orange|amber|fire|gold/, "orange"], [/slate/, "grey"], [/green|matrix/, "green"], [/rose|pink|crimson|sakura/, "pink"]];
const accentOf = (saved) => (THEMES.some(([id]) => id === saved) ? saved : OLD.find(([test]) => test.test(saved || ""))?.[1] || "lavender");

/** The account keeps "theme/background" in one field, and dark or not in another, as before. */
export const savedLook = ({ accent, mode }) => ({ theme: `${accent}/${mode}`, dark_mode: shade(mode) !== "light" });
export function lookFrom({ theme, dark_mode: dark }) {
  const look = {};
  const [accent, mode] = (theme || "").split("/");
  if (accent) look.accent = accentOf(accent);
  if (MODES.some(([id]) => id === mode)) look.mode = mode;
  else if (typeof dark === "boolean") look.mode = dark ? "dark" : "light";
  return look;
}

const KEY = "spendly-look";
const wantsLight = globalThis.matchMedia?.("(prefers-color-scheme: light)");
/** What the background really is: "dark", "black" or "light". */
export const shade = (mode) => (mode === "auto" ? (wantsLight?.matches ? "light" : "dark") : mode);
export function readLook() {
  const start = { accent: "lavender", mode: "dark", language: deviceLanguage() };
  try {
    const { light, ...saved } = JSON.parse(localStorage.getItem(KEY)) || {};
    return { ...start, ...(light && { mode: "light" }), ...saved };
  } catch { return start; }
}

const listeners = new Set();
let current;
export const useLook = () => useSyncExternalStore((f) => { listeners.add(f); return () => listeners.delete(f); }, () => (current ??= readLook()));

export function applyLook(change = {}) {
  current = { ...readLook(), ...change };
  try { localStorage.setItem(KEY, JSON.stringify(current)); } catch { /* storage is full or blocked */ }
  const root = document.documentElement;
  root.dataset.look = shade(current.mode);
  root.dataset.accent = current.accent;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", getComputedStyle(root).backgroundColor);
  setLanguage(current.language).catch(() => {});
  listeners.forEach((f) => f());
}
wantsLight?.addEventListener?.("change", () => { if (readLook().mode === "auto") applyLook(); });

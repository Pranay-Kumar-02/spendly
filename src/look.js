// Accent colour and light or dark. Kept on the device too, so the first paint is already right.
import { deviceLanguage, setLanguage } from "./i18n/index.js";

export const ACCENTS = [["lavender", "₹100"], ["blue", "₹50"], ["orange", "₹200"], ["grey", "₹500"], ["green", "₹20"], ["brown", "₹10"]];
// The first version had 20 themes. A saved one becomes the nearest colour.
const OLD = [[/blue|ocean|snow|aurora|teal/, "blue"], [/orange|amber|fire|gold/, "orange"], [/slate/, "grey"], [/green|matrix/, "green"], [/rose|pink|crimson|sakura/, "brown"]];
export const accentOf = (saved) => (ACCENTS.some(([id]) => id === saved) ? saved : OLD.find(([test]) => test.test(saved || ""))?.[1] || "lavender");

const KEY = "spendly-look";
export function readLook() {
  const start = { accent: "lavender", light: false, language: deviceLanguage() };
  try { return { ...start, ...JSON.parse(localStorage.getItem(KEY)) }; } catch { return start; }
}
export function applyLook(change = {}) {
  const look = { ...readLook(), ...change };
  try { localStorage.setItem(KEY, JSON.stringify(look)); } catch { /* storage is full or blocked */ }
  const root = document.documentElement;
  root.dataset.look = look.light ? "light" : "dark";
  root.dataset.accent = look.accent;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", look.light ? "#f3f2f7" : "#17151f");
  setLanguage(look.language).catch(() => {});
}

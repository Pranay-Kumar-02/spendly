// The theme: ten colours and ten "3D Live" themes with a moving background, light or dark.
// Kept on the device too, so the first paint is already right. The colours are in styles.css.
import { useSyncExternalStore } from "react";
import { deviceLanguage, m, setLanguage } from "./i18n/index.js";

/** id, name, emoji, what it is like, and the two colours of its picture in Settings. */
export const THEMES = [
  ["purple", m("Purple"), "🔮", m("Classic purple"), "#7C3AED", "#EC4899"], ["blue", m("Blue"), "🌊", m("Ocean blue"), "#2563EB", "#06B6D4"],
  ["green", m("Green"), "🌿", m("Nature green"), "#059669", "#34D399"], ["orange", m("Orange"), "🌅", m("Sunset orange"), "#EA580C", "#FBBF24"],
  ["pink", m("Pink"), "🌸", m("Blossom pink"), "#E11D48", "#FB7185"], ["indigo", m("Indigo"), "🌌", m("Deep indigo"), "#4338CA", "#7C3AED"],
  ["teal", m("Teal"), "🦋", m("Tropical teal"), "#0D9488", "#06B6D4"], ["amber", m("Amber"), "🍯", m("Honey amber"), "#D97706", "#F59E0B"],
  ["crimson", m("Crimson"), "🔥", m("Bold crimson"), "#DC2626", "#F97316"], ["slate", m("Slate"), "🪨", m("Cool slate"), "#475569", "#64748B"],
  ["particle-cosmos", m("Cosmos"), "✨", m("Cosmic particles"), "#7C3AED", "#EC4899"], ["particle-ocean", m("Deep Sea"), "🐋", m("Bubbles in the deep"), "#0EA5E9", "#06B6D4"],
  ["particle-snow", m("Snow"), "❄️", m("Snowflakes"), "#059669", "#4ADE80"], ["particle-galaxy", m("Galaxy"), "🌌", m("Star clusters"), "#EA580C", "#FBBF24"],
  ["particle-sakura", m("Sakura"), "🌺", m("Cherry petals"), "#E11D48", "#FDA4AF"], ["particle-matrix", m("Matrix"), "💻", m("Digital rain"), "#059669", "#4ADE80"],
  ["particle-fire", m("Fire"), "🔥", m("Rising sparks"), "#DC2626", "#F97316"], ["particle-aurora", m("Aurora"), "🌈", m("Northern lights"), "#4338CA", "#06B6D4"],
  ["particle-gold", m("Gold"), "⭐", m("Golden sparkles"), "#D97706", "#FCD34D"], ["particle-neon", m("Neon"), "⚡", m("Neon glow"), "#7C3AED", "#4ADE80"],
];
export const isLive = (accent) => accent.startsWith("particle-");
// For a few days in December 2026 there were eight other themes. A saved one becomes the nearest colour.
const NOTES = { lavender: "purple", grey: "slate", brown: "amber", leaf: "green" };
const accentOf = (saved) => (THEMES.some(([id]) => id === saved) ? saved : NOTES[saved] || "purple");

export const savedLook = ({ accent, mode }) => ({ theme: accent, dark_mode: mode === "dark" });
export function lookFrom({ theme, dark_mode: dark }) {
  const [accent, other] = (theme || "").split("/");
  // "blue/dark" is from those days, when dark was not chosen but given.
  return { ...(accent && { accent: accentOf(accent) }), ...(other ? { mode: "light" } : typeof dark === "boolean" && { mode: dark ? "dark" : "light" }) };
}

const KEY = "spendly-look";
/** What the page really is: the 3D Live themes are always dark. */
export const shade = ({ accent, mode }) => (isLive(accent) ? "dark" : mode);
export function readLook() {
  const start = { accent: "purple", mode: "light", language: deviceLanguage() };
  try {
    const { v, language, accent, mode } = JSON.parse(localStorage.getItem(KEY)) || {};
    return { ...start, ...(language && { language }), ...(v === 2 && { accent: accentOf(accent), mode: mode === "dark" ? "dark" : "light" }) };
  } catch { return start; }
}

const listeners = new Set();
let current;
export const useLook = () => useSyncExternalStore((f) => { listeners.add(f); return () => listeners.delete(f); }, () => (current ??= readLook()));

export function applyLook(change = {}) {
  current = { ...readLook(), ...change };
  try { localStorage.setItem(KEY, JSON.stringify({ v: 2, ...current })); } catch { /* storage is full or blocked */ }
  const root = document.documentElement;
  root.dataset.look = shade(current);
  root.dataset.accent = current.accent;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", getComputedStyle(root).backgroundColor);
  setLanguage(current.language).catch(() => {});
  listeners.forEach((f) => f());
}

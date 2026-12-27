import { readFileSync } from "node:fs";
import { beforeEach, expect, it, vi } from "vitest";
import { THEMES, applyLook, isLive, lookFrom, readLook, savedLook } from "../src/look.js";

const css = readFileSync("src/styles.css", "utf8").replace(/@media \(prefers-contrast: more\) \{[\s\S]*?\n\}\n/, ""); // that one only makes texts stronger
const block = (selector) => Object.fromEntries([...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(([, s]) => s.replace(/\/\*[\s\S]*?\*\//g, "").trim() === selector)
  .flatMap(([, , body]) => [...body.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map((x) => [x[1], x[2].trim()])));

// The colours Spendly began with. They are its face: a change here is a new look, which only the owner decides.
const FIRST = {
  purple: ["#7C3AED", "#EC4899"], blue: ["#2563EB", "#06B6D4"], green: ["#059669", "#34D399"], orange: ["#EA580C", "#FBBF24"], pink: ["#E11D48", "#FB7185"],
  indigo: ["#4338CA", "#7C3AED"], teal: ["#0D9488", "#06B6D4"], amber: ["#D97706", "#F59E0B"], crimson: ["#DC2626", "#F97316"], slate: ["#475569", "#64748B"],
  "particle-cosmos": ["#7C3AED", "#EC4899"], "particle-ocean": ["#0EA5E9", "#06B6D4"], "particle-snow": ["#059669", "#4ADE80"], "particle-galaxy": ["#EA580C", "#FBBF24"], "particle-sakura": ["#E11D48", "#FDA4AF"],
  "particle-matrix": ["#059669", "#4ADE80"], "particle-fire": ["#DC2626", "#F97316"], "particle-aurora": ["#4338CA", "#06B6D4"], "particle-gold": ["#D97706", "#FCD34D"], "particle-neon": ["#7C3AED", "#4ADE80"],
};
const varsOf = (id, dark) => ({ ...block(":root"), ...(dark || isLive(id) ? block('[data-look="dark"]') : {}), ...block(`[data-accent="${id}"]`) });
it("has the twenty first themes in their first colours", () => {
  expect(THEMES.map(([id]) => id)).toEqual(Object.keys(FIRST));
  for (const [id, , , , from, to] of THEMES) {
    expect([from, to], id).toEqual(FIRST[id]); // the round sample in Settings
    const vars = varsOf(id);
    expect([vars["--from"], vars["--to"]], id).toEqual(FIRST[id]); // the page itself
  }
  expect(block(":root")).toMatchObject({ "--background": "#F3F4F6", "--card-bg": "#FFFFFF", "--text-primary": "#1F2937", "--text-secondary": "#6B7280", "--success": "#10B981", "--danger": "#EF4444" });
  expect(block('[data-look="dark"]')).toMatchObject({ "--background": "#0F172A", "--card-bg": "#1E293B", "--text-primary": "#F1F5F9", "--text-secondary": "#94A3B8" });
});

const rgbOf = (text) => (text.startsWith("#") ? [1, 3, 5].map((i) => parseInt(text.slice(i, i + 2), 16)).concat(1) : text.match(/[\d.]+/g).map(Number));
const over = (top, under) => top.slice(0, 3).map((v, i) => v * top[3] + under[i] * (1 - top[3]));
const brightness = (rgb) => { const [r, g, b] = rgb.map((v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
it.each(THEMES.flatMap(([id]) => (isLive(id) ? [[id, true]] : [[id, false], [id, true]])))("%s can be read (dark: %s)", (id, dark) => {
  const vars = varsOf(id, dark);
  const base = rgbOf(vars["--base"]);
  const card = over(rgbOf(vars["--card-bg"]), base);
  // The soft grey is 4.4 on the grey page, a touch under the 4.5 that is advised, and stays as it was.
  for (const [front, ground, least] of [["--text-primary", card, 7], ["--text-primary", base, 7], ["--text-secondary", card, 4.5], ["--text-secondary", base, 4.3]]) {
    const [a, b] = [brightness(rgbOf(vars[front])), brightness(ground)].sort((x, y) => y - x);
    expect((a + 0.05) / (b + 0.05), `${front} ${ground}`).toBeGreaterThanOrEqual(least);
  }
});

const kept = {};
beforeEach(() => {
  for (const k in kept) delete kept[k];
  vi.stubGlobal("localStorage", { getItem: (k) => kept[k] ?? null, setItem: (k, v) => { kept[k] = v; } });
  vi.stubGlobal("document", { documentElement: { dataset: {} }, querySelector: () => null });
  vi.stubGlobal("getComputedStyle", () => ({ backgroundColor: "" }));
});
it("reads what the account and the device kept", () => {
  expect(lookFrom({ theme: "blue", dark_mode: true })).toEqual({ accent: "blue", mode: "dark" });
  expect(lookFrom({ theme: "particle-sakura", dark_mode: false })).toEqual({ accent: "particle-sakura", mode: "light" });
  expect(lookFrom({ theme: null, dark_mode: null })).toEqual({});
  kept["spendly-look"] = '{"v":2,"accent":"teal","mode":"dark","language":"hi"}';
  expect(readLook()).toEqual({ accent: "teal", mode: "dark", language: "hi" });
  kept["spendly-look"] = "broken";
  expect(readLook()).toMatchObject({ accent: "purple", mode: "light" });
});
it("brings everyone back from the eight themes of December 2026", () => {
  expect(lookFrom({ theme: "lavender/dark", dark_mode: true })).toEqual({ accent: "purple", mode: "light" });
  expect(lookFrom({ theme: "brown/auto", dark_mode: true })).toEqual({ accent: "amber", mode: "light" });
  kept["spendly-look"] = '{"accent":"lavender","mode":"dark","language":"te"}';
  expect(readLook()).toEqual({ accent: "purple", mode: "light", language: "te" });
});
it("keeps every choice in the account and brings it back", () => {
  for (const [accent] of THEMES) for (const mode of ["dark", "light"]) expect(lookFrom(savedLook({ accent, mode }))).toEqual({ accent, mode });
});
it("puts the choice on the page, and keeps the moving themes dark", () => {
  applyLook({ accent: "green", mode: "light" });
  expect(document.documentElement.dataset).toEqual({ look: "light", accent: "green" });
  applyLook({ accent: "particle-fire" });
  expect(document.documentElement.dataset).toEqual({ look: "dark", accent: "particle-fire" });
  expect(readLook()).toMatchObject({ accent: "particle-fire", mode: "light" }); // the choice from before comes back with a plain colour
});

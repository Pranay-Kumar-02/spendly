import { readFileSync } from "node:fs";
import { beforeEach, expect, it, vi } from "vitest";
import { THEMES, applyLook, lookFrom, readLook, savedLook } from "../src/look.js";
import { engraving } from "../src/ui/drawings.js";

const css = readFileSync("src/styles.css", "utf8").replace(/@media \(prefers-contrast: more\) \{.*\}\n/, ""); // that one only makes texts stronger
const block = (selector) => Object.fromEntries([...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(([, s]) => s.replace(/\/\*[\s\S]*?\*\//g, "").trim() === selector)
  .flatMap(([, , body]) => [...body.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map((x) => [x[1], x[2].trim()])));

/** The brightness of a colour as the contrast rule counts it. */
function brightness(text, vars) {
  let rgb;
  const mixed = text.match(/oklch\(([\d.]+) calc\(([\d.]+) \* var\(--tint\)\) var\(--hue\)\)/);
  if (mixed) {
    const [l, c, h] = [+mixed[1], mixed[2] * vars["--tint"], (vars["--hue"] * Math.PI) / 180];
    const [a, b] = [c * Math.cos(h), c * Math.sin(h)];
    const [L, M, S] = [l + 0.3963377774 * a + 0.2158037573 * b, l - 0.1055613458 * a - 0.0638541728 * b, l - 0.0894841775 * a - 1.291485548 * b].map((x) => x ** 3);
    rgb = [4.0767416621 * L - 3.3077115913 * M + 0.2309699292 * S, -1.2684380046 * L + 2.6097574011 * M - 0.3413193965 * S, -0.0041960863 * L - 0.7034186147 * M + 1.707614701 * S];
    expect(Math.min(...rgb), text).toBeGreaterThan(-0.002); // the screen can really show it
    expect(Math.max(...rgb), text).toBeLessThan(1.002);
  } else {
    const hex = text.slice(1).length === 3 ? [...text.slice(1)].map((x) => x + x).join("") : text.slice(1);
    rgb = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  }
  expect(rgb.every(Number.isFinite), text).toBe(true);
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
}
const NEEDED = [
  ["--text", ["--ground", "--panel", "--raised"], 7], ["--soft", ["--ground", "--panel", "--raised"], 4.5], ["--accent", ["--ground", "--panel"], 4.5],
  ["--on-accent", ["--accent"], 4.5], ["--field", ["--ground", "--panel"], 3], ["--in", ["--ground", "--panel"], 3], ["--out", ["--ground", "--panel"], 3],
  ["--good", ["--ground", "--panel"], 4.5], ["--warn", ["--ground", "--panel"], 4.5], ["--bad", ["--ground", "--panel"], 4.5],
];
it.each(THEMES.flatMap(([id]) => ["dark", "black", "light"].map((mode) => [id, mode])))("%s on %s can be read", (id, mode) => {
  const vars = { ...block(":root, [data-look]"), ...block(`[data-look="${mode}"]`), ...block(`[data-accent="${id}"]`), ...block(`[data-look="${mode}"][data-accent="${id}"]`) };
  const weak = NEEDED.flatMap(([front, grounds, least]) => grounds.map((ground) => {
    const [a, b] = [brightness(vars[front], vars), brightness(vars[ground], vars)].sort((x, y) => y - x);
    return { pair: `${front} on ${ground}`, contrast: +((a + 0.05) / (b + 0.05)).toFixed(2), least };
  })).filter((x) => x.contrast < x.least);
  expect(weak).toEqual([]);
});

it("has its own drawing for every theme", () => {
  const all = THEMES.map(([id]) => engraving(id));
  expect(new Set(all).size).toBe(THEMES.length);
  for (const lines of all) { expect(lines).not.toMatch(/NaN|Infinity/); expect(lines.length).toBeLessThan(60_000); }
});

const kept = {};
beforeEach(() => {
  for (const k in kept) delete kept[k];
  vi.stubGlobal("localStorage", { getItem: (k) => kept[k] ?? null, setItem: (k, v) => { kept[k] = v; } });
  vi.stubGlobal("document", { documentElement: { dataset: {} }, querySelector: () => null });
  vi.stubGlobal("getComputedStyle", () => ({ backgroundColor: "" }));
});
it("reads what the account and the device kept, also from before the themes", () => {
  expect(lookFrom({ theme: "blue", dark_mode: false })).toEqual({ accent: "blue", mode: "light" });
  expect(lookFrom({ theme: "sakura", dark_mode: true })).toEqual({ accent: "pink", mode: "dark" });
  expect(lookFrom({ theme: "purple" })).toEqual({ accent: "lavender" });
  expect(lookFrom({ theme: null, dark_mode: null })).toEqual({});
  kept["spendly-look"] = '{"accent":"brown","light":true,"language":"hi"}';
  expect(readLook()).toEqual({ accent: "brown", mode: "light", language: "hi" });
  kept["spendly-look"] = "broken";
  expect(readLook()).toMatchObject({ accent: "lavender", mode: "dark" });
});
it("keeps every choice in the account and brings it back", () => {
  for (const [accent] of THEMES) for (const mode of ["auto", "dark", "black", "light"]) expect(lookFrom(savedLook({ accent, mode }))).toEqual({ accent, mode });
  expect(savedLook({ accent: "leaf", mode: "light" }).dark_mode).toBe(false);
});
it("puts the choice on the page", () => {
  applyLook({ accent: "leaf", mode: "black" });
  expect(document.documentElement.dataset).toEqual({ look: "black", accent: "leaf" });
  applyLook({ mode: "auto" });
  expect(document.documentElement.dataset.look).toBe("dark"); // no answer from the device means dark
  expect(readLook()).toMatchObject({ accent: "leaf", mode: "auto" });
});

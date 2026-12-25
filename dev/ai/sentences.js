// Reads the files with test sentences.
import { readFileSync } from "node:fs";
export const TODAY = "2026-12-25";
export const load = (file) => readFileSync(file, "utf8").split(/\r?\n/).filter((l) => l && !l.startsWith("#")).map((line) => {
  const [lang, text, want] = line.split("|").map((x) => x.trim());
  return { lang, text, want: want.split(";").map((w) => {
    const [, amount, plus, label, day] = /^\s*([\d.]+) (\+?)([A-Za-z]+)(?: @(\d+))?\s*$/.exec(w);
    return { amount: +amount, kind: plus ? "income" : "expenses", label, date: day ? `2026-12-${day.padStart(2, "0")}` : TODAY };
  }) };
});

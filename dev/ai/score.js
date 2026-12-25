// Measures the reader and the category model on a file of sentences. Usage: npm run ai:score [file] [--wrong]
import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { read } from "../../src/ai/read.js";
import { makeSorter } from "../../src/ai/sort.js";
import { TODAY, load } from "./sentences.js";

const NAMES = { en: "English", hi: "Hindi, Latin letters", hd: "Hindi, Devanagari", te: "Telugu, Latin letters", ts: "Telugu script", mx: "Mixed" };
export function score(file, sort) {
  const by = {};
  const wrong = [];
  for (const { lang, text, want } of load(file)) {
    const s = (by[lang] ??= { sentences: 0, money: 0, entries: 0, right: 0, first3: 0, whole: 0 });
    const got = read(text, TODAY);
    s.sentences++;
    const money = got.length === want.length && got.every((g, i) => g.amount === want[i].amount && g.date === want[i].date);
    if (money) s.money++;
    else wrong.push(`${text}  ->  ${got.map((g) => `${g.amount} ${g.date.slice(8)}`).join(", ") || "nothing"}`);
    let all = money;
    want.forEach((w, i) => {
      s.entries++;
      const name = (w.kind === "income" ? "+" : "") + w.label;
      const chances = got[i] ? sort(got[i].words) : [];
      if (chances[0]?.label === name) s.right++;
      else { all = false; wrong.push(`${text}  ->  ${chances.slice(0, 2).map((c) => `${c.label} ${c.chance.toFixed(2)}`).join(", ")}  (${name})`); }
      if (chances.slice(0, 3).some((c) => c.label === name)) s.first3++;
    });
    if (all) s.whole++;
  }
  return { by, wrong };
}

if (process.argv[1]?.endsWith("score.js")) {
  const args = process.argv.slice(2);
  const file = args.find((a) => !a.startsWith("--")) || "tests/data/talk-test.txt";
  const raw = readFileSync("src/ai/model.json");
  const sort = makeSorter(JSON.parse(raw));
  const { by, wrong } = score(file, sort);
  const total = Object.values(by).reduce((a, b) => Object.fromEntries(Object.keys(b).map((k) => [k, (a[k] || 0) + b[k]])), {});
  const line = (name, s) => console.log(`${name.padEnd(24)} amounts and days ${s.money}/${s.sentences} ${(100 * s.money / s.sentences).toFixed(0)}%   category ${s.right}/${s.entries} ${(100 * s.right / s.entries).toFixed(1)}%   in first three ${(100 * s.first3 / s.entries).toFixed(0)}%`);
  for (const [k, s] of Object.entries(by)) line(NAMES[k] || k, s);
  line("All", total);
  const texts = load(file).map((x) => x.text);
  const start = performance.now();
  for (let i = 0; i < 20; i++) for (const t of texts) for (const e of read(t, TODAY)) sort(e.words);
  console.log(`${((performance.now() - start) / 20 / texts.length).toFixed(3)} ms a sentence here, model ${(raw.length / 1024).toFixed(0)} KB, ${(gzipSync(raw).length / 1024).toFixed(0)} KB to download`);
  if (args.includes("--wrong")) console.log(wrong.join("\n"));
}

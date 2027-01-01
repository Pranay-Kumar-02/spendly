// How well PDF statements are read. Prints made-up ones to PDF in Chrome, reads them with the code of the app, and compares.
// Usage: node dev/ai/score-statements.js [count] [--test] [--wrong] [--keep file.json]
import { writeFileSync } from "node:fs";
import * as pdf from "pdfjs-dist/legacy/build/pdf.mjs";
import { chromium } from "playwright-core";
import { piecesOf } from "../../src/lib/pdf.js";
import { readRows } from "../../src/lib/statement.js";
import { tableOf } from "../../src/lib/table.js";
import { KINDS, statement } from "./statements.js";

const flag = (name) => process.argv.includes(name);
const kinds = flag("--test") ? (await import("./statements-test.js")).KINDS : KINDS;
const count = Number(process.argv[2]) || kinds.length * 3;
const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage();
const plain = (x) => String(x).toLowerCase().replace(/[^a-z]/g, "");
const sums = {};
const kept = [];
const times = [];
for (let i = 0; i < count; i++) {
  const { name, html, want } = statement((flag("--test") ? 7000 : 0) + i, kinds);
  await page.setContent(html);
  const file = await page.pdf({ preferCSSPageSize: true, printBackground: true });
  const start = performance.now();
  const pages = await piecesOf(pdf, { data: new Uint8Array(file) });
  const rows = tableOf(pages);
  const { entries, odd, checked } = rows ? readRows(rows) : { entries: [], odd: 0 };
  times.push(performance.now() - start);
  if (flag("--keep") && want.length < 20) kept.push({ name, want, pages: pages.map((p) => p.map((x) => [x.text, ...[x.x, x.y, x.w, x.h].map((v) => Math.round(v * 10) / 10)])) });
  const left = [...entries];
  let good = 0;
  let named = 0;
  const lost = [];
  for (const w of want) {
    const at = left.findIndex((e) => e.date === w.date && e.amount === w.amount && (e.kind === "expenses") === w.out);
    if (at < 0) { lost.push(w); continue; }
    good++;
    if (plain(left[at].description).startsWith(plain(w.name).slice(0, 12))) named++;
    else if (flag("--wrong")) console.log("   name", w.name, "=>", left[at].description);
    left.splice(at, 1);
  }
  const s = (sums[name] ??= { files: 0, whole: 0, want: 0, good: 0, named: 0, extra: 0, checked: 0, silent: 0 });
  s.files++; s.want += want.length; s.good += good; s.named += named; s.extra += left.length; s.checked += checked ? 1 : 0;
  if (!lost.length && !left.length) s.whole++; else if (checked && !odd) s.silent++;
  if (flag("--wrong") && (lost.length || left.length)) console.log(`${name} #${i}: lost ${JSON.stringify(lost.slice(0, 2))} extra ${JSON.stringify(left.slice(0, 2))}\n   ${rows?.slice(0, 4).map((r) => r.join(" | ")).join("\n   ")}`);
}
await browser.close();
if (flag("--keep")) writeFileSync(process.argv[process.argv.indexOf("--keep") + 1], `${JSON.stringify(kept)}\n`);
console.table(sums);
const all = (key) => Object.values(sums).reduce((n, x) => n + x[key], 0);
console.log(`${all("files")} statements, ${all("whole")} without any mistake. Payments ${all("good")} of ${all("want")}, names ${all("named")}, made up ${all("extra")}. Mistakes the balance did not show: ${all("silent")}. Slowest ${Math.round(Math.max(...times))} ms`);

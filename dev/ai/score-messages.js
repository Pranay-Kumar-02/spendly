// How many bank messages are read right. Usage: node dev/ai/score-messages.js <file> [--wrong]
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { makeSorter } from "../../src/ai/sort.js";
import { understand, understandMessages } from "../../src/ai/talk.js";

export const TODAY = "2026-12-26";
const low = (x) => x.toLowerCase().replace(/[^\p{L}\p{M}\d]+/gu, " ").trim();
export function score(file, sort) {
  const s = { payments: 0, misread: 0, amount: 0, direction: 0, day: 0, name: 0, category: 0, asked: 0, others: 0, left: 0, wrong: [] };
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    if (!line.includes("=>") || line.startsWith("#")) continue;
    const [text, answer] = line.split(" => ");
    const want = answer.split(";").map((x) => x.trim());
    // As in the app: what is not taken for a bank message is read as an ordinary sentence.
    const found = understandMessages(text, { today: TODAY, sort }) ?? { entries: understand(text, { today: TODAY, sort }), skipped: [] };
    const note = (what) => s.wrong.push(`${what}: ${text}\n     -> ${JSON.stringify(found)}`);
    if (want[0] === "none") { s.others++; if (found && !found.entries.length) s.left++; else note("not a payment"); continue; }
    s.payments++;
    const e = found?.entries[0];
    if (!e || found.entries.length > 1 || e.amount !== +want[1]) { if (e) s.misread++; note(e ? "misread" : "not read"); continue; }
    const income = e.label.startsWith("+");
    const right = { amount: e.amount === +want[1], direction: income === (want[0] === "in"), day: e.date === want[3], name: low(e.description) === low(want[2]), category: e.label.replace("+", "") === want[4] };
    for (const [k, ok] of Object.entries(right)) if (ok) s[k]++; else note(k);
    if (!e.sure) s.asked++;
  }
  return s;
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const s = score(process.argv[2], makeSorter(JSON.parse(readFileSync("src/ai/model.json", "utf8"))));
  const part = (n, of) => `${n}/${of} ${((n / of) * 100).toFixed(1)}%`;
  console.log(["amount", "direction", "day", "name", "category"].map((k) => `${k} ${part(s[k], s.payments)}`).join("   "), `  asked about ${s.asked}`);
  console.log(`a wrong amount offered: ${s.misread}`);
  console.log(`left alone (codes, failed, due, offers): ${part(s.left, s.others)}`);
  if (process.argv.includes("--wrong")) console.log(s.wrong.join("\n"));
}

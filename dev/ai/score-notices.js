// How many payment notifications are read right, on made-up ones in notices.txt. Usage: node dev/ai/score-notices.js
import { readFileSync } from "node:fs";
import { learn, makeSorter, understandNotice } from "../../src/ai/talk.js";
import { sortOut } from "../../src/lib/notices.js";

const ai = { understandNotice, learn, sort: makeSorter(JSON.parse(readFileSync("src/ai/model.json", "utf8"))) };
const at = new Date(2026, 11, 24, 13).getTime();
const count = { payments: 0, right: 0, wrong: 0, missed: 0, alone: 0, aloneWrong: 0, others: 0, quiet: 0 };
for (const line of readFileSync("dev/ai/notices.txt", "utf8").split(/\r?\n/)) {
  if (!line || line.startsWith("#")) continue;
  const [from, wanted] = line.split(" => ");
  const [app, sms, title, text] = from.split("|");
  const { add, ask } = sortOut([{ id: "1", app, sms: Boolean(sms), title, text, at }], { seen: [], ask: [] }, { rows: { expenses: [], income: [] }, ai, lesson: null, auto: true, newId: () => "x" });
  const [found] = [...add, ...ask];
  const got = found ? `${found.label.startsWith("+") ? "+" : "-"}${found.amount}` : "nothing";
  const right = got === wanted;
  if (wanted === "nothing") { count.others++; count.quiet += right; }
  else { count.payments++; count[right ? "right" : found ? "wrong" : "missed"]++; }
  if (add.length) { count.alone++; count.aloneWrong += !right; }
  if (!right) console.log(`${got} instead of ${wanted}${add.length ? " (ADDED BY ITSELF)" : ""}: ${title} | ${text}`);
}
console.log(`${count.right} of ${count.payments} payments read, ${count.wrong} wrong, ${count.missed} missed. ${count.quiet} of ${count.others} others left alone. ${count.alone} added without asking, ${count.aloneWrong} of them wrongly.`);

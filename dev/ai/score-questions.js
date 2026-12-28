// How many questions are read rightly. Usage: node dev/ai/score-questions.js [file] [--wrong]
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { alike, ask, settleWords } from "../../src/ai/ask.js";
import { sound } from "../../src/ai/features.js";

export const TODAY = "2026-12-28";
export const load = (file) => readFileSync(file, "utf8").split("\n").map((x) => x.trim()).filter((x) => x && !x.startsWith("#")).map((line) => {
  const [question, what, days = "", about = ""] = line.split("|").map((x) => x.trim());
  return { question, what, days, about };
});
const NEVER = ["subscriptions", "bills", "owed", "afford", "safe", "budget", "balance"];
const same = (text) => text.toLowerCase().split(/\s+/).map(sound).join(" ");
/** What the entries of the made-up person are called: everything the questions ask for, and more. */
const NAMES = "Swiggy Zomato Uber Ola Petrol Netflix Electrician Haircut Cinema Medicine Diwali shopping Lakshmi Electricity Dominos Ramesh School fees Coffee Phone recharge Milk Gym Amazon Chai Mom Auto Cabs Big Bazaar Birthday party Hospital Doctor Priya Wifi Movies Kiran Wedding Mummy Dawai दवाई Current Intiki కూరగాయలు Lunch Dinner out Tea with Ravi Metro card Local market Salary Shoes Rent Water Tickets Payment to Suresh".split(" ").map(sound);
const known = (word) => NAMES.some((name) => alike(word, name));
/** The reading written as in the file. */
export function reading(question, strict = false, today = TODAY) {
  const q = settleWords(ask(question, today), known, today);
  if (!q || (q.loose && strict)) return "";
  const { what, from, to, about } = q;
  const days = NEVER.includes(what) ? "" : from ? `${from}..${to}` : what === "last" ? "" : "all";
  const [[key, value] = []] = Object.entries(about ?? {});
  return [what, days, !about ? "" : about.words && !about.income ? `words:${same(about.words)}` : value === true ? "income" : `${key}:${key === "person" ? same(value) : value}`].join(" | ");
}
export const wanted = ({ what, days, about }) => !what ? "" : [what, days, about.replace(/^(words|person):(.*)$/, (_, k, v) => `${k}:${same(v)}`)].join(" | ");

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const list = load(process.argv[2] || "tests/data/questions.txt");
  const wrong = list.filter((x) => reading(x.question, !x.what) !== wanted(x));
  console.log(`${list.length - wrong.length} of ${list.length} read rightly`);
  if (process.argv.includes("--wrong")) for (const x of wrong) console.log(`${x.question}\n   is   ${reading(x.question)}\n   want ${wanted(x)}`);
}

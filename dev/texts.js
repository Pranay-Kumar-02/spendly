// Keeps the translations honest: finds every text the app shows, drops translations nothing uses, and
// writes how much each language covers. Usage: node dev/texts.js (add --missing hi to list what is missing)
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const FOLDER = "src/i18n/texts";
export function usedTexts(root = "src") {
  const found = new Set();
  for (const f of readdirSync(root, { recursive: true, withFileTypes: true })) {
    if (!f.isFile() || !/\.jsx?$/.test(f.name)) continue;
    const code = readFileSync(`${f.parentPath}/${f.name}`, "utf8");
    for (const [, text] of code.matchAll(/\b(?:t|m|now)\(\s*"((?:[^"\\]|\\.)*)"/g)) found.add(JSON.parse(`"${text}"`));
    if (f.name === "advice.js") for (const [, text] of code.matchAll(/(?:line\(|put\("\w+", )"((?:[^"\\]|\\.)*)"/g)) found.add(text);
    if (f.name === "App.jsx") for (const [, text] of code.matchAll(/tab\("[^"]*", "([^"]*)"/g)) found.add(text);
    if (f.name === "summary.js") for (const [, list] of code.matchAll(/export const (?:CATEGORIES|INCOME_TYPES) = \[(.*?)\]/g)) for (const [, x] of list.matchAll(/"([^"]*)"/g)) found.add(x);
  }
  return [...found].sort();
}
export function coverage(used = usedTexts()) {
  return Object.fromEntries(readdirSync(FOLDER).sort().map((f) => {
    const texts = JSON.parse(readFileSync(`${FOLDER}/${f}`, "utf8"));
    return [f.slice(0, -5), Math.floor((used.filter((x) => texts[x]).length / used.length) * 100)];
  }));
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const used = usedTexts();
  for (const f of readdirSync(FOLDER)) {
    const texts = JSON.parse(readFileSync(`${FOLDER}/${f}`, "utf8"));
    writeFileSync(`${FOLDER}/${f}`, `${JSON.stringify(Object.fromEntries(used.filter((x) => texts[x]).map((x) => [x, texts[x]])), null, 1)}\n`);
  }
  const result = coverage(used);
  writeFileSync("src/i18n/coverage.json", `${JSON.stringify(result, null, 1)}\n`);
  console.log(`${used.length} texts`, result);
  const code = process.argv[process.argv.indexOf("--missing") + 1];
  if (process.argv.includes("--missing")) { const texts = JSON.parse(readFileSync(`${FOLDER}/${code}.json`, "utf8")); console.log(used.filter((x) => !texts[x]).join("\n")); }
}

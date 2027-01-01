// Opens every page and its form in every language on a very small phone, with made-up data and the local
// stand-in database. Looks for English that is left, empty places in a sentence, and words that do not fit.
// Usage: npm run check:languages [-- code,code [folder for pictures]]
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, readdirSync } from "node:fs";
import { chromium } from "playwright-core";
import { createBackend } from "./backend/server.js";
import { phone } from "./phone.js";
import { PERSON, seed } from "./seed.js";
import { serve } from "./site.js";
import { usedTexts } from "./texts.js";

const OUT = "node_modules/.cache/languages";
const codes = process.argv[2]?.split(",") || readdirSync("src/i18n/texts").map((f) => f.replace(".json", ""));
const shots = process.argv[3];
if (shots) mkdirSync(shots, { recursive: true });
const backend = await createBackend();
const base = await backend.listen();
await seed(backend, base);
execFileSync(process.execPath, ["node_modules/vite/bin/vite.js", "build", "--outDir", OUT, "--emptyOutDir", "--logLevel", "error"], { env: { ...process.env, VITE_SUPABASE_URL: base, VITE_SUPABASE_ANON_KEY: "public" } });
const { headers } = JSON.parse(readFileSync("vercel.json", "utf8"));
process.env.SUPABASE_URL = base;
const site = serve(OUT, { headers: JSON.parse(JSON.stringify(headers).replace(/https:\/\/\w+\.supabase\.co/, base)) });
await new Promise((done) => site.listen(0, "127.0.0.1", done));
const url = `http://127.0.0.1:${site.address().port}`;
const browser = await chromium.launch({ channel: "chrome" });
// The page about the developer is his own text, in English.
const PATHS = [...readFileSync("src/routes.jsx", "utf8").matchAll(/"(\/[a-z]*)": \(\)/g)].map((x) => x[1]).filter((x) => x !== "/developer").concat("/no-such-page");
const NAMES = /Spendly|Asha(?: Example)?|asha@example\.test|Pranay Kumar Vonamala|Français|Español|Deutsch|English|Excel|CSV|PDF|JPG|PNG|[CSI]?GST|Chrome|Edge|Safari|Android|Play Store|SIP|SMS|UPI|Allow restricted settings|EMI|ELSS|LIC|NPS|HRA|80CCD|PPF|incometax\.gov\.in|Add to [Hh]ome [Ss]creen|Install|Swiggy|Supabase|Vercel|GitHub|\bPIN\b/g;
const ENTERED = [...readFileSync("dev/seed.js", "utf8").matchAll(/"([A-Z][A-Za-z ]+)"/g)].map((x) => x[1]).sort((a, b) => b.length - a.length); // what the made-up person wrote

/** Runs in the page: every text a person can see or hear, and every place where something does not fit. */
function look() {
  const texts = [document.title], turned = [];
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) if (!walk.currentNode.parentElement.closest("script, style, noscript, .logo")) texts.push(walk.currentNode.data.trim());
  // In a text from right to left the start of a number stays left of its end.
  if (document.documentElement.dir === "rtl") {
    const all = document.createTreeWalker(document.querySelector("main") || document.body, NodeFilter.SHOW_TEXT);
    while (all.nextNode()) for (const x of all.currentNode.data.matchAll(/[−+]?₹?\d[\d.,/-]*\d|[−+]₹?\d/g)) {
      const at = [0, x[0].length - 1].map((i) => { const range = new Range(); range.setStart(all.currentNode, x.index + i); range.setEnd(all.currentNode, x.index + i + 1); return range.getBoundingClientRect(); });
      if (at[0].width && at[0].top === at[1].top && at[0].left > at[1].left) turned.push(`number turned around: ${x[0]}`);
    }
  }
  for (const e of document.querySelectorAll("[aria-label], [placeholder], [title]")) for (const a of ["aria-label", "placeholder", "title"]) if (e.hasAttribute(a)) texts.push(e.getAttribute(a));
  const wrong = turned;
  const width = document.documentElement.clientWidth;
  if (document.documentElement.scrollWidth > width) wrong.push(`sideways scroll of ${document.documentElement.scrollWidth - width}px`);
  const label = (n) => `${n.className || n.tagName}: ${n.textContent.trim().slice(0, 50)}`;
  const slides = (n) => { for (let x = n; x; x = x.parentElement) if (/auto|scroll/.test(getComputedStyle(x).overflowX) && x.scrollWidth > x.clientWidth) return true; };
  for (const n of document.querySelectorAll("h1, h2, h3, p, a, button, label, legend, dt, dd, th, td, summary, small, strong, span")) {
    const r = n.getBoundingClientRect();
    if (r.width < 2 || r.height < 2 || n.closest(".sr, svg, [aria-hidden=true]") || slides(n)) continue;
    if (r.right > width + 1 || r.left < -1) wrong.push(`outside the screen: ${label(n)}`);
    else if (n.scrollWidth > n.clientWidth + 2 && n.clientWidth && getComputedStyle(n).display !== "inline") wrong.push(`cut off: ${label(n)}`);
  }
  for (const n of document.querySelectorAll(".what strong")) if (n.scrollHeight > n.clientHeight + 4) wrong.push(`name cut off: ${label(n)}`);
  return { texts: texts.filter(Boolean), wrong };
}

const problems = [];
async function language(code) {
  const texts = JSON.parse(readFileSync(`src/i18n/texts/${code}.json`, "utf8"));
  const values = new Set(Object.values(texts));
  const latin = ["fr", "es", "de"].includes(code);
  const keys = new Set(usedTexts());
  const context = await browser.newContext({ viewport: { width: 320, height: 640 }, hasTouch: true, reducedMotion: "reduce", timezoneId: "Asia/Kolkata", locale: code === "ar" || latin ? code : `${code}-IN`, serviceWorkers: "block" });
  const own = (x) => ENTERED.reduce((y, name) => y.replaceAll(name, ""), x.replace(NAMES, ""));
  const english = (x) => (latin ? keys.has(x) && !values.has(x) && !ENTERED.includes(x) : /[A-Za-z]{3}/.test(own(x)));
  const check = async (page, where) => {
    const { texts: seen, wrong } = await page.evaluate(look);
    for (const x of seen) if (english(x)) problems.push(`${code} ${where} English: ${x}`); else if (/\{\w+\}|undefined|NaN|Invalid Date|\bM\d\d\b/.test(x)) problems.push(`${code} ${where} broken: ${x}`);
    if (code === "ar") for (const x of seen) if (/\p{Script=Arabic},/u.test(x)) problems.push(`${code} ${where} comma of another script: ${x}`);
    for (const x of wrong) problems.push(`${code} ${where} ${x}`);
    if (shots) await page.screenshot({ path: `${shots}/${code}-${where.slice(1).replaceAll(" ", "-") || "home"}.png`, fullPage: !where.endsWith("form") });
  };
  const open = async () => { const page = await context.newPage(); page.setDefaultTimeout(15000); page.on("pageerror", (e) => problems.push(`${code} ${e.message}`)); return page; };
  const first = await open();
  await first.goto(`${url}/login`);
  await first.waitForSelector("form");
  await first.waitForTimeout(300);
  await check(first, "/login");
  const [lang, dir] = await first.evaluate(() => [document.documentElement.lang, document.documentElement.dir || "ltr"]);
  if (lang !== code || dir !== (code === "ar" ? "rtl" : "ltr")) problems.push(`${code} a phone in this language gets "${lang}", ${dir}`);
  await first.fill('input[type="email"]', PERSON.email);
  await first.fill('input[type="password"]', PERSON.password);
  await first.click("form button");
  await first.waitForSelector(".today");
  const left = [...PATHS];
  await Promise.all([first, await open()].map(async (page) => {
    while (left.length) {
      const path = left.shift();
      await page.goto(url + path);
      await page.waitForSelector("h1");
      await page.waitForLoadState("networkidle");
      await check(page, path);
      const form = page.locator(".main button.main-action:visible:not([disabled]):not([type=submit])");
      if (await form.count()) { await form.first().click(); await page.locator("dialog[open]").waitFor(); await check(page, `${path} form`); }
    }
  }));
  // What only the Android app shows: the switch for payment notifications, and the list of those to check
  const app = await open();
  await app.addInitScript(phone, { allowed: false });
  await app.goto(`${url}/settings`);
  await app.locator(".switch", { hasText: texts["Read payment notifications"] }).click();
  await app.locator("dialog[open]").waitFor();
  await check(app, "/settings notices form");
  await app.getByRole("button", { name: texts["Switch on"], exact: true }).click();
  await app.locator("dialog").waitFor({ state: "detached" });
  await app.evaluate(() => { sessionStorage.removeItem("allowed"); document.dispatchEvent(new Event("visibilitychange")); });
  await app.getByText(texts["Your phone does not allow it yet."]).waitFor();
  await check(app, "/settings notices");
  await app.goto(`${url}/`);
  await app.waitForSelector(".today");
  await app.evaluate((at) => ["Your A/c XX1234 is debited for Rs 700.00. Avl Bal Rs 2,000", "Dear Customer, payment of INR 8,000 has been credited to your HDFC Bank Credit Card 4455"].forEach((text, i) => window.pretendNotice({ id: String(i), app: "sms", sms: true, title: "VM-HDFCBK", text, at: at + i })), Date.now() + 1000);
  await app.getByText(texts["Money moved, not spent"]).waitFor();
  await check(app, "/ notices");
  await context.close();
}
const queue = [...codes];
await Promise.all(Array.from({ length: 4 }, async () => { while (queue.length) { const code = queue.shift(); await language(code).catch((e) => problems.push(`${code} ${e.message.split("\n")[0]}`)); } }));
await Promise.race([browser.close(), new Promise((done) => setTimeout(done, 5000))]);
site.close();
await backend.close();
console.log(problems.length ? [...new Set(problems)].sort().join("\n") : `No problems on ${PATHS.length + 1} pages in ${codes.length} languages.`);
process.exit(problems.length ? 1 : 0);

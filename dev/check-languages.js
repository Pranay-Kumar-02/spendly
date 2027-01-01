// Opens every page and its form in every language on a very small phone, with made-up data and the local
// stand-in database. Looks for English that is left, empty places in a sentence, and words that do not fit.
// Usage: npm run check:languages [-- code,code [folder for pictures]]
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, readdirSync } from "node:fs";
import { chromium } from "playwright-core";
import { createBackend } from "./backend/server.js";
import { phone } from "./phone.js";
import { lockedPdf } from "./ai/locked.js";
import { PERSON, seed } from "./seed.js";
import { serve } from "./site.js";
import { usedTexts } from "./texts.js";

const codes = process.argv[2]?.split(",") || readdirSync("src/i18n/texts").map((f) => f.replace(".json", ""));
const OUT = `node_modules/.cache/languages/${codes.join("-")}`; // its own place, so several runs with different languages can go at the same time
const shots = process.argv[3];
if (shots) mkdirSync(shots, { recursive: true });
const backend = await createBackend();
const base = await backend.listen();
await seed(backend, base);
backend.google.push({ email: PERSON.email, name: PERSON.name }); // so the button for it is there too
execFileSync(process.execPath, ["node_modules/vite/bin/vite.js", "build", "--outDir", OUT, "--emptyOutDir", "--logLevel", "error"], { env: { ...process.env, VITE_SUPABASE_URL: base, VITE_SUPABASE_ANON_KEY: "public" } });
const { headers } = JSON.parse(readFileSync("vercel.json", "utf8"));
process.env.SUPABASE_URL = base;
const site = serve(OUT, { headers: JSON.parse(JSON.stringify(headers).replace(/https:\/\/\w+\.supabase\.co/, base)) });
await new Promise((done) => site.listen(0, "127.0.0.1", done));
const url = `http://127.0.0.1:${site.address().port}`;
const browser = await chromium.launch({ channel: "chrome" });
// The page about the developer is his own text, in English.
const PATHS = [...readFileSync("src/routes.jsx", "utf8").matchAll(/"(\/[a-z]*)": \(\)/g)].map((x) => x[1]).filter((x) => x !== "/developer").concat("/no-such-page");
const NAMES = /Spendly|Google|[0-9A-F]{4}(?:-[0-9A-F]{4}){2}|Asha(?: Example)?|asha@example\.test|asha@gm(?:ia|ai)l\.com|Pranay Kumar Vonamala|Français|Español|Deutsch|English|Excel|CSV|PDF|JPG|PNG|[CSI]?GST|Chrome|Edge|Safari|Android|Play Store|SIP|SMS|OTP|UPI|Allow restricted settings|EMI|CTC|ELSS|LIC|NPS|HRA|PAN|80CCD|PPF|incometax\.gov\.in|Add to [Hh]ome [Ss]creen|Install|Swiggy|Supabase|Gmail|Vercel|GitHub|\bPIN\b|(?:name|asha)@bank/g;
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
      if (at[0].width && at[0].top === at[1].top && at[0].left > at[1].left) turned.push(`number turned around: ${x[0]} in ${all.currentNode.data.slice(0, 40)}, ${all.currentNode.parentElement.outerHTML.slice(0, 60)}`);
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

// Questions that lead to every kind of answer. The person typed them, so they stay as they are.
const QUESTIONS = ["How much did I spend on food last month?", "Can I afford a phone for 20000?", "can i afford a phone", "how much did i spend this month", "how much did i earn this year", "show my biggest expense", "when did i last pay rent", "what is my balance", "how much budget is left", "who owes me", "which bills are due", "what are my subscriptions", "average spending per day last month", "average spending per month this year", "did i spend more this month than last month", "how much did i save last month", "where does my money go", "how much did i spend on zebra", "what is the weather today"];
const BILL = ["Apollo Pharmacy", "Date: 05/11/2026", "Tablets  80.00", "Total  80.00"];
const STATEMENT = [["Date", "Narration", "Withdrawal", "Deposit", "Balance"], ["01/12/2026", "Lunch", "250.00", "", "9,750.00"], ["02/12/2026", "Salary", "", "50,000.00", "59,750.00"], ["03/12/2026", "CREDIT CARD PAYMENT", "750.00", "", "59,000.00"], ["04/12/2026", "Lunch", "10.00", "", "58,000.00"], ["05/12/2026", "Lunch", "100.00", "", "57,900.00"]].map((row) => row.map((x, i) => [[40, 120, 330, 410, 490][i], x]).filter(([, x]) => x));
const drawn = (page, lines) => page.evaluate(async (list) => {
  const c = new OffscreenCanvas(900, 1000), pen = c.getContext("2d");
  pen.fillStyle = "#fff"; pen.fillRect(0, 0, 900, 1000); pen.fillStyle = "#111"; pen.font = "44px Arial"; pen.direction = "ltr"; pen.textAlign = "left";
  list.forEach((x, i) => x.split("  ").forEach((part, k) => pen.fillText(part, 60 + k * 560, 140 + i * 110)));
  return Array.from(new Uint8Array(await (await c.convertToBlob({ type: "image/png" })).arrayBuffer()));
}, lines).then((bytes) => ({ name: "bill.png", mimeType: "image/png", buffer: Buffer.from(bytes) }));

const problems = [];
async function language(code) {
  const texts = JSON.parse(readFileSync(`src/i18n/texts/${code}.json`, "utf8"));
  const values = new Set(Object.values(texts));
  const latin = ["fr", "es", "de"].includes(code);
  const keys = new Set(usedTexts());
  const context = await browser.newContext({ viewport: { width: 320, height: 640 }, hasTouch: true, reducedMotion: "reduce", timezoneId: "Asia/Kolkata", locale: code === "ar" || latin ? code : `${code}-IN`, serviceWorkers: "block" });
  const own = (text) => [...QUESTIONS, ...BILL].reduce((y, asked) => y.replaceAll(asked, ""), text.replace(/[\u2066-\u2069]/g, "")).replace(/ATM|zebra|bank\.pdf|CREDIT CARD PAYMENT/g, "");
  const ours = (x) => ENTERED.reduce((y, name) => y.replaceAll(name, ""), x.replace(NAMES, ""));
  const english = (x) => (latin ? keys.has(x) && !values.has(x) && !ENTERED.includes(x) && !QUESTIONS.includes(x) : /[A-Za-z]{3}/.test(ours(own(x))));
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
  // A mistyped address, the code for a new account with a mistake, and the code for a new password
  await first.getByRole("tab").nth(1).click();
  await first.locator("form input").nth(0).fill("Asha Example");
  await first.fill('input[type="email"]', "asha@gmial.com");
  await first.fill('input[type="password"]', PERSON.password);
  await first.locator("form .link").waitFor();
  await check(first, "/login mistyped");
  await first.fill('input[type="email"]', PERSON.email);
  await first.click("form button[type=submit]");
  await first.locator("input.code").waitFor();
  await check(first, "/login code");
  await first.fill("input.code", "111111");
  await first.click("form button[type=submit]");
  await first.locator(".form-error").waitFor();
  await check(first, "/login wrong code");
  await first.locator(".login-links .link").last().click();
  await first.locator(".login-links .link").first().click();
  await first.fill('input[type="email"]', PERSON.email);
  await check(first, "/login forgot");
  await first.click("form button[type=submit]");
  await first.locator("input.code").waitFor();
  await check(first, "/login new password");
  await first.locator(".login-links .link").last().click();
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
  // The welcome guide, step by step
  const guide = await open();
  await guide.goto(`${url}/settings`);
  await guide.getByRole("button", { name: texts["Open the welcome guide"], exact: true }).click();
  for (const step of [1, 2, 3, 4]) {
    await guide.getByText(new RegExp(texts["Step {step} of {count}"].replace("{step}", ".?" + step + ".?").replace("{count}", ".?4.?"))).waitFor();
    if (step === 2) await guide.locator("dialog input").first().fill("50000");
    await check(guide, `/settings guide ${step} form`);
    await guide.locator("dialog .main-action").click();
  }
  await guide.locator(".welcome .lines .what").first().waitFor();
  await check(guide, "/settings guide 5 form");
  // The windows behind the first button, every kind of answer, and a bill that is read
  const more = await open();
  const named = (key) => more.getByRole("button", { name: texts[key], exact: true });
  await more.goto(`${url}/accounts`);
  await named("Move money").click();
  await more.locator("dialog[open]").waitFor();
  await more.locator("dialog[open] select").nth(1).selectOption({ index: 0 });
  await more.locator("dialog button[type=submit]").click();
  await check(more, "/accounts move form");
  await more.goto(`${url}/advisor`);
  for (const question of QUESTIONS) {
    const before = await more.locator(".bubble").count();
    await more.getByLabel(texts["Ask about your money"], { exact: true }).fill(question);
    await more.keyboard.press("Enter");
    await more.waitForFunction((n) => document.querySelectorAll(".bubble").length > n, before);
  }
  await check(more, "/advisor answers");
  await more.goto(`${url}/`);
  await more.waitForSelector(".today");
  for (const [where, lines, text] of [["empty", [], "No writing was found in this picture. Take the photo from closer, in good light."], ["bill", BILL, "Compare it with the bill before you save."], ["unsure", ["Cafe", "340.00  120.00"], "The amount is not certain. Compare it with the bill."]]) {
    if (!(await more.locator("dialog[open]").count())) await more.getByRole("button", { name: texts["Scan a bill"] }).click();
    await more.getByLabel(texts["Choose a picture"], { exact: false }).first().setInputFiles(await drawn(more, lines));
    await more.locator("dialog").getByText(texts[text]).waitFor({ timeout: 60000 });
    await check(more, `/ scan ${where} form`);
  }
  // A free trial, the expenses of a trip, a statement with a password, and the story of a month
  await more.goto(`${url}/subscriptions`);
  await named("Add free trial").click();
  await more.locator("dialog[open]").waitFor();
  await check(more, "/subscriptions trial form");
  await more.goto(`${url}/trips`);
  await named("Choose expenses").first().click();
  await more.locator("dialog[open]").waitFor();
  await check(more, "/trips choose form");
  await more.goto(`${url}/family`);
  for (const key of ["Change", "Invite somebody", "Choose expenses", "Choose", "Leave the family budget"]) {
    await named(key).first().click();
    await more.locator("dialog[open]").waitFor();
    await check(more, `/family ${key} form`);
    await more.keyboard.press("Escape");
    await more.locator("dialog[open]").waitFor({ state: "detached" });
  }
  // The days of a person and of a delivery, paying, fuel and another cost, and a renewal
  const opens = async (path, key, name, n = 0) => {
    await more.goto(url + path);
    await more.locator(".cards .row-actions button", { hasText: texts[key].split("{")[0] }).nth(n).click();
    await more.locator("dialog[open]").waitFor();
    await check(more, `${path} ${name} form`);
  };
  await opens("/helpers", "Days", "person");
  await opens("/helpers", "Days", "delivery", 1);
  await more.goto(`${url}/helpers`);
  await more.locator(".cards .row-actions .main-action").first().click();
  await more.locator("dialog[open]").waitFor();
  await check(more, "/helpers pay form");
  await opens("/vehicles", "Add fuel", "fuel");
  await opens("/vehicles", "Add another cost", "cost");
  await opens("/renewals", "Renewed", "renew");
  await opens("/wishes", "Bought it", "bought");
  // Paying for the shopping, details for rent receipts with a mistake and without, and money that comes back
  await more.goto(`${url}/shopping`);
  for (const n of [0, 1]) await more.locator(".pick input").nth(n).check();
  await more.locator(".row-actions .main-action").click();
  await more.locator("dialog[open]").waitFor();
  await check(more, "/shopping bought form");
  await more.goto(`${url}/rent`);
  await named("Enter the rent details").click();
  const details = more.locator("dialog[open]");
  await details.getByLabel(texts["Landlord's name"]).fill("Meena");
  await details.getByLabel(texts["Address of the home"]).fill("12");
  await details.getByLabel(texts["Landlord's PAN"]).fill("12");
  await details.locator("button[type=submit]").click();
  await details.locator(".error").first().waitFor();
  await check(more, "/rent details form");
  await details.getByLabel(texts["Landlord's PAN"]).fill("");
  await details.locator("button[type=submit]").click();
  await details.waitFor({ state: "detached" });
  await more.locator(".main .with-unit input").nth(0).fill("50000");
  await more.locator(".main .with-unit input").nth(1).fill("20000");
  await more.locator(".main .with-unit input").nth(2).fill("16000");
  await more.locator(".today").waitFor();
  await check(more, "/rent result");
  await more.goto(`${url}/expenses`);
  await more.locator(".cards .icon-button").first().click();
  await named("Money comes back").click();
  await more.locator("dialog[open]").getByText(texts["Who pays it back?"]).waitFor();
  await check(more, "/expenses refund form");
  // A new category, the notes in the purse, two packs, and a backup of another account
  await more.goto(`${url}/budget`);
  await named("New category").click();
  await more.locator("dialog[open]").waitFor();
  await more.locator("dialog[open] button[type=submit]").click();
  await more.locator("dialog[open] .error").first().waitFor();
  await check(more, "/budget category form");
  await more.goto(`${url}/accounts`);
  await named("Count your cash").first().click();
  await more.locator("dialog[open] input[name=\"500\"]").fill("1");
  await more.locator("dialog[open] .choices").waitFor();
  await check(more, "/accounts count form");
  await more.goto(`${url}/shopping`);
  for (const n of [0, 1]) for (const i of [0, 1]) await more.locator(".packs > div").nth(n).locator("input").nth(i).fill(String(5 + n * 3 + i * 4));
  await named("Add a third pack").click();
  await check(more, "/shopping packs");
  await more.goto(`${url}/settings`);
  const [backup] = await Promise.all([more.waitForEvent("download"), named("Save a backup").click()]);
  const file = JSON.parse(readFileSync(await backup.path(), "utf8"));
  file.person = file.person.replace(/^.{8}/, "00000000"); // as if it came from another account
  file.rows.expenses.push({ id: "x" });
  await more.locator('input[accept*="json"]').setInputFiles({ name: "b.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(file)) });
  await more.locator("dialog[open]").waitFor();
  await check(more, "/settings restore form");
  await more.goto(`${url}/import`);
  await more.setInputFiles("input[type=file]", { name: "bank.pdf", mimeType: "application/pdf", buffer: lockedPdf(STATEMENT, "asha1990") });
  const secret = more.locator("input[type=password]");
  await secret.fill("no");
  await more.locator(".main form button[type=submit]").click();
  await more.getByText(texts["This password does not open the file."]).waitFor();
  await check(more, "/import locked");
  await secret.fill("asha1990");
  await more.locator(".main form button[type=submit]").click();
  await more.getByText(texts["Check this amount"]).waitFor();
  await check(more, "/import lines");
  await more.goto(`${url}/reports`);
  await more.getByRole("button", { name: texts.Earlier, exact: true }).click();
  await more.getByRole("button", { name: texts["Story of the month"] }).click();
  await more.locator("dialog[open]").waitFor();
  await check(more, "/reports story form");
  const further = more.locator(".story .main-action").and(named("Next"));
  while (await further.count()) { const at = await more.locator(".story-dots .now").evaluate((n) => [...n.parentElement.children].indexOf(n)); await further.click(); await more.waitForFunction((n) => [...document.querySelectorAll(".story-dots span")].findIndex((x) => x.className === "now") !== n, at); }
  await check(more, "/reports story end form");
  await more.goto(`${url}/reports`);
  await more.getByRole("tab").nth(2).click();
  await more.getByRole("button", { name: texts["Story of the year"] }).click();
  await more.locator("dialog[open]").waitFor();
  await check(more, "/reports year form");
  // Being paid by UPI, entries that are ticked, a month without entries, a habit that is cut, and a recurring deposit
  await more.goto(`${url}/upi`);
  const upi = more.locator(".main form");
  await upi.locator("input").fill("asha");
  await upi.locator("button[type=submit]").click();
  await upi.locator(".error").waitFor();
  await check(more, "/upi mistake");
  await upi.locator("input").fill("asha@bank");
  await upi.locator("button[type=submit]").click();
  await more.locator(".qr").waitFor();
  await more.locator(".main .with-unit input").fill("1250");
  await check(more, "/upi code");
  await more.goto(`${url}/split`);
  await more.locator(".cards .row-actions button", { hasText: texts["QR code"] }).first().click();
  await more.locator("dialog[open] .qr").waitFor();
  await check(more, "/split code form");
  await more.goto(`${url}/expenses`);
  await named("Select several").click();
  for (const n of [0, 1]) await more.locator(".cards input").nth(n).check();
  await check(more, "/expenses several");
  await more.locator(".several .main-action").click();
  await more.locator("dialog[open] button[type=submit]").click();
  await more.locator("dialog[open]").getByText(texts["Choose what should change."]).waitFor();
  await check(more, "/expenses change several form");
  await more.keyboard.press("Escape");
  await more.locator(".several .danger").click();
  await more.locator("dialog[open]").waitFor();
  await check(more, "/expenses delete several form");
  await more.goto(`${url}/needs`);
  for (let n = 0; n < 14; n++) await more.getByRole("button", { name: texts.Earlier, exact: true }).click();
  await more.getByText(texts["Nothing in this month"]).waitFor();
  await check(more, "/needs nothing");
  await more.goto(`${url}/habits`);
  await more.locator(".habit button").nth(1).click();
  await more.getByText(texts["You would keep in a year"]).waitFor();
  await check(more, "/habits half");
  await more.goto(`${url}/deposits`);
  await more.getByRole("tab").nth(1).click();
  await more.locator(".main select").selectOption("30");
  await check(more, "/deposits monthly");
  await more.locator(".main .with-end input").first().fill("50");
  await check(more, "/deposits mistake");
  // What Home shows, favourites, the calculators with mistakes, and a plan for a card and a loan
  await more.goto(`${url}/more`);
  await named("Choose").click();
  await more.locator("dialog[open]").waitFor();
  for (const n of [5, 6, 9, 17, 29]) await more.locator("dialog[open] input").nth(n).check();
  await check(more, "/more favourites form");
  await more.locator("dialog[open] .main-action").click();
  await check(more, "/more favourites");
  const longer = more.locator(".menu .choose button");
  while (await longer.count()) await longer.first().click();
  await check(more, "/more open");
  await more.goto(`${url}/`);
  await named("Choose what Home shows").click();
  await more.locator("dialog[open] input").first().uncheck();
  await check(more, "/ choose form");
  await more.goto(`${url}/salary`);
  await more.locator(".main .with-unit input").nth(1).fill("50000");
  await more.locator(".main select").selectOption("limit");
  await more.locator(".main .with-unit input").nth(3).fill("900");
  await check(more, "/salary bonus");
  await more.locator(".main .with-unit input").nth(2).fill("9000");
  await more.locator(".main .error").waitFor();
  await check(more, "/salary mistake");
  await more.goto(`${url}/emi`);
  for (const [price, name] of [["30235", "even"], ["40000", "cheaper"], ["100", "mistake"]]) { await more.locator(".main .with-unit input").first().fill(price); await check(more, `/emi ${name}`); }
  await more.goto(`${url}/chit`);
  await more.locator(".main .with-end input").nth(1).fill("1");
  await check(more, "/chit first");
  await more.locator(".main .with-end input").nth(1).fill("99");
  await more.locator(".main .error").waitFor();
  await check(more, "/chit mistake");
  await more.goto(`${url}/debts`);
  const owe = async (open, values) => { await open.click(); for (const [name, value] of Object.entries(values)) await more.locator(`dialog[open] input[name=${name}]`).fill(value); await more.locator("dialog[open] button[type=submit]").click(); await more.locator("dialog[open]").waitFor({ state: "detached" }); };
  await owe(more.locator(".main .lines .button").first(), { rate: "42", pay: "2500" });
  await owe(more.locator(".actions .main-action"), { name: "Ravi", left: "90000", rate: "12", pay: "600" });
  await check(more, "/debts endless");
  await more.locator(".main .with-unit input").fill("4000");
  await more.locator(".today").waitFor();
  await check(more, "/debts plan");
  await more.getByRole("tab").nth(1).click();
  await check(more, "/debts small");
  await more.locator(".actions .main-action").click();
  await more.locator("dialog[open] button[type=submit]").click();
  await more.locator("dialog[open] .error").first().waitFor();
  await check(more, "/debts form");
  // Everything that can be found, a group with a payment that was for some of them, and a goal for quiet days
  await more.goto(`${url}/more`);
  const box = more.locator("input[type=search]");
  await box.fill("ravi");
  await more.locator(".main .cards").first().waitFor();
  await check(more, "/more found");
  await box.fill("zebra");
  await more.getByText(texts["Nothing matches"]).waitFor();
  await check(more, "/more nothing");
  await more.goto(`${url}/group`);
  await more.locator(".find input").fill("Ravi, Meena");
  await more.locator(".find button").click();
  await more.locator(".actions .main-action").click();
  const paid = more.locator("dialog[open]");
  await paid.locator("input[name=amount]").fill("900");
  for (const n of [0, 1, 2]) await paid.locator(".choices button").nth(n).click();
  await paid.locator("button[type=submit]").click();
  await paid.locator(".form-error").waitFor();
  await check(more, "/group nobody form");
  for (const n of [0, 1]) await paid.locator(".choices button").nth(n).click();
  await check(more, "/group payment form");
  await paid.locator("button[type=submit]").click();
  await paid.waitFor({ state: "detached" });
  await check(more, "/group list");
  await more.locator("li .icon-button").and(more.getByRole("button", { name: texts["QR code for {name}"].split("{name}").find((x) => x.trim()).trim() })).first().click();
  await paid.locator(".qr").waitFor();
  await check(more, "/group code form");
  await more.keyboard.press("Escape");
  await paid.waitFor({ state: "detached" });
  await named("Save in Spendly").click();
  await paid.waitFor();
  await check(more, "/group save form");
  await paid.locator("button[type=submit]").click();
  await more.locator(".main .notice").first().waitFor();
  await check(more, "/group saved");
  await named("Start a new group").click();
  await paid.waitFor();
  await check(more, "/group clear form");
  await more.goto(`${url}/calendar`);
  await more.locator(".choices button").nth(4).click();
  await check(more, "/calendar goal");
  // What only the Android app shows: the switch for payment notifications, and the list of those to check
  const app = await open();
  await app.addInitScript(phone, { allowed: false });
  await app.goto(`${url}/settings`);
  await app.locator(".switch", { hasText: texts["Evening reminder"] }).click();
  await app.getByText(texts["Your phone does not allow notifications from Spendly. Allow them in the phone's settings."]).waitFor();
  await check(app, "/settings evening");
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
  await app.evaluate(() => localStorage.setItem("spendly-lock", JSON.stringify({ salt: "s", hash: "h", wrong: 0, until: 0, finger: true })));
  await app.goto(`${url}/settings`);
  await app.locator(".switch", { hasText: texts["Fingerprint or face"] }).waitFor();
  await check(app, "/settings finger");
  await app.evaluate(() => sessionStorage.setItem("finger", "no"));
  await app.goto(`${url}/`);
  await app.getByText(texts["Use fingerprint or face"]).waitFor();
  await check(app, "/ lock");
  await context.close();
}
const queue = [...codes];
await Promise.all(Array.from({ length: 4 }, async () => { while (queue.length) { const code = queue.shift(); await language(code).catch((e) => problems.push(`${code} ${e.message.split("\n")[0]} ${e.stack.match(/check-languages\.js:\d+/)?.[0] || ""}`)); } }));
await Promise.race([browser.close(), new Promise((done) => setTimeout(done, 5000))]);
site.close();
await backend.close();
console.log(problems.length ? [...new Set(problems)].sort().join("\n") : `No problems on ${PATHS.length + 1} pages in ${codes.length} languages.`);
process.exit(problems.length ? 1 : 0);

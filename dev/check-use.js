// Uses the built site in Chrome like a person would, with the local stand-in database and made-up data,
// and stops at the first thing that is not as it should be. Usage: node dev/check-use.js [part of a name]
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { chromium } from "playwright-core";
import { addDays, addMonths, daysInMonth, monthOf } from "../src/lib/dates.js";
import { createBackend } from "./backend/server.js";
import { phone } from "./phone.js";
import { PERSON, seed } from "./seed.js";
import { serve } from "./site.js";

const ONE = 54390; // the backends of the parts run on fixed ports, because the address is built in
const OUT = "node_modules/.cache/use";
execFileSync(process.execPath, ["node_modules/vite/bin/vite.js", "build", "--outDir", OUT, "--emptyOutDir", "--logLevel", "error"], { env: { ...process.env, VITE_SUPABASE_URL: `http://127.0.0.1:${ONE}`, VITE_SUPABASE_ANON_KEY: "public" } });
const { headers } = JSON.parse(readFileSync("vercel.json", "utf8"));
const browser = await chromium.launch({ channel: "chrome" });
const backend = await createBackend();
const base = await backend.listen(ONE);
process.env.SUPABASE_URL = base;
const site = serve(OUT, { headers: JSON.parse(JSON.stringify(headers).replace(/https:\/\/\w+\.supabase\.co/, base)) });
await new Promise((done) => site.listen(54391, "127.0.0.1", done));
const url = "http://127.0.0.1:54391";
let people = 0;

async function open({ email = `p${++people}@example.test`, now, timezoneId = "Asia/Kolkata", serviceWorkers = "block", make = true, locale = "en-IN", android } = {}) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, reducedMotion: "reduce", timezoneId, locale, serviceWorkers, acceptDownloads: true });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  page.failures = [];
  if (android) await page.addInitScript(phone, android);
  page.on("pageerror", (e) => page.failures.push(e.message));
  if (now) await page.clock.setFixedTime(new Date(now));
  let id;
  if (make) {
    const r = await fetch(`${base}/auth/v1/signup`, { method: "POST", body: JSON.stringify({ email, password: PERSON.password, data: { display_name: "Asha Example" } }) });
    id = (await r.json()).user.id;
  }
  await page.goto(`${url}/login`);
  await page.fill('input[type="email"]', email);
  await page.fill('input[type="password"]', PERSON.password);
  await page.click("form button");
  await page.waitForSelector(".today");
  return { page, context, id, email, sql: (text, values = [id]) => backend.db.query(text, values).then((r) => r.rows) };
}
const see = (page, text, options = {}) => page.getByText(text, options).first().waitFor();
const go = async (page, path) => { await page.goto(url + path); await page.waitForSelector("h1"); await page.waitForLoadState("networkidle"); };
const add = async (page, amount, { category, date } = {}) => {
  await page.getByRole("button", { name: "Add expense or income" }).click();
  await page.getByLabel("Amount").fill(amount);
  if (category) await page.locator("dialog").getByLabel("Category").selectOption(category);
  if (date) await page.getByLabel("Date").fill(date);
  await page.locator("dialog button[type=submit]").click();
};
const now = new Date();
const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(now);

const parts = {
  "the Android app turns payment notifications into entries, once each, and leaves the rest alone": async () => {
    const at = now.getTime() + 1000;
    const { page, sql, context, id } = await open({ android: { allowed: false } });
    await backend.db.query("insert into expenses (user_id, amount, description, category, date) values ($1, 90, 'Tea with Ravi', 'Food', $2)", [id, addDays(today, -40)]); // knowing the name must not change the direction
    await go(page, "/settings");
    await page.getByText("Read payment notifications").click();
    await see(page, "Codes, chats and all other apps are left out.");
    await page.getByRole("button", { name: "Switch on" }).click();
    await page.locator("dialog").waitFor({ state: "detached" });
    await go(page, "/");
    const send = (one) => page.evaluate((x) => window.pretendNotice(x), one);
    const swiggy = { id: "1", app: "sms", sms: true, title: "VM-HDFCBK", text: "Rs.340.00 debited from A/c XX1234 to SWIGGY via UPI Ref 635912345678", at };
    await send(swiggy);
    await see(page, "Added from notifications: 1");
    await send({ id: "2", app: "com.phonepe.app", title: "Paid ₹340", text: "Paid ₹340 to Swiggy", at: at + 5000 }); // the same payment
    await send({ id: "3", app: "sms", sms: true, title: "VM-HDFCBK", text: "482913 is your OTP for a payment of Rs 340", at: at + 6000 });
    await send(swiggy);
    await send({ id: "4", app: "com.phonepe.app", title: "Payment Received", text: "Received ₹500 from Ravi Kumar", at: at + 7000 });
    await see(page, "From your notifications");
    await page.reload(); // what waits is still there
    await see(page, "From your notifications");
    assert.deepEqual(await sql("select amount::int a, category c, description d from expenses where user_id = $1 and amount <> 90"), [{ a: 340, c: "Food", d: "Swiggy" }]);
    await page.getByLabel("Category of Ravi Kumar").selectOption("+Freelance");
    await page.getByRole("button", { name: "Add 1 entry" }).click();
    await see(page, "Entries added: 1");
    await page.getByText("From your notifications").waitFor({ state: "detached" });
    assert.deepEqual(await sql("select amount::int a, type t, description d from income where user_id = $1"), [{ a: 500, t: "Freelance", d: "Ravi Kumar" }]);
    return [page, context];
  },
  "a dinner is split with friends, one is reminded, and a payment settles the share": async () => {
    const { page, sql, context, email } = await open({ android: { allowed: true } });
    const spent = () => sql("select amount::float a, category c, description d from expenses where user_id = $1 order by amount");
    const shares = () => sql("select person p, amount::float a, owed_to_me o, settled s from shares where user_id = $1 order by person, amount");
    await add(page, "1200", { category: "Food" });
    await see(page, "₹1,200 saved");
    await go(page, "/expenses");
    await page.getByRole("button", { name: "Change Food" }).click();
    await page.getByRole("button", { name: "Split with friends" }).click();
    await page.getByLabel("With whom?").fill("Ravi 1200, Asha");
    await page.locator("dialog button[type=submit]").click();
    await see(page, "These shares leave nothing for you");
    await page.getByLabel("With whom?").fill("Ravi 500, Asha");
    await page.getByLabel("Note").fill("Dinner");
    await page.locator("dialog button[type=submit]").click();
    await see(page, "Split. Your share is ₹350.");
    assert.deepEqual(await spent(), [{ a: 350, c: "Food", d: "Dinner" }]);
    assert.deepEqual(await shares(), [{ p: "Asha", a: 350, o: true, s: false }, { p: "Ravi", a: 500, o: true, s: false }]);
    await go(page, "/split");
    await see(page, "₹850");
    await page.getByRole("button", { name: "Someone paid for you" }).click();
    await page.getByLabel("Who paid?").fill("Meena");
    await page.getByLabel("Your share").fill("90");
    await page.locator("dialog button[type=submit]").click();
    await page.locator("dialog").waitFor({ state: "detached" });
    await see(page, "Meena");
    assert.deepEqual((await shares())[1], { p: "Meena", a: 90, o: false, s: false });
    const card = (name) => page.locator("ul.cards > li").filter({ hasText: name });
    await card("Ravi").getByRole("button", { name: "Send a reminder" }).click();
    await page.waitForFunction(() => window.shared === "Hi Ravi, ₹500 is still open for: Dinner");
    const desk = await open({ email, make: false }); // a browser that cannot share copies it
    await desk.page.addInitScript(() => { Object.defineProperty(navigator, "share", { value: undefined }); Object.defineProperty(navigator, "clipboard", { value: { writeText: async (x) => { window.copied = x; } } }); });
    await go(desk.page, "/split");
    await desk.page.locator("ul.cards > li").filter({ hasText: "Ravi" }).getByRole("button", { name: "Send a reminder" }).click();
    await see(desk.page, "Copied. Paste it into a chat.");
    assert.equal(await desk.page.evaluate(() => window.copied), "Hi Ravi, ₹500 is still open for: Dinner");
    await desk.context.close();
    await card("Asha").getByRole("button", { name: "Mark as paid" }).click();
    await see(page, "Settled with Asha");
    await page.getByRole("button", { name: "Undo" }).click();
    await card("Asha").getByRole("button", { name: "Mark as paid" }).waitFor();
    assert.equal((await shares()).some((x) => x.s), false);
    // Ravi pays back: the notification settles the share and is no income.
    await go(page, "/settings");
    await page.getByText("Read payment notifications").click();
    await page.getByRole("button", { name: "Switch on" }).click();
    await page.locator("dialog").waitFor({ state: "detached" });
    await go(page, "/");
    await page.evaluate((at) => window.pretendNotice({ id: "9", app: "com.phonepe.app", title: "Payment Received", text: "Received ₹500 from Ravi Kumar", at }), Date.now() + 1000);
    await see(page, "Settles a shared bill");
    await page.getByRole("button", { name: "Add 1 entry" }).click();
    await see(page, "Shared bills settled: 1");
    assert.deepEqual((await shares()).filter((x) => x.s).map((x) => x.p), ["Ravi"]);
    assert.equal((await sql("select 1 from income where user_id = $1")).length, 0);
    return [page, context];
  },
  "money that is lent waits, and a part of it can come back": async () => {
    const { page, sql, context } = await open();
    await go(page, "/split");
    await page.getByRole("button", { name: "Lent or borrowed" }).click();
    await page.getByLabel("Amount").fill("2000");
    await page.getByLabel("Who?").fill("Kiran");
    await page.locator("dialog button[type=submit]").click();
    await page.locator("dialog").waitFor({ state: "detached" });
    await page.getByRole("button", { name: "Part payment", exact: true }).click();
    await see(page, "₹2,000 is open with Kiran.");
    await page.getByLabel("Amount").fill("2500");
    await page.locator("dialog button[type=submit]").click();
    await see(page, "This is more than what is open.");
    await page.getByLabel("Amount").fill("500");
    await page.locator("dialog button[type=submit]").click();
    await see(page, "₹1,500");
    assert.deepEqual(await sql("select amount::int a, owed_to_me o from shares where user_id = $1 order by amount"), [{ a: 500, o: false }, { a: 2000, o: true }]);
    await page.getByRole("button", { name: "Part payment", exact: true }).click();
    await page.getByLabel("Amount").fill("1500");
    await page.locator("dialog button[type=submit]").click();
    await see(page, "Settled with Kiran");
    assert.deepEqual(await sql("select settled s from shares where user_id = $1"), [{ s: true }, { s: true }]);
    assert.equal((await sql("select 1 from expenses where user_id = $1")).length + (await sql("select 1 from income where user_id = $1")).length, 0);
    return [page, context];
  },
  "a usual entry is saved with one tap, and a slip is noticed": async () => {
    const { page, sql, context, id } = await open();
    await sql("insert into expenses (user_id, amount, category, description, date) select $1, 20, 'Food', 'Tea', $2::date - n from generate_series(1, 8) n", [id, today]);
    await page.reload();
    await page.getByRole("button", { name: "Add expense or income" }).click();
    await page.getByRole("button", { name: /Tea.*₹20/ }).click();
    await see(page, "₹20 saved");
    const now = () => sql("select amount::int a, category c, description d from expenses where user_id = $1 and date::date = $2::date", [id, today]);
    assert.deepEqual(await now(), [{ a: 20, c: "Food", d: "Tea" }]);
    await page.getByRole("button", { name: "Undo" }).click();
    await page.waitForLoadState("networkidle");
    assert.deepEqual(await now(), []);
    await page.getByRole("button", { name: "Add expense or income" }).click();
    await page.getByLabel("Amount").fill("2000");
    await page.getByLabel("Note").fill("tea");
    await see(page, "the most so far was ₹20");
    await page.getByLabel("Amount").fill("25");
    await page.getByText("the most so far was").waitFor({ state: "detached" });
    await page.locator("dialog button[type=submit]").click();
    await see(page, "₹25 saved");
    await page.getByRole("button", { name: "Add expense or income" }).click();
    await page.getByLabel("Amount").fill("25");
    await see(page, "The same amount is already recorded for this day.");
    return [page, context];
  },
  "a budget is suggested from the last months, can be changed, and taken back": async () => {
    const { page, sql, context, id } = await open();
    for (const back of [1, 2, 3]) await sql("insert into expenses (user_id, amount, category, date) values ($1, 16000, 'Rent', $2), ($1, 3040, 'Food', $2)", [id, `${addMonths(monthOf(today), -back)}-03`]);
    await go(page, "/budget");
    await page.getByRole("button", { name: "Suggest a budget" }).click();
    assert.equal(await page.getByRole("textbox", { name: "Monthly budget" }).inputValue(), "19500");
    await page.getByRole("textbox", { name: "Food" }).fill("2500");
    await page.getByRole("button", { name: "Use this budget" }).click();
    await see(page, "Budget saved");
    const saved = async () => (await sql("select total_budget::int t, categories c from budgets where id = $1"))[0];
    assert.deepEqual(await saved(), { t: 19500, c: { Rent: 16000, Food: 2500 } });
    await page.getByRole("button", { name: "Undo" }).click();
    await page.waitForLoadState("networkidle");
    assert.deepEqual(await saved(), { t: 0, c: {} });
    await go(page, "/loans");
    await page.getByRole("textbox", { name: "Extra each month" }).fill("2000");
    await see(page, "Interest saved");
    return [page, context];
  },
  "a payment that comes back every month is found, added, or turned down for good": async () => {
    const { page, sql, context, id } = await open();
    for (const [name, category, amounts] of [["Netflix", "Entertainment", [799, 649, 649]], ["Gym", "Health", [500, 500, 500]]])
      for (const [i, amount] of amounts.entries()) await backend.db.query("insert into expenses (user_id, amount, category, description, date) values ($1, $2, $3, $4, $5)", [id, amount, category, name, `${addMonths(monthOf(today), -i - 1)}-10`]);
    await page.reload();
    await see(page, "seems to come back every month");
    await go(page, "/subscriptions");
    const found = (name) => page.locator("section", { hasText: "Found in your expenses" }).locator("li", { hasText: name });
    await found("Netflix").getByText("₹150 more than before").waitFor();
    await found("Gym").getByRole("button", { name: "Not this one" }).click();
    await found("Gym").waitFor({ state: "detached" });
    await found("Netflix").getByRole("button", { name: "Add subscription" }).click();
    assert.equal(await page.getByLabel("Name").inputValue(), "Netflix");
    await page.locator("dialog button[type=submit]").click();
    await page.getByText("Found in your expenses").waitFor({ state: "detached" });
    assert.deepEqual(await sql("select name n, amount::int a, cycle c from subscriptions where user_id = $1"), [{ n: "Netflix", a: 799, c: "Monthly" }]);
    await page.reload();
    await see(page, "Netflix");
    await page.waitForLoadState("networkidle");
    assert.equal(await page.getByText("Found in your expenses").count(), 0);
    return [page, context];
  },
  "the money warning and last week's summary show on Home when they matter": async () => {
    const { page, context, id } = await open({ now: "2026-12-14T06:00:00Z", make: true }); // a Monday
    await backend.db.query("insert into budgets (id, total_budget) values ($1, 11000) on conflict (id) do update set total_budget = 11000", [id]);
    await backend.db.query("insert into expenses (user_id, amount, category, description, date) select $1, 500, 'Food', 'Lunch', date '2026-12-14' - n from generate_series(0, 60) n", [id]);
    await page.reload();
    await see(page, "₹3,500 spent");
    await see(page, "The same as the week before.");
    await see(page, "The budget runs out around 23 Dec.");
    await page.getByRole("button", { name: /Alerts/ }).last().click();
    await see(page, /Spending ₹\d+ less a day would keep it\./);
    await page.clock.setFixedTime(new Date("2026-12-17T06:00:00Z"));
    await page.reload();
    await page.waitForSelector(".today");
    await page.waitForLoadState("networkidle");
    assert.equal(await page.getByText("Your last week").count(), 0);
    await go(page, "/reports");
    await page.getByText("Weekly", { exact: true }).click();
    await see(page, "Your last week");
    return [page, context];
  },
  "a new person adds, changes, deletes and takes the delete back": async () => {
    const { page, sql, context } = await open();
    await see(page, "Nothing recorded yet");
    await add(page, "1,250.50", { category: "Groceries" });
    await see(page, "₹1,250.50 saved");
    assert.deepEqual(await sql("select amount::float a, category, date::date::text d from expenses where user_id = $1"), [{ a: 1250.5, category: "Groceries", d: today }]);
    await go(page, "/expenses");
    await page.getByRole("button", { name: "Change Groceries" }).click();
    await page.getByLabel("Amount").fill("900");
    await page.locator("dialog button[type=submit]").click();
    await page.locator("dialog").waitFor({ state: "detached" });
    await page.getByRole("button", { name: "Delete Groceries" }).click();
    await see(page, "Deleted");
    assert.equal((await sql("select 1 from expenses where user_id = $1")).length, 0);
    await page.getByRole("button", { name: "Undo" }).click();
    await page.getByRole("button", { name: "Delete Groceries" }).waitFor();
    assert.equal((await sql("select amount::int a from expenses where user_id = $1"))[0].a, 900);
    return [page, context];
  },
  "three things said at once become three entries, and can be taken back": async () => {
    const { page, sql, context } = await open();
    const box = page.getByLabel("What did you spend or receive?");
    await box.fill("chai 20, auto 150, kal Swiggy 340");
    await see(page, "Add 3 entries");
    await box.press("Enter");
    await see(page, "Entries added: 3");
    const rows = () => sql("select amount::int a, category c, description n, date::date::text d from expenses where user_id = $1 order by amount");
    assert.deepEqual(await rows(), [{ a: 20, c: "Food", n: "Chai", d: today }, { a: 150, c: "Transport", n: "Auto", d: today }, { a: 340, c: "Food", n: "Swiggy", d: addDays(today, -1) }]);
    assert.equal(await box.inputValue(), "");
    await page.getByRole("button", { name: "Undo" }).click();
    await see(page, "Nothing recorded yet");
    assert.equal((await rows()).length, 0);
    return [page, context];
  },
  "one correction teaches it, also after opening the app again": async () => {
    const { page, sql, context } = await open();
    const box = page.getByLabel("What did you spend or receive?");
    await box.fill("ramesh 500, salary 40000");
    await page.getByLabel("Category of Ramesh").selectOption("Rent");
    await page.getByRole("button", { name: "Add 2 entries" }).click();
    await see(page, "Entries added: 2");
    assert.deepEqual(await sql("select type t, amount::int a from income where user_id = $1"), [{ t: "Salary", a: 40000 }]);
    await page.reload();
    await box.fill("paid 700 to Ramesh, old thing 90");
    assert.equal(await page.getByLabel("Category of Ramesh").inputValue(), "Rent");
    await page.getByRole("button", { name: "Leave out Old thing" }).click();
    await page.getByRole("button", { name: "Add 1 entry" }).click();
    await see(page, "Entries added: 1");
    assert.deepEqual(await sql("select amount::int a, category c from expenses where user_id = $1 order by amount"), [{ a: 500, c: "Rent" }, { a: 700, c: "Rent" }]);
    return [page, context];
  },
  "a refused entry stays on the screen, the others are stored once": async () => {
    const { page, sql, context } = await open();
    await page.route("**/rest/v1/income*", (route) => (route.request().method() === "POST" ? route.fulfill({ status: 400, contentType: "application/json", body: '{"code":"23514","message":"no"}' }) : route.continue()));
    await page.getByLabel("What did you spend or receive?").fill("chai 20, got salary 40000");
    await page.getByRole("button", { name: "Add 2 entries" }).click();
    await see(page, "The server didn't accept this");
    await page.unroute("**/rest/v1/income*");
    await page.getByRole("button", { name: "Add 1 entry" }).click();
    await page.getByRole("button", { name: "Add 1 entry" }).waitFor({ state: "detached" });
    assert.deepEqual([(await sql("select 1 from expenses where user_id = $1")).length, (await sql("select 1 from income where user_id = $1")).length], [1, 1]);
    return [page, context];
  },
  "a shared bank message becomes an entry, and never reaches the server": async () => {
    const { page, sql, context } = await open({ serviceWorkers: "allow" });
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.reload();
    const target = await page.evaluate(() => fetch("/manifest.webmanifest").then((r) => r.json()).then((x) => x.share_target));
    const share = async (text) => {
      // What Chrome does when Spendly is chosen in the share menu.
      await page.evaluate(([to, value]) => {
        const form = Object.assign(document.createElement("form"), { action: to.action, method: to.method, enctype: to.enctype });
        form.append(Object.assign(document.createElement("textarea"), { name: to.params.text, value }));
        document.body.append(form);
        form.submit();
      }, [target, text]);
      await page.waitForURL((u) => u.pathname === "/" && !u.hash && !u.search);
    };
    const seen = [];
    site.on("request", (r) => seen.push(r.method + " " + r.url));
    await share("Rs.340.00 debited from A/c XX1234 on 24-12-26 to SWIGGY via UPI Ref 635912345678. Avl Bal Rs 9,000");
    const dialog = page.getByRole("dialog");
    await dialog.getByText("₹340").first().waitFor();
    await dialog.getByRole("button", { name: "Add 1 entry" }).click();
    await see(page, "Entries added: 1");
    assert.deepEqual(await sql("select amount::int a, category c, description n, date::date::text d from expenses where user_id = $1"), [{ a: 340, c: "Food", n: "Swiggy", d: "2026-12-24" }]);
    assert.deepEqual(seen.filter((x) => /share|SWIGGY|340/i.test(x)), []);
    // The same message again is known, a code is refused.
    await share("Rs.340.00 debited from A/c XX1234 on 24-12-26 to SWIGGY via UPI Ref 635912345678");
    await dialog.getByText("Already recorded").waitFor();
    assert.equal(await dialog.getByRole("button", { name: "Add 0 entries" }).isDisabled(), true);
    await share("123456 is your OTP for txn of Rs 999.00 at AMAZON on card XX4321. Do not share it.");
    await dialog.getByText("This is a code, not a payment").waitFor();
    return [page, context];
  },
  "the language can be chosen before signing in": async () => {
    const context = await browser.newContext({ locale: "te-IN" });
    const page = await context.newPage();
    page.failures = [];
    await page.goto(`${url}/login`);
    await page.getByRole("heading", { name: "సైన్ ఇన్" }).waitFor();
    await page.getByRole("combobox").selectOption("hi");
    await page.getByRole("heading", { name: "साइन इन" }).waitFor();
    await page.reload();
    await page.getByRole("heading", { name: "साइन इन" }).waitFor();
    await page.getByRole("combobox").selectOption("en");
    await page.getByRole("heading", { name: "Sign in" }).waitFor();
    return [page, context];
  },
  "a theme changes the whole page, and comes along to another device": async () => {
    const { page, context, email, sql } = await open();
    const ground = (p) => p.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);
    const saved = async () => (await sql("select theme, dark_mode from settings where id = $1"))[0];
    const wear = async (name, id) => {
      await page.getByRole("radio", { name, exact: true }).click();
      await page.waitForFunction((x) => document.documentElement.dataset.accent === x, id); // the new colours open in a circle
      await page.waitForLoadState("networkidle");
    };
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await go(page, "/settings");
    assert.deepEqual(await page.evaluate(() => ({ ...document.documentElement.dataset })), { look: "light", accent: "purple" });
    const before = await ground(page);
    await page.getByRole("button", { name: /App Theme/ }).click();
    assert.equal(await page.getByRole("radio").count(), 20);
    await wear("Pink", "pink");
    assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--from").trim().toUpperCase()), "#E11D48");
    await page.getByRole("switch", { name: /Dark mode/ }).click();
    await page.waitForFunction((x) => document.documentElement.dataset.look === "dark" && getComputedStyle(document.documentElement).backgroundColor !== x, before);
    await page.waitForLoadState("networkidle");
    assert.deepEqual(await saved(), { theme: "pink", dark_mode: true });
    assert.equal(await page.locator(".live canvas").count(), 0);
    await wear("Sakura", "particle-sakura");
    await page.locator(".live canvas").waitFor({ state: "attached" });
    assert.equal((await saved()).theme, "particle-sakura");
    await wear("Blue", "blue");
    const other = await open({ email, make: false });
    await other.page.waitForFunction(() => document.documentElement.dataset.accent === "blue");
    await other.page.reload();
    await other.page.waitForSelector(".today");
    assert.equal(await other.page.evaluate(() => document.documentElement.dataset.accent), "blue");
    await other.context.close();
    return [page, context];
  },
  "the Android app is offered once a version is published": async () => {
    const { page, context } = await open();
    await go(page, "/install");
    assert.equal(await page.getByText("Android app as a file").count(), 0);
    await page.route("**/api/android", (route) => route.fulfill({ json: { version: "2.3.4", file: "https://example.test/spendly.apk" } }));
    await go(page, "/install");
    assert.equal(await page.getByRole("link", { name: "Download version 2.3.4" }).getAttribute("href"), "https://example.test/spendly.apk");
    assert.equal(await page.getByText("is ready. Install it over this one").count(), 0);
    return [page, context];
  },
  "it fits a very small phone in every language": async () => {
    const { page, context } = await open();
    await page.setViewportSize({ width: 320, height: 640 });
    for (const language of readdirSync("src/i18n/texts").map((f) => f.replace(".json", "")).concat("en")) {
      await page.evaluate((x) => localStorage.setItem("spendly-look", JSON.stringify({ language: x })), language);
      await page.reload();
      await page.locator(".told textarea").fill("chai 20, kal ramesh 500, papa ne 2000 bheje");
      await page.locator(".told-ideas").waitFor();
      assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll(".main *, .main")].filter((x) => x.getBoundingClientRect().right > 321 && getComputedStyle(x).position !== "absolute").map((x) => x.className || x.tagName).slice(0, 5)), [], language);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320, language);
    }
    return [page, context];
  },
  "speaking fills the field, and a blocked microphone is explained": async () => {
    const { page, context } = await open();
    await page.addInitScript(() => {
      window.SpeechRecognition = window.webkitSpeechRecognition = class {
        start() { window.spoke = this.lang; setTimeout(() => { if (window.block) this.onerror({ error: "not-allowed" }); else this.onresult({ results: [[{ transcript: "chai 20 auto 150 kal swiggy 340" }]] }); this.onend(); }, 50); }
        stop() { this.onend(); }
      };
    });
    await page.reload();
    await page.getByLabel("Language you speak").selectOption("hi-IN");
    await page.getByRole("button", { name: "Speak" }).click();
    await see(page, "Add 3 entries");
    assert.equal(await page.evaluate(() => window.spoke), "hi-IN");
    await page.evaluate(() => { window.block = true; });
    await page.getByRole("button", { name: "Speak" }).click();
    await see(page, "The microphone is blocked");
    return [page, context];
  },
  "wrong amounts are refused next to the field, and nothing is saved": async () => {
    const { page, sql, context } = await open();
    for (const wrong of ["", "-5", "abc", "0"]) { if (wrong === "") await add(page, wrong); else { await page.getByLabel("Amount").fill(wrong); await page.locator("dialog button[type=submit]").click(); } await see(page, "Enter an amount, like 250"); }
    assert.equal((await sql("select 1 from expenses where user_id = $1")).length, 0);
    return [page, context];
  },
  "a refused save keeps the form open and says so": async () => {
    const { page, context } = await open();
    await page.route("**/rest/v1/expenses*", (route) => (route.request().method() === "POST" ? route.fulfill({ status: 400, contentType: "application/json", body: '{"code":"23514","message":"no"}' }) : route.continue()));
    await add(page, "50");
    await see(page, "The server didn't accept this");
    assert.equal(await page.getByLabel("Amount").inputValue(), "50");
    return [page, context];
  },
  "just after midnight in India the entry gets the new day": async () => {
    const day = addDays(today, 1);
    const { page, sql, context } = await open({ now: `${addDays(day, -1)}T20:30:00Z` });
    await add(page, "10");
    await see(page, "₹10 saved");
    assert.equal((await sql("select date::date::text d from expenses where user_id = $1"))[0].d, day);
    return [page, context];
  },
  "the budget looks at this month only, and Reports uses the same limits": async () => {
    const { page, sql, context, id } = await open();
    await sql("insert into expenses (user_id, amount, category, date) values ($1, 180000, 'Rent', $2), ($1, 2000, 'Food', $3)", [id, `${addMonths(monthOf(today), -2)}-10`, today]);
    await go(page, "/budget");
    for (const [line, field, amount] of [["Change Monthly budget", "Monthly budget", "50000"], ["Change Food", "Limit for Food", "1500"]]) {
      await page.getByRole("button", { name: line }).click();
      await page.getByRole("textbox", { name: field }).fill(amount);
      await page.getByRole("button", { name: "Save budget" }).click();
      await page.getByRole("textbox", { name: field }).waitFor({ state: "detached" });
    }
    await see(page, "Budget saved");
    assert.deepEqual((await sql("select total_budget::int t from budgets where id = $1"))[0], { t: 50000 }); // the second line keeps the first
    await see(page, "4%");
    await go(page, "/");
    await see(page, "₹48,000 of ₹50,000 is left");
    await see(page, "of ₹1,500");
    await page.getByRole("button", { name: /Alerts/ }).last().click();
    await see(page, "Food is over its limit");
    return [page, context];
  },
  "a subscription that is due is booked once, also after opening the app again": async () => {
    const { page, sql, context } = await open();
    await go(page, "/subscriptions");
    await page.getByRole("button", { name: "Add subscription" }).click();
    await page.getByLabel("Name").fill("Music");
    await page.getByLabel("Amount").fill("119");
    await page.locator("dialog button[type=submit]").click();
    await see(page, "Subscription payments added to expenses: 1");
    await page.reload();
    await see(page, "Music");
    const rows = await sql("select date::date::text d from expenses where user_id = $1");
    assert.deepEqual(rows, [{ d: today }]);
    const month = addMonths(monthOf(today), 1);
    assert.equal((await sql("select next_date::date::text d from subscriptions where user_id = $1"))[0].d, `${month}-${String(Math.min(+today.slice(8), daysInMonth(month))).padStart(2, "0")}`);
    return [page, context];
  },
  "bills show in Alerts before they are due, and can be paid": async () => {
    const { page, sql, context } = await open();
    await go(page, "/bills");
    await page.getByRole("button", { name: "Add bill" }).first().click();
    await page.getByLabel("Name").fill("Power");
    await page.getByLabel("Amount").fill("900");
    await page.getByLabel("Due date").fill(addDays(today, -3));
    await page.locator("dialog button[type=submit]").click();
    await see(page, "3 days late");
    await go(page, "/");
    await page.getByRole("button", { name: "Alerts: 1" }).last().click();
    await see(page, "Power");
    await go(page, "/bills");
    await page.getByRole("button", { name: "Mark as paid" }).click();
    await see(page, "Everything is paid.");
    assert.equal((await sql("select is_paid p from bills where user_id = $1"))[0].p, true);
    return [page, context];
  },
  "the emergency fund stays one fund": async () => {
    const { page, sql, context } = await open();
    await go(page, "/emergency");
    await page.getByRole("button", { name: "Set up the fund" }).click();
    await page.getByLabel("What you need for one month").fill("10000");
    await page.getByLabel("Amount to reach").fill("60000");
    await page.getByLabel(/Saved so far/).fill("5000");
    await page.locator("dialog button[type=submit]").click();
    await page.getByRole("button", { name: "Add money" }).click();
    await page.getByLabel("Amount").fill("1000");
    await page.locator("dialog button[type=submit]").click();
    await see(page, "₹6,000");
    assert.deepEqual(await sql("select saved::int s from emergency where user_id = $1"), [{ s: 6000 }]);
    return [page, context];
  },
  "without a connection an entry waits, and is sent once later": async () => {
    const { page, sql, context } = await open({ serviceWorkers: "allow" });
    await page.evaluate(() => navigator.serviceWorker.ready);
    await context.setOffline(true);
    backend.setDown(false);
    await add(page, "77");
    await see(page, "Saved on this device");
    await page.reload();
    await see(page, "(waiting to be sent)");
    await go(page, "/loans");
    await see(page, "₹8,678.23");
    await context.setOffline(false);
    await go(page, "/");
    await page.getByText("(waiting to be sent)").waitFor({ state: "detached" });
    assert.equal((await sql("select 1 from expenses where user_id = $1")).length, 1);
    return [page, context];
  },
  "a bank statement is read, doubles are left out, and only ticked lines are saved": async () => {
    const { page, sql, context, id } = await open();
    await sql("insert into expenses (user_id, amount, category, date) values ($1, 450, 'Food', '2026-12-05')", [id]);
    await go(page, "/import");
    await page.setInputFiles('input[type="file"]', { name: "statement.csv", mimeType: "text/csv", buffer: Buffer.from('Date,Narration,Withdrawal,Deposit,Balance\n05/12/2026,"UPI-SWIGGY, X",450.00,,1\n06/12/2026,UBER,"1,200.00",,1\n07/12/2026,SALARY,,"50,000.00",1\n') });
    await see(page, "Already recorded, not ticked: 1");
    await page.getByRole("button", { name: "Add 2 entries" }).click();
    await see(page, "Entries added: 2");
    assert.deepEqual(await sql("select amount::int a, category from expenses where user_id = $1 order by amount"), [{ a: 450, category: "Food" }, { a: 1200, category: "Transport" }]);
    assert.equal((await sql("select 1 from income where user_id = $1 and type = 'Salary'")).length, 1);
    await page.setInputFiles('input[type="file"]', { name: "x.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.7 x") });
    await see(page, "This is not a CSV file");
    return [page, context];
  },
  "the PIN really locks, and is stored nowhere as text": async () => {
    const { page, sql, context } = await open();
    await go(page, "/settings");
    await page.getByLabel("PIN lock").click();
    await page.getByLabel("PIN, 4 to 8 digits").fill("4821");
    await page.getByLabel("The same PIN again").fill("4821");
    await page.locator("dialog button[type=submit]").click();
    await see(page, "PIN set");
    assert.ok(!(await page.evaluate(() => JSON.stringify(localStorage))).includes("4821"));
    assert.ok(!JSON.stringify(await sql("select * from settings where id = $1")).includes("4821"));
    await page.reload();
    await see(page, "Enter your PIN");
    assert.equal(await page.locator("nav").count(), 0);
    await page.getByLabel("PIN").fill("1111");
    await page.getByRole("button", { name: "Open", exact: true }).click();
    await see(page, "Wrong PIN. Tries left: 4");
    await page.getByLabel("PIN").fill("4821");
    await page.getByRole("button", { name: "Open", exact: true }).click();
    await page.getByRole("heading", { name: "Settings" }).waitFor();
    return [page, context];
  },
  "the password changes only with the right current one": async () => {
    const { page, context, email } = await open();
    await go(page, "/settings");
    await page.getByRole("button", { name: "Change password" }).click();
    await page.getByLabel("Current password").fill("not-the-password");
    await page.getByLabel("New password").fill("another-made-up-1");
    await page.locator("dialog button[type=submit]").click();
    await see(page, "The current password is wrong.");
    await page.getByLabel("Current password").fill(PERSON.password);
    await page.locator("dialog button[type=submit]").click();
    await see(page, "Password changed");
    const r = await fetch(`${base}/auth/v1/token?grant_type=password`, { method: "POST", body: JSON.stringify({ email, password: "another-made-up-1" }) });
    assert.equal(r.status, 200);
    return [page, context];
  },
  "a person can delete the account, and nothing of it is left": async () => {
    const { page, context, email, sql, id } = await open();
    const second = await open({ email, make: false });
    const other = await open();
    for (const who of [id, other.id]) await sql("insert into expenses (user_id, amount, category, date) values ($1, 777, 'Food', $2)", [who, today]);
    for (const p of [page, second.page]) { await p.reload(); await see(p, "₹777"); }
    await go(page, "/settings");
    await page.getByRole("button", { name: "Delete account" }).click();
    const dialog = page.locator("dialog");
    await dialog.getByLabel("Current password").fill("not-the-password");
    await dialog.getByRole("button", { name: "Delete account" }).click();
    await see(page, "The current password is wrong.");
    assert.equal((await sql("select 1 from auth.users where id = $1")).length, 1);
    await dialog.getByLabel("Current password").fill(PERSON.password);
    await dialog.getByRole("button", { name: "Delete account" }).click();
    await see(page, "Your account is deleted");
    await page.getByRole("heading", { name: "Sign in" }).waitFor();
    for (const [table, owner] of [["auth.users", "id"], ["expenses", "user_id"], ["settings", "id"]]) assert.equal((await sql(`select 1 from ${table} where ${owner} = $1`)).length, 0, table);
    assert.equal((await sql("select 1 from expenses where user_id = $1", [other.id])).length, 1);
    const left = await page.evaluate(() => new Promise((done) => { const r = indexedDB.open("spendly", 1); r.onsuccess = () => { const all = r.result.transaction("kept").objectStore("kept").getAllKeys(); all.onsuccess = () => done([...all.result, ...Object.keys(localStorage).filter((k) => /auth-token|lock/.test(k))]); }; }));
    assert.deepEqual(left, []);
    await page.fill('input[type="email"]', email);
    await page.fill('input[type="password"]', PERSON.password);
    await page.click("form button");
    await see(page, "The email or the password is wrong.");
    // Another device that was signed in shows nothing of it any more once it loads again.
    await second.page.reload();
    await second.page.waitForLoadState("networkidle");
    await second.page.getByText("₹777").waitFor({ state: "detached" });
    await second.context.close();
    await other.context.close();
    return [page, context];
  },
  "it looks ahead and says whether a price fits, on the device": async () => {
    const { page, sql, context, id } = await open();
    await sql("insert into expenses (user_id, amount, category, date) select $1, 100, 'Food', $2::date - n from generate_series(0, 130) n", [id, today]);
    await sql("insert into income (user_id, amount, type, date) select $1, 50000, 'Salary', date_trunc('month', $2::date) - n * interval '1 month' from generate_series(0, 4) n", [id, today]);
    await sql("insert into budgets (id, total_budget) values ($1, 90000) on conflict (id) do update set total_budget = 90000", [id]);
    await page.reload();
    await see(page, "Your budget lasts until");
    await page.getByRole("link", { name: "See the forecast" }).click();
    await see(page, "An estimate from your last twelve weeks");
    const sent = [];
    page.on("request", (r) => sent.push(r.url()));
    const price = page.getByLabel("Price");
    for (const [value, text] of [["10", "Yes, now."], ["90,000", "Yes, from your savings."], ["400000", "Better to wait until"], ["10000000", "Not soon."], ["12abc", "Enter an amount"]]) { await price.fill(value); await see(page, text); }
    await price.fill("60000");
    await page.getByLabel("In instalments").selectOption("12");
    await page.getByLabel("Interest a year").fill("0");
    await see(page, "₹5,000 a month.");
    assert.deepEqual(sent, []);
    return [page, context];
  },
  "the advisor answers from the person's own figures, and sends nothing": async () => {
    const { page, sql, context, id } = await open();
    await sql("insert into expenses (user_id, amount, category, date) values ($1, 300, 'Food', $2), ($1, 100, 'Rent', $2)", [id, today]);
    await go(page, "/advisor");
    const sent = [];
    page.on("request", (r) => sent.push(r.url()));
    await page.getByRole("button", { name: "Where did most of my money go?" }).click();
    await see(page, "Most went to Food: ₹300, 75% of this month's spending.");
    await page.getByRole("button", { name: "How much am I saving this month?" }).click();
    await see(page, "Add this month's income");
    assert.deepEqual(sent, []);
    return [page, context];
  },
  "reports download as Excel and CSV": async () => {
    await seed(backend, base).catch(() => {});
    const { page, context } = await open({ email: PERSON.email, make: false });
    await go(page, "/reports");
    for (const [name, start] of [["Excel", "PK"], ["CSV", "\uFEFF"]]) {
      const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name, exact: true }).click()]);
      const bytes = readFileSync(await file.path());
      assert.ok(bytes.toString("utf8").startsWith(start), name);
      assert.ok(bytes.length > 3000, name);
    }
    for (const tab of ["Weekly", "Yearly", "Dates", "Balance", "Health"]) { await page.getByRole("tab", { name: tab }).click(); await page.waitForSelector(".figures, .today, .score"); }
    return [page, context];
  },
  "a person can sign up, and set a new password from the link in the email": async () => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce", serviceWorkers: "block" });
    const page = await context.newPage();
    page.setDefaultTimeout(8000);
    page.failures = [];
    page.on("pageerror", (e) => page.failures.push(e.message));
    await page.goto(`${url}/login`);
    await page.getByRole("tab", { name: "Create account" }).click();
    await page.getByLabel("Your name").fill("New Person");
    await page.getByLabel("Email").fill("new@example.test");
    await page.getByLabel("Password").fill("short");
    await page.getByRole("button", { name: "Create account" }).click();
    await see(page, "Use at least 8 characters");
    await page.getByLabel("Password").fill("made-up-password-1");
    await page.getByRole("button", { name: "Create account" }).click();
    await see(page, "New");
    await page.waitForSelector(".today");
    const session = await page.evaluate(() => JSON.parse(localStorage.getItem(Object.keys(localStorage).find((k) => k.endsWith("-auth-token")))));
    await page.evaluate(() => localStorage.clear());
    await page.goto("about:blank");
    await page.goto(`${url}/login#access_token=${session.access_token}&refresh_token=${session.refresh_token}&expires_in=3600&token_type=bearer&type=recovery`);
    await page.getByLabel("New password").fill("another-made-up-2");
    await page.getByRole("button", { name: "Save password" }).click();
    await see(page, "Password changed");
    await page.waitForSelector(".today");
    const r = await fetch(`${base}/auth/v1/token?grant_type=password`, { method: "POST", body: JSON.stringify({ email: "new@example.test", password: "another-made-up-2" }) });
    assert.equal(r.status, 200);
    return [page, context];
  },
  "Chrome accepts it as an app that can be installed": async () => {
    const { page, context } = await open({ serviceWorkers: "allow" });
    await page.evaluate(() => navigator.serviceWorker.ready);
    const chrome = await context.newCDPSession(page);
    const { installabilityErrors } = await chrome.send("Page.getInstallabilityErrors");
    assert.deepEqual(installabilityErrors.filter((x) => x.errorId !== "in-incognito"), []); // a test window is always private
    const { errors } = await chrome.send("Page.getAppManifest");
    assert.deepEqual(errors, []);
    await page.goto(`${url}/?add=income`);
    await page.locator("dialog").getByRole("tab", { name: "Income", selected: true }).waitFor();
    return [page, context];
  },
  "signing out removes the copy on the device, and the next person sees nothing of it": async () => {
    const { page, context } = await open();
    await add(page, "4321");
    await see(page, "₹4,321 saved");
    await go(page, "/settings");
    await page.getByRole("button", { name: "Sign out" }).click();
    await page.locator("dialog").getByRole("button", { name: "Sign out" }).click();
    await page.getByRole("heading", { name: "Sign in" }).waitFor();
    const kept = await page.evaluate(() => new Promise((done) => { const r = indexedDB.open("spendly"); r.onsuccess = () => { const q = r.result.transaction("kept").objectStore("kept").getAllKeys(); q.onsuccess = () => done(q.result); }; }));
    assert.deepEqual(kept, []);
    await page.goto(`${url}/expenses`);
    await page.getByRole("heading", { name: "Sign in" }).waitFor();
    return [page, context];
  },
};

const wanted = Object.entries(parts).filter(([name]) => name.includes(process.argv[2] || ""));
let failed = 0;
const queue = [...wanted];
await Promise.all(Array.from({ length: 4 }, async () => {
  while (queue.length) {
    const [name, run] = queue.shift();
    try {
      const [page, context] = await run();
      assert.deepEqual(page.failures, []);
      await context.close();
      console.log(`ok    ${name}`);
    } catch (error) { failed++; console.log(`WRONG ${name}\n      ${String(error.message).split("\n").slice(0, 8).join("\n      ")}`); }
  }
}));
await Promise.race([browser.close(), new Promise((done) => setTimeout(done, 5000))]); // Chrome sometimes takes a minute to close; it ends with this program
site.close();
await backend.close();
if (!wanted.length) { console.log(`Nothing is called "${process.argv[2]}"`); process.exit(1); }
console.log(failed ? `${failed} of ${wanted.length} are wrong` : `All ${wanted.length} are right`);
process.exit(failed ? 1 : 0);

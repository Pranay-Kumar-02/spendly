// Uses the built site in Chrome like a person would, with the local stand-in database and made-up data,
// and stops at the first thing that is not as it should be. Usage: node dev/check-use.js [part of a name, or several with | between]
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import jsqr from "jsqr";
import { chromium } from "playwright-core";
import { addDays, addMonths, daysInMonth, monthOf } from "../src/lib/dates.js";
import { createBackend } from "./backend/server.js";
import { phone } from "./phone.js";
import { lockedPdf } from "./ai/locked.js";
import { receipt } from "./ai/receipts.js";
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

async function open({ email = `p${++people}@example.test`, now, timezoneId = "Asia/Kolkata", serviceWorkers = "block", make = true, guide = false, locale = "en-IN", android } = {}) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, reducedMotion: "reduce", timezoneId, locale, serviceWorkers, acceptDownloads: true });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  page.failures = [];
  if (android) await page.addInitScript(phone, android);
  page.on("pageerror", (e) => page.failures.push(e.message));
  if (now) await page.clock.setFixedTime(new Date(now));
  let id;
  if (make) {
    const r = await fetch(`${base}/auth/v1/signup`, { method: "POST", headers: { "x-confirmed": "1" }, body: JSON.stringify({ email, password: PERSON.password, data: { display_name: "Asha Example" } }) });
    id = (await r.json()).user.id;
  }
  await page.goto(`${url}/login`);
  await page.fill('input[type="email"]', email);
  await page.fill('input[type="password"]', PERSON.password);
  await page.click("form button");
  await page.waitForSelector(".today");
  if (!guide) {
    // A new account is greeted by the welcome guide. Only its own tasks go through it.
    if (make) { await page.click(".welcome .later"); await page.locator("dialog").waitFor({ state: "detached" }); }
    await page.addLocatorHandler(page.locator(".welcome .later"), (skip) => skip.click());
  }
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
  "a new person is asked a few things once, and Home shows only what they chose": async () => {
    const { page, sql, context } = await open({ guide: true });
    const dialog = page.locator("dialog");
    await dialog.getByText("Step 1 of 4").waitFor();
    await dialog.getByRole("button", { name: "Next" }).click();
    await dialog.getByLabel("Salary or other income in a month").fill("50,000");
    await dialog.getByText("It has come in this month").click();
    await dialog.getByRole("button", { name: "Next" }).click();
    assert.equal(await dialog.getByLabel("Monthly budget").inputValue(), "40000");
    await dialog.getByText("This leaves ₹10,000 a month to save, 20% of your income.").waitFor();
    await dialog.getByLabel("Monthly budget").fill("60000");
    await dialog.getByText("This is ₹10,000 more than comes in.").waitFor();
    // Back and forth again must not write the income down twice
    await dialog.getByRole("button", { name: "Back" }).click();
    assert.equal(await dialog.getByLabel("Salary or other income in a month").inputValue(), "50000");
    await dialog.getByRole("button", { name: "Next" }).click();
    await dialog.getByLabel("Monthly budget").fill("42000");
    await dialog.getByRole("button", { name: "Next" }).click();
    await dialog.getByText("Bills and subscriptions").click();
    await dialog.getByText("Shopping list").click();
    await dialog.getByRole("button", { name: "Done" }).click();
    await dialog.getByText("You are ready").waitFor();
    await dialog.getByRole("button", { name: "Look around" }).click();
    await dialog.waitFor({ state: "detached" });
    await see(page, "Your favourites"); // without loading again
    for (const name of ["Bills", "Subscriptions", "Shopping list"]) await page.locator(".quick").getByRole("link", { name, exact: true }).waitFor();
    assert.deepEqual(await sql("select amount::float, type from income where user_id = $1"), [{ amount: 50000, type: "Salary" }]);
    assert.deepEqual(await sql("select total_budget::float as total from budgets where id = $1"), [{ total: 42000 }]);
    await page.getByRole("button", { name: "Choose what Home shows" }).click();
    assert.equal(await dialog.getByRole("switch", { name: "Trips and events" }).isChecked(), false);
    assert.equal(await dialog.getByRole("switch", { name: "Shopping list" }).isChecked(), true);
    await page.reload();
    await page.waitForSelector(".today");
    await page.waitForLoadState("networkidle");
    assert.equal(await page.locator(".welcome").count(), 0);
    // It can be opened again, and knows the answers
    await go(page, "/settings");
    await page.getByRole("button", { name: "Open the welcome guide" }).click();
    for (let i = 0; i < 3; i++) await dialog.getByRole("button", { name: "Next" }).click();
    assert.equal(await dialog.getByLabel("Bills and subscriptions").isChecked(), true);
    assert.equal(await dialog.getByLabel("Trips and events").isChecked(), false);
    return [page, context];
  },
  "the welcome guide can be skipped, and does not come back or show to somebody with entries": async () => {
    const { page, context } = await open();
    await page.reload();
    await page.waitForSelector(".today");
    await page.waitForLoadState("networkidle");
    assert.equal(await page.locator(".welcome").count(), 0);
    await context.close();
    const other = await open({ guide: true });
    await other.page.keyboard.press("Escape");
    await other.page.locator("dialog").waitFor({ state: "detached" });
    await backend.db.query("insert into expenses (user_id, amount, category, date) values ($1, 10, 'Food', $2)", [other.id, today]);
    await other.context.close();
    const again = await open({ email: other.email, make: false, guide: true });
    await again.page.waitForLoadState("networkidle");
    assert.equal(await again.page.locator(".welcome").count(), 0);
    return [again.page, again.context];
  },
  "the Android app turns payment notifications into entries, once each, and leaves the rest alone": async () => {
    const at = now.getTime() + 1000;
    const { page, sql, context, id } = await open({ android: { allowed: false } });
    await backend.db.query("insert into expenses (user_id, amount, description, category, date) values ($1, 90, 'Tea with Ravi', 'Food', $2)", [id, addDays(today, -40)]); // knowing the name must not change the direction
    await go(page, "/settings");
    await page.getByText("Read payment notifications").click();
    await see(page, "Codes, chats and all other apps are left out.");
    await see(page, "Android can hide a payment message when a one-time code comes with it.");
    await page.getByRole("button", { name: "Switch on" }).click();
    await page.locator("dialog").waitFor({ state: "detached" });
    await see(page, "Android can hide a payment message when a one-time code comes with it.");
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
    await see(page, "This PDF could not be read");
    await page.setInputFiles('input[type="file"]', { name: "x.csv", mimeType: "text/csv", buffer: Buffer.from("PK\u0003\u0004zip") });
    await see(page, "This is neither a PDF nor a CSV file");
    return [page, context];
  },
  "a locked PDF statement opens with its password, on the device, and card bills are not ticked": async () => {
    const { page, sql, context } = await open();
    const said = [];
    page.on("request", (r) => said.push(r.url() + (r.postData() || "")));
    await go(page, "/import");
    const rows = [[[40, "Date"], [120, "Narration"], [330, "Withdrawal"], [410, "Deposit"], [490, "Balance"]], [[40, "01/12/2026"], [120, "UPI/SWIGGY/635912345678"], [330, "250.00"], [490, "9,750.00"]], [[40, "02/12/2026"], [120, "SALARY DEC"], [410, "50,000.00"], [490, "59,750.00"]], [[40, "03/12/2026"], [120, "CREDIT CARD PAYMENT"], [330, "750.00"], [490, "59,000.00"]], [[40, "04/12/2026"], [120, "UPI/SARAVANA DRUG HOUSE/635912345679"], [330, "100.00"], [490, "58,900.00"]]];
    await page.setInputFiles('input[type="file"]', { name: "bank.pdf", mimeType: "application/pdf", buffer: lockedPdf(rows, "asha1990") });
    await see(page, "This file is protected with a password.");
    await page.getByLabel("Password of the file").fill("asha1991");
    await page.getByRole("button", { name: "Open", exact: true }).click();
    await see(page, "This password does not open the file.");
    await page.getByLabel("Password of the file").fill("asha1990");
    await page.getByRole("button", { name: "Open", exact: true }).click();
    await see(page, "Every amount fits the balance in the statement.");
    await see(page, "Card bill or own transfer, not spending");
    await page.getByRole("button", { name: "Add 3 entries" }).click();
    await see(page, "Entries added: 3");
    assert.deepEqual(await sql("select amount::int a, description from expenses where user_id = $1 order by amount"), [{ a: 100, description: "Saravana Drug House" }, { a: 250, description: "Swiggy" }]);
    assert.ok(!said.join().includes("asha199"));
    assert.ok(!(await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }))).includes("asha199"));
    return [page, context];
  },
  "a trip collects what is spent on its days, but not the rent, and shows what is left a day": async () => {
    const { page, sql, context, id } = await open();
    await backend.db.query("insert into expenses (user_id, amount, description, category, date) values ($1, 4000, 'Train', 'Transport', $2), ($1, 300, 'Lunch', 'Food', $3), ($1, 9000, 'Rent', 'Rent', $3)", [id, addDays(today, -20), today]);
    await go(page, "/trips");
    await see(page, "No trips yet");
    await page.getByRole("button", { name: "Add trip or event" }).click();
    await page.getByLabel("Name").fill("Goa");
    await page.getByLabel("Last day").fill(addDays(today, -1));
    await page.getByLabel("Budget").fill("10000");
    await page.locator("dialog button[type=submit]").click();
    await see(page, "The last day is before the first day.");
    await page.getByLabel("Last day").fill(addDays(today, 3));
    await page.locator("dialog button[type=submit]").click();
    await see(page, "Tick what belongs to it.");
    assert.deepEqual(await page.locator(".pick .row").evaluateAll((list) => list.map((x) => [x.querySelector("strong").textContent, x.querySelector("input").checked]).sort()), [["Lunch", true], ["Rent", false], ["Train", false]]);
    await page.locator(".pick .row", { hasText: "Train" }).click();
    await page.getByRole("button", { name: "Save • ₹4,300" }).click();
    await see(page, "₹1,500 a day is left for 4 days.");
    await add(page, "200", { category: "Food" });
    await see(page, "₹4,500 spent");
    await page.locator("dialog").waitFor({ state: "detached" });
    await go(page, "/");
    await page.getByLabel("What did you spend or receive?").fill("chai 20, electricity bill 900");
    await page.locator(".talk button[type=submit], .told button[type=submit], form button[type=submit]").first().click();
    await see(page, "Entries added: 2");
    assert.deepEqual(await sql("select amount::int a, trip_id is not null t from expenses where user_id = $1 order by 1"), [{ a: 20, t: true }, { a: 200, t: true }, { a: 300, t: true }, { a: 900, t: false }, { a: 4000, t: true }, { a: 9000, t: false }]);
    await see(page, "₹4,520 spent");
    return [page, context];
  },
  "two people share a family budget, each on their own phone, and see nothing else of each other": async () => {
    const asha = await open();
    const ravi = await open();
    const [a, r] = [asha.page, ravi.page];
    await asha.sql("insert into expenses (user_id, amount, description, category, date) values ($1, 300, 'Vegetables', 'Groceries', $2), ($1, 5000, 'A secret gift', 'Shopping', $2)", [asha.id, today]);
    await go(a, "/family");
    await see(a, "One budget for the family");
    await a.getByRole("button", { name: "Start a family budget" }).click();
    await a.getByLabel("Name of the family budget").fill("Our home");
    await a.getByLabel("Budget for a month").fill("10000");
    assert.equal(await a.getByLabel("Your name for the others").inputValue(), "Asha Example");
    await a.getByLabel("Your name for the others").fill("Asha");
    await a.locator("dialog button[type=submit]").click();
    await see(a, "You are alone here so far.");
    await a.getByRole("button", { name: "Invite somebody" }).click();
    await a.getByRole("button", { name: "Make a new code" }).click();
    const code = await a.locator(".code").textContent();
    assert.match(code, /^[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}$/);
    await a.keyboard.press("Escape");
    // Ravi mistypes it first
    await go(r, "/family");
    await r.getByRole("button", { name: "I have a code" }).click();
    await r.getByLabel("Code", { exact: true }).fill("0000-0000-0000");
    await r.getByLabel("Your name for the others").fill("Ravi");
    await r.locator("dialog button[type=submit]").click();
    await see(r, "This code is wrong or too old");
    await r.getByLabel("Code", { exact: true }).fill(code.toLowerCase());
    await r.locator("dialog button[type=submit]").click();
    await r.getByRole("heading", { name: "Who spent what" }).waitFor();
    assert.equal(await r.getByRole("button", { name: "Invite somebody" }).count(), 0); // only the owner
    // Asha shares one of her two expenses, and food from now on
    await a.reload();
    await a.getByRole("button", { name: "Choose expenses" }).click();
    await a.locator(".pick .row", { hasText: "Vegetables" }).click();
    await a.getByRole("button", { name: "Save • ₹300" }).click();
    await see(a, "₹300 spent");
    await r.getByRole("heading", { name: "Share by itself" }).locator("..").getByRole("button", { name: "Choose" }).click();
    await r.locator(".pick .row.what", { hasText: "Food" }).click();
    await r.locator("dialog button[type=submit]").click();
    await r.locator("dialog").waitFor({ state: "detached" });
    // The form follows the category until Ravi says something else
    await r.getByRole("button", { name: "Add expense or income" }).click();
    const counts = r.locator("dialog").getByLabel("Counts for");
    assert.equal(await counts.locator("option:checked").textContent(), "🏡 Our home");
    await r.locator("dialog").getByLabel("Category").selectOption("Health");
    assert.equal(await counts.locator("option:checked").textContent(), "Only me");
    await r.locator("dialog").getByLabel("Category").selectOption("Food");
    await r.getByLabel("Amount").fill("200");
    await r.locator("dialog button[type=submit]").click();
    await see(r, "₹500 spent");
    await r.reload();
    await see(r, "Vegetables");
    assert.equal(await r.getByText("A secret gift").count(), 0);
    assert.equal(await r.getByText(asha.email).count(), 0);
    await go(a, "/");
    await see(a, "Our home");
    await see(a, "₹500 spent");
    await go(a, "/expenses");
    await see(a, "A secret gift"); // her own list has her own entries
    assert.equal(await a.getByText("₹200", { exact: true }).count(), 0);
    // Taken out: neither sees the other's any more
    await go(a, "/family");
    await a.getByRole("button", { name: "Take Ravi out" }).click();
    await a.getByRole("button", { name: "Take out", exact: true }).click();
    await see(a, "₹300 spent");
    await go(r, "/family");
    await see(r, "One budget for the family");
    assert.deepEqual(await ravi.sql("select amount::int a, family_id f from expenses where user_id = $1"), [{ a: 200, f: null }]);
    await a.getByRole("button", { name: "Leave the family budget" }).click();
    await a.getByRole("button", { name: "Leave", exact: true }).click();
    await see(a, "One budget for the family");
    assert.deepEqual(await asha.sql("select count(*)::int n from families", []), [{ n: 0 }]);
    assert.deepEqual(r.failures, []);
    await ravi.context.close();
    return [a, asha.context];
  },
  "milk and a maid: the days off are left out, paying adds an expense, and all of it can be taken back": async () => {
    const { page, sql, context } = await open({ now: "2026-12-10T10:00:00+05:30" });
    const form = page.locator("dialog");
    await go(page, "/helpers");
    await see(page, "Nobody is added yet");
    await page.getByRole("button", { name: "Add a delivery" }).click();
    await form.getByLabel("Name").fill("Milk");
    await form.getByLabel("Price for one").fill("60");
    await form.getByLabel("How many on a usual day").fill("1.5");
    await form.getByLabel("Count from").fill("2026-11-01");
    await form.locator("button[type=submit]").click();
    await form.waitFor({ state: "detached" });
    await see(page, "₹2,700 is still to be paid for earlier months.");
    await page.getByRole("button", { name: "Add a person" }).click();
    await form.getByLabel("Name").fill("Lakshmi");
    await form.getByLabel("Pay for a month").fill("3100");
    await form.getByLabel("Days off a month without a deduction").fill("1");
    await form.locator("button[type=submit]").click();
    await form.waitFor({ state: "detached" });
    const maid = page.locator(".cards > li", { hasText: "Lakshmi" }), milk = page.locator(".cards > li", { hasText: "Milk" });
    await maid.getByRole("button", { name: "Days", exact: false }).first().click();
    for (const day of ["Wednesday, 2 December", "Thursday, 3 December"]) { await form.getByRole("button", { name: new RegExp(`^${day}`) }).click(); await form.getByRole("button", { name: "Did not come", exact: true }).click(); }
    await see(page, "Days off: 2. ₹900 so far.");
    await form.getByRole("button", { name: "Save" }).click();
    await form.waitFor({ state: "detached" });
    assert.deepEqual((await sql("select days from helpers where user_id = $1 and monthly"))[0].days, { "2026-12-02": 0, "2026-12-03": 0 });
    await page.getByRole("button", { name: "Milk: Not today" }).click();
    await page.getByRole("button", { name: "Milk: Came after all" }).waitFor();
    assert.deepEqual((await sql("select days from helpers where user_id = $1 and not monthly"))[0].days, { "2026-12-10": 0 });
    await go(page, "/");
    await see(page, "Did not come today");
    await see(page, "5 days late");
    await go(page, "/helpers");
    await milk.getByRole("button", { name: "Pay Nov: ₹2,700" }).click();
    await form.getByLabel("Amount").fill("2650");
    await form.getByRole("button", { name: "Pay", exact: true }).click();
    await see(page, "₹2,650 added to expenses");
    assert.deepEqual(await sql("select amount::int a, category, description from expenses where user_id = $1"), [{ a: 2650, category: "Groceries", description: "Milk" }]);
    await page.getByRole("button", { name: "Undo" }).click();
    await milk.getByRole("button", { name: "Pay Nov: ₹2,700" }).waitFor();
    assert.deepEqual(await sql("select amount from expenses where user_id = $1"), []);
    await milk.getByRole("button", { name: "Pay Nov: ₹2,700" }).click();
    await form.getByText("Do not add").click();
    await form.getByRole("button", { name: "Pay", exact: true }).click();
    await form.waitFor({ state: "detached" });
    await see(page, "Probably");
    assert.deepEqual((await sql("select paid, (select count(*)::int from expenses where user_id = $1) n from helpers where user_id = $1 and not monthly"))[0], { paid: { "2026-11": 2700 }, n: 0 });
    await milk.getByRole("button", { name: "Days", exact: false }).first().click();
    await form.getByRole("button", { name: "Earlier" }).click();
    await form.getByRole("button", { name: "Mark as not paid" }).click();
    await form.getByRole("button", { name: "None", exact: true }).waitFor();
    assert.deepEqual((await sql("select paid from helpers where user_id = $1 and not monthly"))[0].paid, {});
    return [page, context];
  },
  "the money calendar shows a day's entries and what is due, also next month, and adds to a day": async () => {
    const { page, sql, context, id } = await open({ now: "2026-12-10T10:00:00+05:30" });
    await backend.db.query("insert into expenses (user_id, amount, description, category, date) values ($1, 240, 'Dosa', 'Food', '2026-12-04')", [id]);
    await backend.db.query("insert into bills (user_id, name, amount, due_date) values ($1, 'Water', 420, '2026-12-20')", [id]);
    await backend.db.query("insert into subscriptions (user_id, name, amount, cycle, next_date, billing_day) values ($1, 'Music', 119, 'Monthly', '2026-12-31', 31)", [id]);
    await go(page, "/calendar");
    await page.getByRole("button", { name: "Friday, 4 December, ₹240 spent" }).click();
    await see(page, "Dosa");
    await page.getByRole("button", { name: "Add for this day" }).click();
    await page.locator("dialog").getByLabel("Amount").fill("60");
    assert.equal(await page.locator("dialog").getByLabel("Date").inputValue(), "2026-12-04");
    await page.locator("dialog button[type=submit]").click();
    await page.getByRole("button", { name: "Friday, 4 December, ₹300 spent" }).waitFor();
    assert.deepEqual(await sql("select amount::int a, date::text d from expenses where user_id = $1 order by 1"), [{ a: 60, d: "2026-12-04" }, { a: 240, d: "2026-12-04" }]);
    await page.getByRole("button", { name: /^Sunday, 20 December, To pay/ }).click();
    await see(page, "Water");
    await page.getByRole("button", { name: "Later" }).click();
    await page.getByRole("button", { name: /^Sunday, 31 January, To pay/ }).click();
    await see(page, "Music");
    assert.equal(await page.getByRole("button", { name: "Add for this day" }).count(), 0);
    return [page, context];
  },
  "fuel: two full tanks give the mileage, a wrong meter is refused, and a service is noted": async () => {
    const { page, sql, context } = await open({ now: "2026-12-10T10:00:00+05:30" });
    const form = page.locator("dialog");
    await go(page, "/vehicles");
    await page.getByRole("button", { name: "Add vehicle" }).first().click();
    await form.getByLabel("Name").fill("Scooter");
    await form.getByLabel("Kind").selectOption("Scooter");
    await form.getByLabel("Kilometres between two services").fill("3000");
    await form.getByLabel("Kilometres at the last service").fill("9000");
    await form.locator("button[type=submit]").click();
    await form.waitFor({ state: "detached" });
    const fill = async (amount, litres, km, date, full = true) => {
      await page.getByRole("button", { name: "Add fuel" }).click();
      await form.getByLabel("Amount").fill(amount);
      await form.getByLabel("Litres").fill(litres);
      await form.getByLabel("Kilometres on the meter").fill(km);
      if (!full) await form.getByText("Not full").click();
      await form.getByLabel("Date").fill(date);
      await form.getByRole("button", { name: "Save" }).click();
    };
    await fill("500", "5", "11500", "2026-12-01");
    await form.waitFor({ state: "detached" });
    await see(page, "After two full tanks you see the real mileage.");
    await fill("200", "2", "11600", "2026-12-04", false);
    await form.waitFor({ state: "detached" });
    await fill("300", "3", "1175", "2026-12-08");
    await see(page, "This does not fit the kilometres you entered for other days.");
    await form.getByLabel("Kilometres on the meter").fill("11,750");
    await form.getByRole("button", { name: "Save" }).click();
    await form.waitFor({ state: "detached" });
    await see(page, "50 km a litre");
    await see(page, "₹2");
    await see(page, "The next service is in 250 km");
    await page.getByRole("button", { name: "Add another cost" }).click();
    assert.equal(await form.getByLabel("What for").inputValue(), "Service");
    await form.getByLabel("Amount").fill("1200");
    await form.getByRole("button", { name: "Save" }).click();
    await see(page, "The next service is in 3,000 km");
    assert.deepEqual(await sql("select amount::int a, category, description, odometer::int km, litres::float l, full_tank f, vehicle_id is not null v from expenses where user_id = $1 order by date, amount"), [
      { a: 500, category: "Transport", description: "Petrol", km: 11500, l: 5, f: true, v: true }, { a: 200, category: "Transport", description: "Petrol", km: 11600, l: 2, f: false, v: true },
      { a: 300, category: "Transport", description: "Petrol", km: 11750, l: 3, f: true, v: true }, { a: 1200, category: "Transport", description: "Service", km: null, l: null, f: null, v: true }]);
    await context.setOffline(true);
    await fill("100", "1", "11800", "2026-12-10", false);
    await form.waitFor({ state: "detached" });
    await context.setOffline(false);
    await page.evaluate(() => window.dispatchEvent(new Event("online")));
    for (let i = 0; i < 40 && (await sql("select 1 from expenses where user_id = $1 and odometer = 11800")).length !== 1; i++) await new Promise((r) => setTimeout(r, 200));
    assert.equal((await sql("select 1 from expenses where user_id = $1 and odometer = 11800")).length, 1);
    return [page, context];
  },
  "an insurance is announced before it ends, and renewing it moves the date and adds the cost": async () => {
    const { page, sql, context } = await open({ now: "2026-12-10T10:00:00+05:30" });
    const form = page.locator("dialog");
    await go(page, "/renewals");
    await page.getByRole("button", { name: "Add renewal or warranty" }).first().click();
    await form.getByLabel("Name").fill("Bike insurance");
    await form.getByLabel("Last day").fill("2026-12-20");
    await form.getByLabel("Amount").fill("1350");
    await form.locator("button[type=submit]").click();
    await form.waitFor({ state: "detached" });
    await see(page, "Ends in 10 days");
    await go(page, "/");
    await page.getByRole("button", { name: /alert/i }).first().click();
    await form.getByText("Bike insurance").waitFor();
    await page.keyboard.press("Escape");
    await go(page, "/renewals");
    await page.getByRole("button", { name: "Renewed" }).click();
    assert.equal(await form.getByLabel("New last day").inputValue(), "2027-12-20");
    await form.getByLabel("What it cost").fill("1400");
    await form.getByRole("button", { name: "Save" }).click();
    await see(page, "₹1,400 added to expenses");
    assert.deepEqual(await sql("select end_date::text d, amount::int a from renewals where user_id = $1"), [{ d: "2027-12-20", a: 1400 }]);
    assert.deepEqual(await sql("select amount::int a, date::text d, category, description from expenses where user_id = $1"), [{ a: 1400, d: "2026-12-10", category: "Other", description: "Bike insurance" }]);
    return [page, context];
  },
  "a free trial costs nothing yet, is announced, and can be kept or cancelled": async () => {
    const { page, sql, context } = await open();
    await go(page, "/subscriptions");
    for (const name of ["Films", "Books"]) {
      await page.getByRole("button", { name: "Add free trial" }).click();
      await page.getByLabel("Name").fill(name);
      await page.getByLabel("Price after the trial").fill("300");
      await page.getByLabel("The free trial ends on").fill(today);
      await page.locator("dialog button[type=submit]").click();
      await see(page, "Choose a day after today.");
      await page.getByLabel("The free trial ends on").fill(addDays(today, 1));
      await page.locator("dialog button[type=submit]").click();
      await page.locator("dialog").waitFor({ state: "detached" });
    }
    await see(page, "Free trials that are running: 2. If you keep them, ₹600 a month is added.");
    assert.match(await page.locator(".figures div", { hasText: "Each month" }).innerText(), /₹0/);
    await page.getByRole("button", { name: "Alerts: 2" }).click();
    await see(page, "The free trial ends tomorrow");
    await page.getByRole("button", { name: "Close" }).click();
    await page.locator(".cards > li", { hasText: "Films" }).getByRole("button", { name: "I keep it" }).click();
    await see(page, "It stays, and is paid from");
    await page.locator(".cards > li", { hasText: "Books" }).getByRole("button", { name: "I cancelled it" }).click();
    await page.locator(".cards > li", { hasText: "Books" }).waitFor({ state: "detached" });
    assert.match(await page.locator(".figures div", { hasText: "Each month" }).innerText(), /₹300/);
    assert.deepEqual(await sql("select name, trial_ends from subscriptions where user_id = $1"), [{ name: "Films", trial_ends: null }]);
    assert.equal((await sql("select 1 from expenses where user_id = $1")).length, 0);
    return [page, context];
  },
  "the story of a month can be turned like pages, and its picture has no amounts unless wanted": async () => {
    const { page, context, id } = await open();
    const m = addMonths(monthOf(today), -1);
    await backend.db.query("insert into expenses (user_id, amount, description, category, date) values ($1, 7777, 'Shoes', 'Shopping', $2), ($1, 20, 'Tea', 'Food', $2), ($1, 20, 'Tea', 'Food', $3), ($1, 20, 'Tea', 'Food', $3)", [id, `${m}-03`, `${m}-09`]);
    await go(page, "/reports");
    assert.equal(await page.getByRole("button", { name: "Story of the month" }).count(), 0);
    await page.getByRole("button", { name: "Earlier" }).click();
    await page.getByRole("button", { name: "Story of the month" }).click();
    const seen = [];
    for (;;) {
      await page.waitForTimeout(150);
      seen.push(await page.locator(".story-track > .now h3").innerText());
      if (!(await page.getByRole("button", { name: "Next", exact: true }).count())) break;
      await page.getByRole("button", { name: "Next", exact: true }).click();
    }
    assert.deepEqual(seen, ["Spent", "Most went to", "Biggest payment", "Most often", "Days without spending", "Share your month"]);
    await page.evaluate(() => { window.drawn = []; const old = CanvasRenderingContext2D.prototype.fillText; CanvasRenderingContext2D.prototype.fillText = function (text, ...rest) { window.drawn.push(text); return old.call(this, text, ...rest); }; });
    const save = async () => { const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Save or share the picture" }).click()]); await file.saveAs(`${OUT}-story.png`); return page.evaluate(() => window.drawn.splice(0).join(" | ")); };
    const quiet = await save();
    assert.ok(quiet.includes("Shopping") && !/₹|Shoes|Tea/.test(quiet), quiet);
    await page.getByText("Show amounts in the picture").click();
    assert.match(await save(), /₹7,777/);
    return [page, context];
  },
  "one search finds pages, people and entries, and an entry can be changed right there": async () => {
    const { page, context, id, sql } = await open();
    await backend.db.query("insert into expenses (user_id, amount, description, category, date) values ($1, 340, 'Swiggy dinner', 'Food', $2), ($1, 60, 'Swiggy tea', 'Food', $2)", [id, today]);
    await backend.db.query("insert into shares (user_id, person, amount, owed_to_me, date, note) values ($1, 'Ravi', 500, true, $2, 'Hotel')", [id, today]);
    await go(page, "/more");
    const box = page.getByLabel("Search everything");
    await box.fill("swiggy");
    await see(page, "Entries: 2 • ₹400 spent");
    assert.equal(await page.getByText("SIP Calculator").count(), 0);
    await page.getByRole("button", { name: "Change Swiggy tea" }).click();
    await page.getByLabel("Amount").fill("80");
    await page.locator("dialog button[type=submit]").click();
    await see(page, "Entries: 2 • ₹420 spent");
    assert.equal(Number((await sql("select amount from expenses where user_id = $1 and description = 'Swiggy tea'"))[0].amount), 80);
    await box.fill("zzzz");
    await see(page, "Nothing matches");
    await box.fill("petrol"); // a page is found by what people call it
    await page.getByRole("link", { name: "Vehicles and fuel" }).waitFor();
    await box.fill("ravi");
    await page.getByRole("link", { name: "Ravi" }).click();
    await page.getByRole("heading", { name: "Split bills" }).waitFor();
    return [page, context];
  },
  "a group is settled with few payments, sent to the others and saved once": async () => {
    const { page, context, sql } = await open({ android: {} });
    await go(page, "/group");
    await page.getByLabel("Names", { exact: true }).fill("Ravi, Asha, me, ravi");
    await page.getByRole("button", { name: "Add", exact: true }).click();
    const pay = async (amount, who, note, without) => {
      await page.getByRole("button", { name: "Add a payment" }).click();
      const form = page.locator("dialog[open]");
      await form.getByLabel("Amount").fill(amount);
      await form.getByLabel("Who paid?").selectOption({ label: who });
      await form.getByLabel("Note").fill(note);
      if (without) await form.getByRole("button", { name: without, exact: true }).click();
      await form.getByRole("button", { name: "Save" }).click();
      await form.waitFor({ state: "detached" });
    };
    await pay("9,000", "You", "Hotel");
    await pay("1200", "Ravi", "Boat", "Asha");
    await see(page, "₹10,200");
    await page.reload(); // the list stays on this device
    await see(page, "Paid ₹1,200, share ₹3,600");
    const list = () => page.locator("section", { has: page.getByRole("heading", { name: "Who pays whom" }) }).locator("li").allInnerTexts();
    await see(page, "Who pays whom");
    assert.deepEqual((await list()).map((x) => x.replace(/\s+/g, " ").trim()), ["Asha → You ₹3,000 📲", "Ravi → You ₹2,400 📲"]);
    await page.getByRole("button", { name: "Send to the group" }).click();
    await page.waitForFunction(() => window.shared);
    assert.match((await page.evaluate(() => window.shared)).replace(/[\u2066-\u2069]/g, ""), /Ravi → Asha Example: ₹2,400/);
    await page.getByRole("button", { name: "Save in Spendly" }).click();
    await page.locator("dialog[open]").getByRole("button", { name: "Save" }).click();
    await see(page, "Saved in Spendly on");
    assert.equal(await page.getByRole("button", { name: "Save in Spendly" }).count(), 0);
    assert.deepEqual(await sql("select amount::float, category from expenses where user_id = $1"), [{ amount: 3600, category: "Travel" }]);
    assert.deepEqual(await sql("select person, amount::float, owed_to_me from shares where user_id = $1 order by person"), [{ person: "Asha", amount: 3000, owed_to_me: true }, { person: "Ravi", amount: 2400, owed_to_me: true }]);
    await page.getByRole("button", { name: "Start a new group" }).click();
    await page.locator("dialog[open]").getByRole("button", { name: "Start a new group" }).click();
    await page.getByText("Ravi").first().waitFor({ state: "detached" });
    return [page, context];
  },
  "a choice stays, also when the app is closed in the same moment": async () => {
    const { page, context, id } = await open({ now: "2026-12-11T06:00:00Z" });
    await backend.db.query("insert into expenses (user_id, amount, description, category, date) values ($1, 50, 'Tea', 'Food', '2026-11-28')", [id]);
    await (await context.newCDPSession(page)).send("Emulation.setCPUThrottlingRate", { rate: 6 }); // like a slow phone
    await go(page, "/calendar");
    for (const name of ["10 days", "15 days", "10 days", "15 days", "10 days", "15 days"]) {
      await page.getByRole("button", { name, exact: true }).waitFor();
      await page.evaluate((n) => { [...document.querySelectorAll("button")].find((b) => b.textContent.trim() === n).click(); location.reload(); }, name);
      await page.waitForLoadState("load");
      await page.getByRole("button", { name, exact: true, pressed: true }).waitFor();
    }
    return [page, context];
  },
  "a goal for days without spending is kept on the device and shown on Home": async () => {
    const { page, context, id } = await open({ now: "2026-12-11T06:00:00Z" });
    await backend.db.query("insert into expenses (user_id, amount, description, category, date) values ($1, 50, 'Tea', 'Food', '2026-11-28'), ($1, 50, 'Tea', 'Food', '2026-12-05'), ($1, 50, 'Tea', 'Food', '2026-12-08')", [id]);
    await go(page, "/");
    assert.equal(await page.getByText("Days without spending").count(), 0);
    await go(page, "/calendar");
    await page.getByRole("button", { name: "10 days", exact: true }).click();
    await see(page, "8 of 10");
    await go(page, "/");
    await see(page, "8 of 10");
    await see(page, "Nothing spent so far today.");
    await add(page, "30");
    await see(page, "Today does not count, because something was spent.");
    return [page, context];
  },
  "the story of the year waits on Home at the end of December, and only its cards move": async () => {
    const { page, context, id } = await open({ now: "2026-12-28T06:00:00Z" });
    await backend.db.query("insert into expenses (user_id, amount, description, category, date) values ($1, 7000, 'Shoes', 'Shopping', '2026-03-04'), ($1, 500, 'Tea', 'Food', '2026-12-04'), ($1, 900, 'Older', 'Food', '2025-12-04')", [id]);
    await go(page, "/");
    await see(page, "Your 2026 in money");
    await page.getByRole("button", { name: "Story of the year" }).click();
    const place = () => page.locator("dialog[open] h2").first().evaluate((n) => n.getBoundingClientRect().left);
    const at = await place();
    await page.getByRole("button", { name: "Next", exact: true }).click();
    await page.getByRole("button", { name: "Next", exact: true }).click();
    await page.locator(".story-track > .now", { hasText: "Most expensive month" }).getByText("March").waitFor();
    assert.equal(await place(), at);
    return [page, context];
  },
  "the widget gets the amount, hides it behind a PIN, and its expenses are stored once": async () => {
    const { page, context, id, sql } = await open({ android: {}, now: "2026-12-14T09:00:00+05:30" });
    await sql("insert into budgets (id, total_budget) values ($1, 31000) on conflict (id) do update set total_budget = 31000");
    await go(page, "/");
    await page.waitForFunction(() => window.onTheWidget()?.days[0].budget);
    const first = await page.evaluate(() => window.onTheWidget());
    assert.deepEqual([first.user, first.hidden, first.days[0].value, first.kinds.length, first.texts.add], [id, false, 1722, 9, "Add expense"]);
    await page.evaluate((user) => window.pretendWidget({ id: "11111111-1111-4111-8111-111111111111", user, amount: "340.50", category: "Transport", description: "auto", date: "2026-12-14", at: Date.now() }), id);
    await see(page, "Added from the widget: 1");
    await page.waitForFunction(() => window.onTheWidget().days[0].value === 1381.5);
    await page.reload();
    await page.waitForSelector(".today");
    const stored = await sql("select amount::float, category, description, date::text from expenses where user_id = $1");
    assert.deepEqual(stored, [{ amount: 340.5, category: "Transport", description: "auto", date: "2026-12-14" }]);
    await go(page, "/settings");
    await page.getByRole("button", { name: "Add widget" }).click();
    await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    await see(page, "It is there.");
    await page.getByLabel("PIN lock").click();
    await page.getByLabel("PIN, 4 to 8 digits").fill("2468");
    await page.getByLabel("The same PIN again").fill("2468");
    await page.locator("dialog button[type=submit]").click();
    await page.waitForFunction(() => window.onTheWidget().hidden);
    await page.getByLabel("Show the amount on the widget").click();
    await page.waitForFunction(() => !window.onTheWidget().hidden);
    await page.getByRole("button", { name: "Sign out" }).last().click();
    await page.locator("dialog").getByRole("button", { name: "Sign out" }).click();
    await page.waitForFunction(() => window.onTheWidget() === null);
    return [page, context];
  },
  "a phone that cannot place a widget says how to do it": async () => {
    const { page, context } = await open({ android: { pin: false } });
    await go(page, "/settings");
    await page.getByRole("button", { name: "Add widget" }).click();
    await see(page, "Touch and hold an empty place on the home screen");
    return [page, context];
  },
  "a bill that went up is told in the alerts and on its page": async () => {
    const { page, context, id, sql } = await open({ now: "2026-12-14T09:00:00+05:30" });
    for (const [i, amount] of [900, 1000, 1100, 950, 1450].entries()) await sql("insert into bills (user_id, name, amount, category, due_date, is_paid) values ($1, 'Electricity', $2, 'Utilities', $3, $4)", [id, amount, `2026-${String(i + 8).padStart(2, "0")}-16`, i < 4]);
    for (const [i, amount] of [499, 499, 499, 649].entries()) await sql("insert into expenses (user_id, amount, category, description, date) values ($1, $2, 'Entertainment', 'Netflix', $3)", [id, amount, `2026-${String(i + 9).padStart(2, "0")}-10`]);
    await go(page, "/bills");
    await see(page, "₹475 more than usual");
    await page.getByRole("button", { name: "Alerts: 3" }).click();
    await see(page, "Electricity is higher than usual");
    await see(page, "Netflix costs more now");
    await see(page, "₹150 more than before");
    return [page, context];
  },
  "the evening reminder is planned for a week, and a phone that forbids it is explained": async () => {
    const strict = await open({ android: {} });
    await go(strict.page, "/settings");
    await strict.page.getByLabel("Evening reminder").click();
    await see(strict.page, "Your phone does not allow notifications from Spendly.");
    assert.equal(await strict.page.getByLabel("Evening reminder").isChecked(), false);
    await strict.context.close();
    const { page, context } = await open({ android: { notify: true } });
    await go(page, "/settings");
    await page.getByLabel("Evening reminder").click();
    await page.waitForFunction(() => window.planned?.length >= 6);
    const planned = await page.evaluate(() => window.planned.map((x) => [new Date(x.schedule.at).getHours(), x.body]));
    assert.ok(planned.length <= 7 && planned.every(([hour, body]) => hour === 20 && body.startsWith("Did you spend something today?")), JSON.stringify(planned));
    await page.reload();
    await page.waitForFunction(() => window.planned?.length >= 6); // still on after a restart
    const web = await open();
    await go(web.page, "/settings");
    assert.equal(await web.page.getByLabel("Evening reminder").count(), 0); // a website cannot do it
    await web.context.close();
    return [page, context];
  },
  "a fingerprint opens the lock when it is switched on, else the PIN does": async () => {
    const { page, context } = await open({ android: {} });
    await go(page, "/settings");
    assert.equal(await page.getByText("Fingerprint or face").count(), 0);
    await page.getByLabel("PIN lock").click();
    await page.getByLabel("PIN, 4 to 8 digits").fill("4821");
    await page.getByLabel("The same PIN again").fill("4821");
    await page.locator("dialog button[type=submit]").click();
    await see(page, "PIN set");
    await page.evaluate(() => sessionStorage.setItem("finger", "no"));
    await page.getByLabel("Fingerprint or face").click();
    await see(page, "It was not switched on.");
    await page.goto(url);
    await see(page, "Enter your PIN");
    assert.equal(await page.getByRole("button", { name: "Use fingerprint or face" }).count(), 0);
    await page.getByLabel("PIN").fill("4821");
    await page.getByRole("button", { name: "Open", exact: true }).click();
    await page.waitForSelector(".today");
    await page.evaluate(() => sessionStorage.setItem("finger", "yes"));
    await go(page, "/settings").catch(() => {});
    await page.getByLabel("PIN").first().fill("4821").catch(() => {});
    await page.getByRole("button", { name: "Open", exact: true }).click({ timeout: 2000 }).catch(() => {});
    await page.getByLabel("Fingerprint or face").click();
    await page.waitForTimeout(300);
    await page.goto(url);
    await page.waitForSelector(".today"); // open without typing
    await page.evaluate(() => sessionStorage.setItem("finger", "no"));
    await page.goto(url);
    await page.getByRole("button", { name: "Use fingerprint or face" }).waitFor();
    assert.equal(await page.locator(".today").count(), 0);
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
    page.on("request", (r) => { if (!r.url().startsWith(url)) sent.push(r.url()); }); // the app may load its own parts
    await page.getByRole("button", { name: "Where did most of my money go?" }).click();
    await see(page, "Most went to Food: ₹300, 75% of the spending.");
    await page.getByRole("button", { name: "How much am I saving this month?" }).click();
    await see(page, "Add your income to see how much you save.");
    assert.deepEqual(sent, []);
    return [page, context];
  },
  "accounts keep the balance: payments, a bank message, moving money and undo": async () => {
    const { page, sql, context } = await open();
    await go(page, "/accounts");
    const make = async (name, kind, balance, tail) => {
      await page.getByRole("button", { name: "Add account" }).first().click();
      const d = page.locator("dialog");
      await d.getByLabel("Name").fill(name);
      await d.getByLabel("Kind").selectOption(kind);
      await d.getByLabel("What is in it now").fill(balance);
      if (tail) await d.getByLabel(/Last 4 digits/).fill(tail);
      await d.locator("button[type=submit]").click();
      await d.waitFor({ state: "detached" });
    };
    await make("My bank", "Bank", "10,000", "1234");
    await make("Purse", "Cash", "500");
    await see(page, "₹10,500");
    await page.getByRole("button", { name: "Move money" }).click();
    await page.getByLabel("Amount").fill("2000");
    await page.locator("dialog button[type=submit]").click();
    await see(page, "₹2,000 moved");
    await see(page, "₹8,000");
    await see(page, "₹2,500");
    assert.equal((await sql("select 1 from expenses where user_id = $1")).length, 0); // moving is not spending
    await page.getByRole("button", { name: "Add expense or income" }).click();
    await page.getByLabel("Amount").fill("300");
    await page.getByLabel("Paid from").selectOption({ label: "💵 Purse" });
    await page.locator("dialog button[type=submit]").click();
    await see(page, "₹2,200");
    await see(page, "₹10,200");
    await go(page, "/expenses");
    await page.getByRole("button", { name: /^Delete / }).first().click();
    await go(page, "/accounts");
    await see(page, "₹10,500"); // without the expense the money is back
    await go(page, "/");
    await page.getByLabel("What did you spend or receive?").fill("Rs.340.00 debited from A/c XX1234 to SWIGGY via UPI Ref 635912345678. Avl Bal Rs 7,111.50");
    await see(page, "Balance ₹7,111.50");
    await page.getByRole("button", { name: "Add 1 entry" }).click();
    await see(page, "Entries added: 1"); // the amount alone is on the page before it is saved
    await go(page, "/accounts");
    await see(page, "₹9,611.50");
    const [bank] = await sql("select balance::float b from accounts where user_id = $1 and tail = '1234'");
    assert.equal(bank.b, 7111.5);
    return [page, context];
  },
  "a question gets its answer, on the adviser's page and on Home, and nothing is sent": async () => {
    const { page, sql, context, id } = await open();
    const before = `${addMonths(monthOf(today), -1)}-10`;
    await sql("insert into expenses (user_id, amount, category, description, date) values ($1, 340, 'Food', 'Swiggy', $2), ($1, 200, 'Food', 'Swiggy dinner', $3), ($1, 60, 'Food', 'Chai', $3)", [id, today, before]);
    await go(page, "/advisor");
    const sent = [];
    page.on("request", (r) => { if (!r.url().startsWith(url)) sent.push(r.url()); });
    const ask = async (q) => { await page.getByLabel("Ask about your money").fill(q); await page.getByRole("button", { name: "Ask", exact: true }).click(); };
    await ask("How much did I spend on Swiggy last month?");
    await see(page, "You spent ₹200 on swiggy.");
    await ask("pichle mahine khane pe kitna kharch hua");
    await see(page, "You spent ₹260 on Food.");
    await ask("what is the weather today");
    await see(page, "That question wasn't understood.");
    await page.getByRole("button", { name: "What do my subscriptions cost?" }).click();
    await see(page, "No subscription is recorded.");
    await go(page, "/");
    sent.length = 0;
    const field = page.getByLabel("What did you spend or receive?");
    await field.fill("how much did I spend on swiggy this month");
    await see(page, "You spent ₹340 on swiggy.");
    assert.equal(await page.getByRole("button", { name: /^Add (1|\d+) entr/ }).count(), 0);
    await field.press("Enter");
    await field.fill("chai 20");
    await page.getByRole("button", { name: "Add 1 entry" }).waitFor();
    assert.deepEqual(sent, []);
    assert.equal((await sql("select 1 from expenses where user_id = $1")).length, 3);
    return [page, context];
  },
  "a photo of a bill fills in the entry, on the device, and nothing is saved before the person says so": async () => {
    const { page, sql, context } = await open({ android: {} });
    const draw = async (seedOf, level) => {
      const made = receipt(seedOf, level);
      const other = await browser.newPage({ viewport: { width: 900, height: 1200 }, deviceScaleFactor: 1.6 });
      await other.setContent(made.page);
      const buffer = await other.screenshot({ type: "jpeg", quality: made.quality });
      await other.close();
      return { made, file: { name: "bill.jpg", mimeType: "image/jpeg", buffer } };
    };
    const { made, file } = await draw(301, 1);
    const sent = [];
    page.on("request", (r) => { if (!r.url().startsWith(url) && !r.url().startsWith("blob:")) sent.push(r.url()); });
    await page.getByRole("button", { name: "Scan a bill" }).click();
    await page.getByLabel("Choose a picture").setInputFiles(file);
    await page.getByText("Compare it with the bill before you save.").waitFor({ timeout: 40000 });
    assert.equal(await page.getByLabel("Amount").inputValue(), String(made.total));
    assert.equal(await page.getByLabel("Date").inputValue(), made.date);
    assert.equal((await page.getByLabel("Note").inputValue()).toLowerCase(), made.shop.toLowerCase());
    assert.equal(await page.locator("dialog").getByLabel("Category").inputValue(), made.category);
    assert.deepEqual(sent, []);
    assert.equal((await sql("select 1 from expenses where user_id = $1")).length, 0);
    await page.locator("dialog button[type=submit]").click();
    await page.locator("dialog").waitFor({ state: "detached" });
    const [saved] = await sql("select amount::float a, category c, date::text d from expenses where user_id = $1");
    assert.deepEqual(saved, { a: made.total, c: made.category, d: made.date });
    await page.waitForFunction(() => window.photosForgotten === 1); // the Android app deletes the camera's file
    // Something that is no picture, and a picture without writing.
    await page.getByRole("button", { name: "Scan a bill" }).click();
    await page.getByLabel("Choose a picture").setInputFiles({ name: "x.jpg", mimeType: "image/jpeg", buffer: Buffer.from("no picture") });
    await see(page, "This picture could not be read.");
    const empty = await page.evaluate(async () => { const c = new OffscreenCanvas(600, 800); c.getContext("2d").fillRect(0, 0, 600, 800); return Array.from(new Uint8Array(await (await c.convertToBlob()).arrayBuffer())); });
    await page.getByLabel("Choose a picture").setInputFiles({ name: "y.png", mimeType: "image/png", buffer: Buffer.from(empty) });
    await see(page, "No writing was found in this picture.");
    return [page, context];
  },
  "a bill is read without a connection once the reader is there": async () => {
    const { page, context } = await open({ serviceWorkers: "allow" });
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.reload();
    await page.waitForFunction(() => navigator.serviceWorker.controller);
    await page.waitForLoadState("networkidle");
    const made = receipt(302, 0);
    const other = await browser.newPage({ viewport: { width: 900, height: 1200 }, deviceScaleFactor: 1.6 });
    await other.setContent(made.page);
    const file = { name: "bill.jpg", mimeType: "image/jpeg", buffer: await other.screenshot({ type: "jpeg", quality: 85 }) };
    await other.close();
    const scan = async (text) => { await page.getByLabel("Choose a picture").setInputFiles(file); await page.getByText(text).waitFor({ timeout: 40000 }); };
    await page.getByRole("button", { name: "Add expense or income" }).click();
    await context.setOffline(true);
    await scan("This part is not on your device yet.");
    await context.setOffline(false);
    await scan("Compare it with the bill before you save.");
    await page.getByRole("button", { name: "Cancel" }).click();
    await context.setOffline(true);
    await page.reload();
    await page.getByRole("button", { name: "Add expense or income" }).click();
    await scan("Compare it with the bill before you save.");
    assert.equal(await page.getByLabel("Amount").inputValue(), String(made.total));
    await context.setOffline(false);
    return [page, context];
  },
  "a shopping list is written, ticked, bought as one expense, and sent": async () => {
    const { page, sql, context, id } = await open();
    await page.addInitScript(() => { Object.defineProperty(navigator, "share", { value: undefined }); Object.defineProperty(navigator, "clipboard", { value: { writeText: async (x) => { window.copied = x; } } }); });
    await backend.db.query("insert into shopping (user_id, name, quantity, price, wanted, bought) values ($1, 'Milk', '1', 30, false, $2), ($1, 'Gas cylinder', '1', 900, false, $3)", [id, { [addDays(today, -3)]: { price: 30, quantity: "1" } }, Object.fromEntries([-119, -79, -39].map((n) => [addDays(today, n), { price: 900, quantity: "1" }]))]);
    await go(page, "/shopping");
    await page.getByLabel("What do you need?").fill("milk 2, Atta 5 kg");
    await page.getByRole("button", { name: "Add to the list" }).click();
    await see(page, "Atta");
    const box = (name) => page.locator(".pick li", { hasText: name }).getByRole("checkbox");
    await box("Milk").waitFor(); // the same thing as before, so it is not there twice
    await page.getByLabel("What do you need?").fill(" , ");
    await page.getByRole("button", { name: "Add to the list" }).click();
    await see(page, "Write what you need, like");
    await page.getByRole("button", { name: "Send the list" }).click();
    await see(page, "Copied. Paste it into a chat.");
    const sent = await page.evaluate(() => window.copied);
    assert.ok(sent.startsWith("Shopping list\n") && sent.includes("• Milk 2") && sent.includes("• Atta 5 kg"), sent);
    await page.locator("li", { hasText: "Gas cylinder" }).getByRole("button", { name: "Add" }).click(); // it lasts 40 days, and 39 have passed
    await box("Gas cylinder").waitFor();
    await box("Milk").check();
    await box("Atta").check();
    await go(page, "/shopping");
    await page.getByRole("button", { name: "Bought: 2" }).click(); // the ticks are still there
    const dialog = page.locator("dialog");
    assert.equal(await dialog.getByLabel("Milk, 2").inputValue(), "30");
    await dialog.getByLabel("Milk, 2").fill("");
    await dialog.locator("button[type=submit]").click();
    await dialog.locator(".error").waitFor(); // nothing is known about what it cost
    await dialog.getByLabel("Milk, 2").fill("62.50");
    await dialog.getByLabel("Atta, 5 kg").fill("285");
    await dialog.locator("button[type=submit]").click();
    await see(page, "₹347.50 added to expenses");
    const [spent, ...more] = await sql("select amount, category, description from expenses where user_id = $1");
    assert.equal(more.length, 0);
    assert.deepEqual([Number(spent.amount), spent.category, spent.description.split(", ").sort()], [347.5, "Groceries", ["Atta", "Milk"]]);
    const rows = await sql("select name, wanted, price, bought from shopping where user_id = $1 order by name");
    assert.deepEqual(rows.map((x) => [x.name, x.wanted, Number(x.price), Object.keys(x.bought).length]), [["Atta", false, 285, 1], ["Gas cylinder", true, 900, 3], ["Milk", false, 62.5, 2]]);
    await go(page, "/");
    await see(page, "Open the list");
    return [page, context];
  },
  "a wish waits, and what is not bought counts as kept": async () => {
    const { page, sql, context, id } = await open();
    await backend.db.query("insert into wishes (user_id, name, price, wait_until) values ($1, 'Shoes', 2799, $2)", [id, addDays(today, -1)]);
    await go(page, "/wishes");
    await see(page, "The wait is over. Do you still want it?");
    await page.getByRole("button", { name: "Add a wish" }).click();
    await page.getByLabel("What would you like?").fill("Phone");
    await page.getByLabel("Price").fill("20000");
    await page.locator("dialog button[type=submit]").click();
    await see(page, "Wait 30 more days");
    const card = (name) => page.locator(".cards > li", { hasText: name });
    await card("Phone").getByRole("button", { name: "No longer want it" }).click();
    await see(page, "₹20,000 kept");
    assert.match(await page.locator(".today").innerText(), /₹20,000/);
    await page.getByRole("button", { name: "Undo" }).click();
    await see(page, "Wait 30 more days");
    assert.equal(await page.locator(".today").count(), 0);
    await card("Shoes").getByRole("button", { name: "Bought it" }).click();
    await page.getByLabel("What it cost").fill("2500");
    await page.locator("dialog button[type=submit]").click();
    await see(page, "₹2,500 added to expenses");
    assert.deepEqual(await sql("select amount::float, category, description from expenses where user_id = $1"), [{ amount: 2500, category: "Shopping", description: "Shoes" }]);
    assert.deepEqual((await sql("select name, state from wishes where user_id = $1 order by name")).map((x) => x.state), ["waiting", "bought"]);
    return [page, context];
  },
  "money for something sent back leaves the expense, waits, and comes in once": async () => {
    const { page, sql, context, id } = await open({ now: "2026-12-28T06:00:00Z" }); // the list shows one month, so the day is fixed
    await backend.db.query("insert into expenses (user_id, amount, description, category, date) values ($1, 1500, 'Shoe shop', 'Shopping', $2)", [id, "2026-12-08"]);
    await go(page, "/expenses");
    await page.locator(".icon-button[aria-label*='Shoe shop']").first().click();
    await page.getByRole("button", { name: "Money comes back" }).click();
    const dialog = page.locator("dialog");
    await dialog.getByLabel("Amount").fill("1600");
    await dialog.locator("button[type=submit]").click();
    await see(page, "This is more than the expense.");
    await dialog.getByLabel("Amount").fill("500");
    await dialog.getByLabel("Sent back on").fill("2026-12-16");
    await dialog.locator("button[type=submit]").click();
    await see(page, "Waiting for ₹500 from Shoe shop");
    assert.deepEqual(await sql("select amount::float from expenses where user_id = $1"), [{ amount: 1000 }]);
    await go(page, "/split");
    await see(page, "Not back after 12 days");
    assert.equal(await page.getByRole("button", { name: "Send a reminder" }).count(), 0);
    await page.getByRole("button", { name: "The money is back" }).click();
    if (await dialog.count()) await dialog.locator("button[type=submit]").click();
    await page.getByText("Not back after 12 days").waitFor({ state: "detached" });
    assert.deepEqual(await sql("select amount::float, settled from shares where user_id = $1"), [{ amount: 500, settled: true }]);
    assert.deepEqual(await sql("select amount::float from expenses where user_id = $1"), [{ amount: 1000 }]);
    return [page, context];
  },
  "rent receipts become a PDF on the device, and nothing about the landlord is sent": async () => {
    const { page, context, id } = await open({ now: "2026-07-10T09:00:00+05:30" });
    for (const day of ["2026-04-03", "2026-05-03"]) await backend.db.query("insert into expenses (user_id, amount, description, category, date) values ($1, 16000, 'Rent', 'Rent', $2)", [id, day]);
    const sent = [];
    page.on("request", (r) => sent.push(`${r.url()} ${r.postData() ?? ""}`));
    await go(page, "/rent");
    await page.getByRole("button", { name: "Enter the rent details" }).click();
    const dialog = page.locator("dialog");
    assert.equal(await dialog.getByLabel("Rent for a month").inputValue(), "16000");
    await dialog.getByLabel("Landlord's name").fill("Ramesh Landlord");
    await dialog.getByLabel("Address of the home").fill("Flat 4, Example Road, Hyderabad");
    await dialog.getByLabel("Landlord's PAN").fill("12345");
    await dialog.locator("button[type=submit]").click();
    await see(page, "A PAN has 5 letters");
    await dialog.getByLabel("Landlord's PAN").fill("abcde1234f");
    await dialog.locator("button[type=submit]").click();
    await dialog.waitFor({ state: "detached" });
    assert.deepEqual(await page.locator(".pick input").evaluateAll((all) => all.map((x) => x.checked)), [true, true, false, false]); // only what was paid
    const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Save or share the PDF" }).click()]);
    assert.equal(file.suggestedFilename(), "rent-receipts-2026-27.pdf");
    assert.equal(readFileSync(await file.path()).subarray(0, 5).toString(), "%PDF-");
    await go(page, "/rent");
    await see(page, "Ramesh Landlord");
    assert.ok(!sent.some((x) => /Ramesh|ABCDE1234F|Example Road/i.test(decodeURIComponent(x))));
    for (const [label, value] of [[/Basic salary/, "50000"], [/House rent allowance/, "20000"]]) await page.getByLabel(label).fill(value);
    await page.getByLabel("Rent for a month").fill("18000");
    await see(page, "₹1,56,000"); // 2,16,000 of rent less a tenth of 6,00,000
    return [page, context];
  },
  "an own category is made, understood, renamed and joined with another": async () => {
    const { page, sql, context } = await open();
    const kinds = () => sql("select category c, count(*)::int n from expenses where user_id = $1 group by 1 order by 1");
    await page.getByRole("button", { name: "Add expense or income" }).click();
    const dialog = page.locator("dialog");
    await dialog.getByLabel("Amount").fill("450");
    await dialog.getByLabel("Category", { exact: true }).selectOption({ label: "➕ New category…" });
    await dialog.locator("button[type=submit]").click(); // without a name nothing is saved
    await dialog.locator(".error").first().waitFor();
    await dialog.getByLabel("Name of the new one").fill(" cricket  club ");
    await dialog.locator("button[type=submit]").click();
    await see(page, "₹450 saved");
    assert.deepEqual(await kinds(), [{ c: "Cricket club", n: 1 }]);
    await go(page, "/budget");
    await page.getByRole("button", { name: "New category" }).click();
    await dialog.getByRole("button", { name: "Pets" }).click();
    await dialog.getByLabel("Limit for each month").fill("1000");
    await dialog.getByRole("button", { name: "Add category" }).click();
    await see(page, "Pets added");
    await go(page, "/");
    await page.getByLabel("What did you spend or receive?").fill("pets 300, cricket club 200");
    await page.getByRole("button", { name: /^Add 2 entries/ }).click();
    await see(page, "Entries added: 2");
    assert.deepEqual(await kinds(), [{ c: "Cricket club", n: 2 }, { c: "Pets", n: 1 }]);
    await go(page, "/budget");
    await page.getByRole("button", { name: /Cricket club/ }).first().click();
    await page.getByRole("button", { name: "Change the name" }).click();
    await dialog.getByLabel("New name").fill("PETS");
    await dialog.locator("button[type=submit]").click();
    await see(page, "Name changed");
    assert.deepEqual(await kinds(), [{ c: "Pets", n: 3 }]);
    await go(page, "/advisor");
    await page.getByLabel("Ask about your money", { exact: true }).fill("how much did I spend on pets this month?");
    await page.keyboard.press("Enter");
    await page.locator(".bubble", { hasText: "₹950" }).waitFor();
    return [page, context];
  },
  "a backup is saved, and comes back after deleting everything and in another account": async () => {
    const { page, sql, context, id } = await open();
    const purse = "00000000-0000-4000-8000-0000000000a1";
    await backend.db.query("insert into accounts (id, user_id, name, kind, balance) values ($1, $2, 'Purse', 'Cash', 900)", [purse, id]);
    await backend.db.query("insert into expenses (user_id, amount, description, category, date, account_id) values ($1, 40, 'Tea', 'Food', $2, $3), ($1, 60, 'Bus', 'Transport', $2, null)", [id, today, purse]);
    await backend.db.query("insert into goals (user_id, name, target, saved) values ($1, 'Bike', 90000, 5000)", [id]);
    const all = (who) => sql("select e.amount::int a, e.description d, a.name n from expenses e left join accounts a on a.id = e.account_id and a.user_id = e.user_id where e.user_id = $1 order by 1", [who]);
    const before = await all(id);
    await go(page, "/settings");
    const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Save a backup" }).click()]);
    assert.equal(file.suggestedFilename(), `spendly-backup-${today}.json`);
    await see(page, "Last saved on this device");
    const saved = { name: "backup.json", mimeType: "application/json", buffer: readFileSync(await file.path()) };
    const choose = (on, one) => on.locator('input[type=file][accept*="json"]').setInputFiles(one);
    await choose(page, { ...saved, buffer: Buffer.from("{}") });
    await see(page, "This is not a Spendly backup");
    await choose(page, saved);
    await see(page, "Everything in this file is already here.");
    await page.locator("dialog").getByRole("button", { name: "Close" }).last().click();
    for (const table of ["expenses", "goals", "accounts"]) await backend.db.query(`delete from ${table} where user_id = $1`, [id]);
    await go(page, "/settings");
    const back = async (on) => {
      await choose(on, saved);
      await see(on, "Only what is missing is added");
      await on.getByRole("button", { name: "Restore", exact: true }).click();
      await see(on, "Restored: 4");
    };
    await back(page);
    assert.deepEqual(await all(id), before);
    const other = await open();
    await go(other.page, "/settings");
    await back(other.page);
    assert.deepEqual(await all(other.id), before);
    assert.deepEqual(await all(id), before); // the first account keeps its own
    assert.deepEqual(other.page.failures, []);
    await other.context.close();
    return [page, context];
  },
  "the payday plan shows what is promised and what is left a day": async () => {
    const { page, context, id } = await open({ now: "2026-12-02T06:00:00Z" });
    await backend.db.query("insert into income (user_id, amount, type, date) values ($1, 50000, 'Salary', '2026-10-01'), ($1, 50000, 'Salary', '2026-11-01'), ($1, 50000, 'Salary', '2026-12-01')", [id]);
    await backend.db.query("insert into expenses (user_id, amount, description, category, date) values ($1, 2000, 'Food for the month', 'Food', '2026-12-01')", [id]);
    await backend.db.query("insert into bills (user_id, name, amount, due_date) values ($1, 'Electricity', 1800, '2026-12-10'), ($1, 'Next year', 999, '2027-01-10')", [id]);
    await backend.db.query("insert into goals (user_id, name, target, saved, deadline) values ($1, 'Bike', 90000, 0, '2027-06-02')", [id]);
    await go(page, "/");
    await see(page, "Your salary is here");
    await page.getByRole("link", { name: "Make a plan" }).click();
    await see(page, "For each day until 1 Jan");
    assert.equal(await page.getByLabel("Money you have now").inputValue(), "48000");
    assert.equal(await page.getByText("Next year").count(), 0);
    const each = async (text) => { await page.locator(".hero, .today").getByText(text, { exact: true }).first().waitFor(); };
    await each(`₹${Math.floor((48000 - 1800 - Math.ceil(90000 / (182 / 30.44))) / 30).toLocaleString("en-IN")}`);
    await page.getByRole("checkbox").uncheck();
    await each("₹1,540"); // 46,200 for 30 days
    await page.getByLabel("Money you have now").fill("800");
    await see(page, "Missing until 1 Jan");
    await each("₹1,000");
    await page.reload(); // the tick stays on this device
    await each("₹1,540");
    return [page, context];
  },
  "the cash is counted, and the difference becomes an expense or a new balance": async () => {
    const { page, sql, context, id } = await open();
    await backend.db.query("insert into accounts (user_id, name, kind, balance, balance_at) values ($1, 'Purse', 'Cash', 1300, now() - interval '1 hour')", [id]);
    const count = async (notes) => {
      await go(page, "/accounts");
      await page.getByRole("button", { name: "Count your cash" }).click();
      for (const [note, n] of notes) await page.getByLabel(`₹${note}`, { exact: true }).fill(String(n));
    };
    await count([[500, 2], [100, 1], [5, 3]]);
    await see(page, "₹185 less than expected");
    await page.locator("dialog button[type=submit]").click();
    await see(page, "₹185 added to expenses");
    assert.deepEqual(await sql("select amount::int a, category c, description d from expenses where user_id = $1"), [{ a: 185, c: "Other", d: "Cash count" }]);
    await count([[500, 2], [100, 1], [5, 3]]);
    await see(page, "It is exactly right.");
    await page.getByLabel("₹200", { exact: true }).fill("1");
    await see(page, "₹200 more than expected.");
    await page.locator("dialog button[type=submit]").click();
    await see(page, "₹1,315 saved");
    assert.deepEqual(await sql("select balance::int b from accounts where user_id = $1"), [{ b: 1315 }]);
    return [page, context];
  },
  "two packs are compared by the price of the same amount": async () => {
    const { page, context } = await open();
    await go(page, "/shopping");
    const pack = (n) => page.getByRole("group", { name: `Pack ${n}` });
    const fill = async (n, price, size, unit) => { await pack(n).getByLabel("Price").fill(price); await pack(n).getByLabel("How much").fill(size); await pack(n).getByLabel("Unit").selectOption(unit); };
    await see(page, "Enter the price and the amount of two packs.");
    await fill(1, "48", "500", "g");
    await fill(2, "90", "1", "kg");
    await see(page, "Pack 2 is 6% cheaper.");
    await page.getByRole("button", { name: "Add a third pack" }).click();
    await fill(3, "400", "5", "kg");
    await see(page, "Pack 3 is 17% cheaper.");
    await fill(3, "400", "5", "l");
    await see(page, "cannot be compared with each other");
    return [page, context];
  },
  "a UPI ID is saved, the code on the screen asks for the right amount, and signing out removes it": async () => {
    const { page, context, id } = await open({ android: {} });
    await backend.db.query("insert into shares (user_id, person, amount, note, date, owed_to_me) values ($1, 'Ravi', 450.50, 'Dinner & chai', $2, true), ($1, 'Meena', 300, 'Groceries', $2, false)", [id, today]);
    // Reads the picture as a camera would, from what the browser really drew.
    const read = async () => {
      const code = page.locator(".qr:visible");
      await code.scrollIntoViewIfNeeded();
      const shot = [...await code.screenshot()];
      const { width, height, data } = await page.evaluate(async (bytes) => {
        const image = await createImageBitmap(new Blob([new Uint8Array(bytes)]));
        const pen = new OffscreenCanvas(image.width, image.height).getContext("2d");
        pen.drawImage(image, 0, 0);
        return { width: image.width, height: image.height, data: [...pen.getImageData(0, 0, image.width, image.height).data] };
      }, shot);
      const found = jsqr(Uint8ClampedArray.from(data), width, height);
      assert.ok(found, "the code cannot be read");
      assert.ok(found.data.startsWith("upi://pay?"), found.data);
      return Object.fromEntries(new URLSearchParams(found.data.split("?")[1]));
    };
    await go(page, "/upi");
    await page.getByLabel("Your UPI ID").fill("asha@example.test"); // a mail address
    await page.getByRole("button", { name: "Save" }).click();
    await see(page, "A UPI ID looks like name@bank.");
    await page.getByLabel("Your UPI ID").fill(" Asha.1@Bank ");
    await page.getByRole("button", { name: "Save" }).click();
    await see(page, "asha.1@bank");
    assert.deepEqual(await read(), { pa: "asha.1@bank", pn: "Asha Example", cu: "INR" });
    await page.getByLabel("Amount, or leave it empty").fill("1250.5");
    await page.getByLabel("Note").fill("Rent & food");
    await see(page, "₹1,250.50");
    assert.deepEqual(await read(), { pa: "asha.1@bank", pn: "Asha Example", am: "1250.50", cu: "INR", tn: "Rent & food" });
    await go(page, "/split");
    const card = (name) => page.locator("ul.cards > li").filter({ hasText: name });
    assert.equal(await card("Meena").getByRole("button", { name: "QR code" }).count(), 0); // the money goes the other way
    await card("Ravi").getByRole("button", { name: "QR code" }).click();
    await see(page, "Ravi pays you");
    assert.deepEqual(await read(), { pa: "asha.1@bank", pn: "Asha Example", am: "450.50", cu: "INR", tn: "Dinner & chai" });
    await page.keyboard.press("Escape");
    await card("Ravi").getByRole("button", { name: "Send a reminder" }).click();
    await page.waitForFunction(() => window.shared);
    assert.match((await page.evaluate(() => window.shared)).replace(/[\u2066-\u2069]/g, ""), /₹450\.50 is still open[^]*Pay by UPI: asha\.1@bank/);
    await go(page, "/settings");
    await page.getByRole("button", { name: "Sign out" }).click();
    await page.locator("dialog").getByRole("button", { name: "Sign out" }).click();
    await page.getByRole("heading", { name: "Sign in" }).waitFor();
    const left = await page.evaluate(() => new Promise((done) => { const r = indexedDB.open("spendly"); r.onsuccess = () => { const q = r.result.transaction("kept").objectStore("kept").getAllKeys(); q.onsuccess = () => done([...q.result, ...Object.values(localStorage)].join()); }; }));
    assert.ok(!left.includes("asha.1"), left);
    return [page, context];
  },
  "several entries are changed or deleted together, and both can be undone": async () => {
    const { page, sql, context, id } = await open();
    await backend.db.query("insert into expenses (user_id, amount, description, category, date) values ($1, 20, 'Chai', 'Other', $2), ($1, 150, 'Auto', 'Other', $2), ($1, 90, 'Samosa', 'Food', $2)", [id, today]);
    const all = async () => Object.fromEntries((await sql("select description d, category c from expenses where user_id = $1")).map((x) => [x.d, x.c]));
    const before = { Chai: "Other", Auto: "Other", Samosa: "Food" };
    await go(page, "/expenses");
    await page.getByRole("button", { name: "Select several" }).click();
    const bar = page.locator(".several");
    assert.equal(await bar.getByRole("button", { name: "Delete" }).isDisabled(), true);
    await bar.getByRole("button", { name: "Select all" }).click();
    await see(page, "Selected: 3 • ₹260");
    await page.getByRole("searchbox").fill("chai"); // what is hidden is not touched
    await see(page, "Selected: 1 • ₹20");
    await page.getByRole("searchbox").fill("");
    await see(page, "Selected: 3 • ₹260");
    await page.getByRole("checkbox", { name: "Samosa" }).uncheck();
    await see(page, "Selected: 2 • ₹170");
    await bar.getByRole("button", { name: "Change" }).click();
    const form = page.locator("dialog[open]");
    await form.getByRole("button", { name: "Save changes" }).click();
    await see(page, "Choose what should change.");
    await form.getByLabel("Category").selectOption("Transport");
    await form.getByRole("button", { name: "Save changes" }).click();
    await see(page, "Changed: 2");
    assert.deepEqual(await all(), { Chai: "Transport", Auto: "Transport", Samosa: "Food" });
    await page.getByRole("button", { name: "Undo" }).click();
    await page.getByRole("button", { name: "Undo" }).waitFor({ state: "detached" });
    await page.waitForLoadState("networkidle");
    assert.deepEqual(await all(), before);
    await page.getByRole("button", { name: "Select several" }).click();
    for (const name of ["Chai", "Auto"]) await page.getByRole("checkbox", { name }).check();
    await bar.getByRole("button", { name: "Delete" }).click();
    await see(page, "Entries to delete: 2, together ₹170.");
    await form.getByRole("button", { name: "Delete" }).click();
    await see(page, "Deleted: 2");
    assert.deepEqual(await all(), { Samosa: "Food" });
    await page.getByRole("button", { name: "Undo" }).click();
    await see(page, "Chai");
    await page.waitForLoadState("networkidle");
    assert.deepEqual(await all(), before);
    return [page, context];
  },
  "needs, wants and savings follow the choices of the person, which stay on the device": async () => {
    const { page, context, id } = await open({ now: "2026-12-20T06:00:00Z" });
    await backend.db.query("insert into income (user_id, amount, type, date) values ($1, 50000, 'Salary', '2026-12-01')", [id]);
    await backend.db.query("insert into expenses (user_id, amount, category, date) values ($1, 20000, 'Rent', '2026-12-02'), ($1, 10000, 'Food', '2026-12-05'), ($1, 12000, 'Shopping', '2026-12-06'), ($1, 700, 'Food', '2026-11-06')", [id]);
    await go(page, "/needs");
    const parts = async () => (await page.locator(".bars > li").allInnerTexts()).map((x) => x.replace(/[\u2066-\u2069]/g, "").replace(/\s+/g, " ").trim());
    const wait = async (n, text) => { await page.locator(".bars > li").nth(n).getByText(text).waitFor(); };
    await wait(0, "Within the plan");
    const first = await parts();
    assert.match(first[0], /Needs 40% of your income, planned 50% Within the plan ₹20,000/);
    assert.match(first[1], /Wants 44% of your income, planned 30% ₹7,000 more than planned ₹22,000/);
    assert.match(first[2], /Savings 16% of your income, planned 20% ₹2,000 less than planned ₹8,000/);
    await page.getByRole("group", { name: "Food" }).getByRole("button", { name: "Need" }).click();
    await wait(0, "₹5,000 more than planned");
    await page.getByRole("button", { name: "60/30/10" }).click();
    await wait(0, "Within the plan");
    await page.reload();
    await wait(0, "60% of your income, planned 60%");
    await page.getByRole("button", { name: "Earlier" }).click();
    await see(page, "There is no income in this month");
    await see(page, "₹700");
    return [page, context];
  },
  "habits show what they cost in a year, and what stays when one is cut": async () => {
    const { page, context, id } = await open({ now: "2026-12-20T06:00:00Z" });
    await go(page, "/habits");
    await see(page, "Not enough to go on yet");
    const day = "2026-12-20";
    const rows = [...Array(30)].map((_, i) => [40, "Tea", "Food", addDays(day, -3 * i)]).concat([...Array(9)].map((_, i) => [100, "Cab", "Transport", addDays(day, -10 * i)]), [[80, "Pharmacy", "Health", addDays(day, -89)]], [...Array(8)].map((_, i) => [500, "Pharmacy", "Health", addDays(day, -9 * i)]));
    for (const row of rows) await backend.db.query("insert into expenses (user_id, amount, description, category, date) values ($1, $2, $3, $4, $5)", [id, ...row]);
    await go(page, "/habits");
    await see(page, "10 times a month, about ₹40 each"); // 30 times in 90 days
    await see(page, "₹4,867"); // 1,200 in 90 days
    await see(page, "₹3,650"); // 900 in 90 days
    assert.equal(await page.getByText("Pharmacy").count(), 0); // nobody stops this to save money
    await see(page, "₹8,517");
    await page.getByRole("group", { name: "Tea" }).getByRole("button", { name: "Half" }).click();
    await see(page, "You would keep in a year");
    await page.locator(".hero, .today").getByText(/₹2,43[34]/).waitFor();
    await page.getByRole("group", { name: "Cab" }).getByRole("button", { name: "Stop" }).click();
    await page.reload();
    await page.locator(".hero, .today").getByText(/₹6,08[34]/).waitFor();
    return [page, context];
  },
  "a fixed and a recurring deposit show what is left after tax": async () => {
    const { page, context } = await open();
    await go(page, "/deposits");
    const at = (text) => page.locator(".hero, .today").getByText(text, { exact: true }).waitFor();
    const shown = (n) => `₹${Math.round(n).toLocaleString("en-IN")}`;
    const fixed = 100000 * 1.01625 ** 4;
    await at(shown(fixed));
    await page.getByLabel("Your income tax rate").selectOption("30");
    await at(shown(fixed - (fixed - 100000) * 0.3));
    await page.getByRole("tab", { name: "Recurring deposit" }).click();
    const monthly = (5000 * (1.01625 ** 4 - 1)) / (1 - 1.01625 ** (-1 / 3)); // the formula that the banks print
    await at(shown(monthly - (monthly - 60000) * 0.3));
    await page.getByLabel("Months", { exact: true }).first().fill("12.5");
    await see(page, "Enter whole months from 1 to 240");
    await see(page, "Correct the marked value to see the result.");
    await page.getByRole("link", { name: "Be reminded before it ends" }).click();
    await page.getByRole("heading", { name: "Renewals" }).first().waitFor();
    return [page, context];
  },
  "More shows the most used pages first, and a long group stays open once it was opened": async () => {
    const { page, context } = await open();
    await go(page, "/more");
    const calculators = page.locator(".menu section", { hasText: "Calculators" });
    assert.deepEqual(await calculators.getByRole("link").evaluateAll((list) => list.map((a) => a.getAttribute("href"))), ["/loans", "/sip", "/emi"]);
    await calculators.getByRole("button", { name: "Show 6 more" }).click();
    await calculators.getByRole("link", { name: "GST" }).waitFor();
    assert.equal(await calculators.getByRole("button").count(), 0);
    await page.reload();
    await calculators.getByRole("link", { name: "GST" }).click();
    await page.getByRole("heading", { name: "GST" }).first().waitFor();
    await go(page, "/more");
    await page.getByLabel("Search everything").fill("petrol"); // what is not in the short list is found all the same
    await page.locator(".menu").getByRole("link", { name: "Vehicles and fuel" }).click();
    await page.getByRole("heading", { name: "Vehicles" }).first().waitFor();
    return [page, context];
  },
  "Home shows what the person chose, and favourites are one tap away": async () => {
    const { page, context } = await open({ now: "2026-12-20T06:00:00Z" });
    await see(page, "Tip of the day");
    await page.getByRole("button", { name: "Choose what Home shows" }).click();
    for (const name of ["Tip of the day", "Tell Spendly"]) await page.locator("dialog").getByRole("switch", { name }).uncheck();
    await page.locator("dialog").getByRole("button", { name: "Done" }).click();
    await page.getByRole("heading", { name: "Tip of the day" }).waitFor({ state: "detached" });
    await go(page, "/more");
    await see(page, "Pick the pages you use most");
    await page.getByRole("button", { name: "Choose", exact: true }).click();
    const box = page.locator("dialog");
    for (const name of ["📅 Bills", "Goals", "SIP Calculator", "Settings", "Privacy", "GST", "Shopping list", "Wish list"]) await box.getByRole("checkbox", { name }).check();
    await see(page, "8 of 8 chosen");
    assert.ok(await box.getByRole("checkbox", { name: "Net worth" }).isDisabled());
    await box.getByRole("button", { name: "Done" }).click();
    await page.goto(`${url}/`); // both choices are still there after a new start
    await page.locator(".quick a").first().waitFor();
    assert.deepEqual(await page.locator(".quick a").evaluateAll((list) => list.map((a) => a.getAttribute("href"))), ["/bills", "/goals", "/sip", "/settings", "/privacy", "/gst", "/shopping", "/wishes"]);
    assert.equal(await page.getByRole("heading", { name: /Tip of the day|Tell Spendly/ }).count(), 0);
    await page.locator(".quick").getByRole("link", { name: "Bills" }).click();
    await page.getByRole("heading", { name: "Bills" }).first().waitFor();
    await page.goto(`${url}/`);
    await page.getByRole("button", { name: "Choose what Home shows" }).click();
    await page.getByRole("button", { name: "Show everything" }).click();
    await page.getByRole("button", { name: "Done" }).click();
    await page.getByRole("heading", { name: "Tip of the day" }).waitFor();
    return [page, context];
  },
  "the package of an offer letter becomes what reaches the bank": async () => {
    const { page, context } = await open();
    await go(page, "/salary");
    const at = (text) => page.locator(".today").getByText(text, { exact: true }).waitFor();
    await at("₹85,396"); // (12,00,000 - 72,000 - 28,846 - 2,400) / 12 - 6,000, and no tax below 12 lakh
    await page.getByLabel("Provident fund (PF)").selectOption("limit"); // 12% of 25,000 is 3,000, twice
    await at("₹91,396");
    await page.getByLabel("Gratuity is part of the package").uncheck();
    await at("₹93,800");
    await page.getByLabel("Professional tax in a year").fill("3000");
    await see(page, "At most ₹2,500 a year");
    await see(page, "Correct the marked value to see the result.");
    return [page, context];
  },
  "a no-cost EMI and a chit fund show what they really cost": async () => {
    const { page, context } = await open();
    const at = (text) => page.locator(".today").getByText(text, { exact: true }).waitFor();
    await go(page, "/emi");
    await at("₹2,235"); // 6 × 5,000 + 235 against 28,000
    await see(page, "Like a loan at");
    await page.getByLabel("Price if you pay at once, after every discount").first().fill("30235");
    await see(page, "The EMI costs nothing more");
    await page.getByLabel("All fees and taxes on top").fill("40000");
    await see(page, "The fees are as high as the price");
    await go(page, "/chit");
    await see(page, "Worse than this interest by");
    await see(page, "Like a deposit at");
    await page.getByLabel("Compare with interest of").first().fill("0");
    await at("₹3,000"); // 95,000 - 20 × 4,600
    await see(page, "Better than this interest by");
    await page.getByLabel("Month in which you get the money").first().fill("21");
    await see(page, "Enter a month from 1 to 20");
    return [page, context];
  },
  "a plan says in which month a card and a loan are paid back": async () => {
    const { page, context, id } = await open({ now: "2026-12-20T06:00:00Z" });
    await backend.db.query("insert into creditcards (user_id, card_name, \"limit\", used) values ($1, 'Blue card', 100000, 12000)", [id]);
    await go(page, "/debts");
    const fill = async (values) => { for (const [name, value] of Object.entries(values)) await page.locator("dialog").getByLabel(name).fill(value); await page.locator("dialog").getByRole("button", { name: "Save" }).click(); await page.locator("dialog").waitFor({ state: "detached" }); };
    await page.getByRole("button", { name: "Add Blue card" }).click();
    await fill({ "Interest a year": "0", "You pay each month": "1000" });
    await see(page, "December 2027"); // twelve payments, the first one next month
    await page.getByRole("button", { name: "Add a debt" }).click();
    await fill({ Name: "Bike loan", "Still to pay back": "24000", "Interest a year": "12", "You pay each month": "200" }); // the interest alone is 240
    await see(page, "The payment does not cover the interest.");
    await page.getByLabel("Extra each month").fill("3000");
    await see(page, "The other way costs"); // the loan has the higher interest
    const before = await page.locator(".today .big").innerText();
    await page.reload();
    await page.locator(".today .big").getByText(before, { exact: true }).waitFor();
    assert.equal(await page.getByLabel("Extra each month").inputValue(), "3000");
    await page.getByRole("tab", { name: "Smallest debt" }).click();
    await see(page, "The other way saves");
    await page.getByRole("button", { name: "Delete Bike loan" }).click();
    await page.getByRole("button", { name: "Undo" }).click();
    await page.getByText("Bike loan").waitFor();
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
  "somebody signs in with Google, has no password here, and can delete the account": async () => {
    const email = "google@example.test";
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce", serviceWorkers: "block" });
    const page = await context.newPage();
    page.setDefaultTimeout(8000);
    page.failures = [];
    page.on("pageerror", (e) => page.failures.push(e.message));
    const google = page.getByRole("button", { name: "Continue with Google" });
    await page.goto(`${url}/login`);
    await page.waitForLoadState("networkidle");
    assert.equal(await google.count(), 0); // not before it is switched on
    backend.google.push({ email, name: "Gita Google" });
    try {
      await page.reload();
      await google.click();
      await page.getByRole("link", { name: "Cancel" }).click();
      await see(page, "Signing in with Google was not finished. Try again.");
      assert.equal(new URL(page.url()).search, "");
      await google.click();
      await page.getByRole("link", { name: email }).click();
      await page.locator(".welcome .later").click();
      await page.waitForSelector(".today");
      assert.equal(new URL(page.url()).pathname, "/");
      await go(page, "/settings");
      await see(page, "Gita Google");
      await see(page, "You sign in with Google, so Spendly has no password of yours.");
      for (const name of ["Change email", "Change password"]) assert.equal(await page.getByRole("button", { name }).count(), 0);
      await page.getByRole("button", { name: "Delete account" }).click();
      const dialog = page.locator("dialog");
      assert.ok(await dialog.getByRole("button", { name: "Delete account" }).isDisabled());
      await dialog.getByRole("textbox").fill("delete");
      await dialog.getByRole("button", { name: "Delete account" }).click();
      await page.waitForURL("**/login");
      assert.deepEqual((await backend.db.query("select 1 from auth.users where email = $1", [email])).rows, []);

      // The Android app opens the browser, and the browser opens the app again. It may have been closed in between.
      for (const closed of [false, true]) {
        const inside = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce", serviceWorkers: "block" });
        const start = async () => { const one = await inside.newPage(); one.setDefaultTimeout(8000); await one.addInitScript(phone, {}); return one; };
        let app = await start();
        let asked;
        await app.route("**/auth/v1/authorize*", (route) => { asked = route.request().url(); return route.abort(); });
        await app.goto(`${url}/login`);
        await app.getByRole("button", { name: "Continue with Google" }).click();
        for (let i = 0; !asked && i < 100; i++) await app.waitForTimeout(20);
        await page.goto(asked);
        const back = await page.getByRole("link", { name: email }).getAttribute("href");
        assert.ok(back.startsWith("io.github.pranaykumar02.spendly://login?code="), back);
        if (closed) { // a page that is still open would take the address, and the code works only once
          await app.close();
          app = await start();
          await app.addInitScript((x) => sessionStorage.setItem("launched-by", x), back);
        }
        await app.goto(`${url}/login`); // when it was not closed, the aborted page is gone; on a phone the app simply stays open
        if (!closed) { await app.waitForLoadState("networkidle"); await app.evaluate((x) => window.pretendOpen(x), back); }
        await app.waitForSelector(".today");
        await inside.close();
      }
      await page.goto(`${url}/login`);
    } finally { backend.google.length = 0; }
    return [page, context];
  },
  "an account needs the code from the email, and a forgotten password too": async () => {
    const email = "new@example.test";
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce", serviceWorkers: "block" });
    const page = await context.newPage();
    page.setDefaultTimeout(8000);
    page.failures = [];
    page.on("pageerror", (e) => page.failures.push(e.message));
    const press = (name) => page.getByRole("button", { name, exact: true }).click();
    const code = page.getByLabel("Code from the email");
    await page.goto(`${url}/login`);
    await page.getByRole("tab", { name: "Create account" }).click();
    await page.getByLabel("Your name").fill("New Person");
    await page.getByLabel("Email").fill("new@example");
    await page.getByLabel("Password").fill("short");
    await page.locator("form button[type=submit]").click();
    await see(page, "Check the email address.");
    await page.getByLabel("Email").fill("new@gmial.com");
    await see(page, "Did you mean new@gmail.com?");
    await press("Yes, change it");
    assert.equal(await page.getByLabel("Email").inputValue(), "new@gmail.com");
    await page.getByLabel("Email").fill(email);
    await page.locator("form button[type=submit]").click();
    await see(page, "Use at least 8 characters");
    await fetch(`${base}/auth/v1/signup`, { method: "POST", body: JSON.stringify({ email, password: "typed-by-a-stranger" }) });
    await page.getByLabel("Password").fill("made-up-password-1");
    await page.locator("form button[type=submit]").click();
    await see(page, `A code was sent to ${email}`);
    assert.ok(await page.getByRole("button", { name: /^New code in \d+ s$/ }).isDisabled());
    await page.goto(`${url}/expenses`); // the account exists, but nobody is in without the code
    await code.waitFor(); // and the phone may close Spendly while the person reads the email
    await page.getByLabel("Password").fill("made-up-password-1"); // not known any more after that, so it is asked for
    const right = backend.codeFor(email);
    await code.fill(right === "111111" ? "222222" : "111111");
    await page.locator("form button[type=submit]").click();
    await see(page, "The code is wrong or too old.");
    await code.fill(`${right.slice(0, 3)} ${right.slice(3)}`);
    await page.locator("form button[type=submit]").click();
    await page.waitForSelector(".today");
    assert.equal(await page.evaluate(() => localStorage.getItem("spendly-code")), null);
    const signIn = (password) => fetch(`${base}/auth/v1/token?grant_type=password`, { method: "POST", body: JSON.stringify({ email, password }) }).then((r) => r.status);
    assert.deepEqual([await signIn("made-up-password-1"), await signIn("typed-by-a-stranger")], [200, 400]); // the owner of the mailbox decides

    await go(page, "/settings");
    await page.locator(".sign-out").click();
    await page.locator("dialog").getByRole("button", { name: "Sign out" }).click();
    await page.getByRole("button", { name: "Forgot your password?" }).click();
    await page.getByLabel("Email").fill(email);
    await page.locator("form button[type=submit]").click();
    await see(page, `If ${email} has an account, a code`);
    await code.fill(backend.codeFor(email));
    await page.locator("form button[type=submit]").click();
    await page.getByLabel("New password").fill("another-made-up-2");
    await page.getByRole("button", { name: "Save password" }).click();
    await see(page, "Password changed");
    await page.waitForSelector(".today");
    const r = await fetch(`${base}/auth/v1/token?grant_type=password`, { method: "POST", body: JSON.stringify({ email, password: "another-made-up-2" }) });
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

const wanted = Object.entries(parts).filter(([name]) => (process.argv[2] || "").split("|").some((x) => name.includes(x)));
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

// Opens every page of the built site in Chrome, as phone and as desktop, with made-up data and the local
// stand-in database. Reports errors, sideways scroll, small targets, missing names and weak contrast.
// Usage: npm run check:pages [-- folder for pictures or "" [pages or all [sizes]]]
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import { chromium } from "playwright-core";
import { createBackend } from "./backend/server.js";
import { PERSON, seed } from "./seed.js";
import { serve } from "./site.js";

const shots = process.argv[2];
const only = process.argv[3] && process.argv[3] !== "all" ? process.argv[3].split(",") : null;
const sizes = process.argv[4]?.split(","); // to check it in parts
if (shots) mkdirSync(shots, { recursive: true });
const backend = await createBackend();
const base = await backend.listen();
await seed(backend, base);
backend.google.push({ email: PERSON.email, name: PERSON.name });
execFileSync(process.execPath, ["node_modules/vite/bin/vite.js", "build", "--outDir", "node_modules/.cache/check", "--emptyOutDir", "--logLevel", "error"], { env: { ...process.env, VITE_SUPABASE_URL: base, VITE_SUPABASE_ANON_KEY: "public" } });
const { headers } = JSON.parse(readFileSync("vercel.json", "utf8"));
const policy = JSON.parse(JSON.stringify(headers).replace(/https:\/\/\w+\.supabase\.co/, base));
process.env.SUPABASE_URL = base;
const site = serve("node_modules/.cache/check", { headers: policy });
await new Promise((done) => site.listen(0, "127.0.0.1", done));
const url = `http://127.0.0.1:${site.address().port}`;
const { PAGES } = JSON.parse(`{"PAGES":${JSON.stringify([...readFileSync("src/routes.jsx", "utf8").matchAll(/"(\/[a-z]*)": \(\)/g)].map((x) => x[1]))}}`);
const paths = [...PAGES, "/no-such-page"].filter((p) => !only || only.includes(p));

/** Runs in the page. */
function inspect(phone) {
  const found = [];
  const root = document.documentElement;
  if (root.scrollWidth > innerWidth) found.push(`sideways scroll: ${root.scrollWidth} > ${innerWidth}`);
  if (document.querySelectorAll("h1").length !== 1) found.push(`${document.querySelectorAll("h1").length} main headings`);
  const seen = (n) => { const r = n.getBoundingClientRect(); return r.width > 1 && r.height > 1 && getComputedStyle(n).visibility !== "hidden" && !n.closest(".sr"); };
  const canvas = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  const rgba = (color) => { canvas.clearRect(0, 0, 1, 1); canvas.fillStyle = color; canvas.fillRect(0, 0, 1, 1); return [...canvas.getImageData(0, 0, 1, 1).data]; };
  const light = ([r, g, b]) => { const f = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const over = (top, under) => [0, 1, 2].map((i) => top[i] * (top[3] / 255) + under[i] * (1 - top[3] / 255));
  // What is behind a text: see-through layers are mixed, and a run of colours counts as its middle, where the original white on colour is judged.
  const ground = (n) => {
    const layers = [];
    let soft = false;
    for (let x = n; x; x = x.parentElement) {
      const style = getComputedStyle(x);
      const run = style.backgroundClip === "text" ? [] : (style.backgroundImage.match(/rgba?\([^)]*\)|#\w+/g) || []).map(rgba);
      if (run.length) { layers.push([0, 1, 2, 3].map((i) => run.reduce((sum, c) => sum + c[i], 0) / run.length)); soft ||= layers.at(-1)[3] > 200; }
      layers.push(rgba(style.backgroundColor));
      if (layers.some((c) => c[3] > 250)) break;
    }
    return { colour: layers.reduceRight((under, c) => over(c, under), [255, 255, 255]), soft };
  };
  const weak = new Set();
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) {
    const n = walk.currentNode.parentElement;
    if (!walk.currentNode.data.trim() || !seen(n) || n.closest("svg, option, :disabled, noscript, script")) continue;
    const style = getComputedStyle(n);
    if (style.color === "rgba(0, 0, 0, 0)" || /[\p{Extended_Pictographic}]/u.test(walk.currentNode.data)) continue; // a text filled with a run of colours, or a picture
    const behind = ground(n);
    const [a, b] = [light(over(rgba(style.color), behind.colour)), light(behind.colour)].sort((x, y) => y - x);
    const size = parseFloat(style.fontSize);
    // Amounts and warnings keep the first colours of Spendly, green 2.5 and red 3.8 on white; a phone set to strong contrast gets darker ones.
    if ((a + 0.05) / (b + 0.05) < (n.closest(".in, .out, .own, .danger, .sign-out, .figures.white") ? 2 : behind.soft || size >= 24 || (size >= 18.66 && style.fontWeight >= 700) ? 3 : 4.3)) weak.add(`${walk.currentNode.data.trim().slice(0, 30)} ${((a + 0.05) / (b + 0.05)).toFixed(1)}`);
    if (size < 10) found.push(`text of ${size}px: ${walk.currentNode.data.trim().slice(0, 30)}`);
  }
  if (weak.size) found.push(`weak contrast: ${[...weak].slice(0, 5).join(" | ")}`);
  for (const n of document.querySelectorAll("a, button, input, select, textarea, summary")) {
    if (!seen(n)) continue;
    const name = n.getAttribute("aria-label") || n.labels?.[0]?.textContent || n.textContent || n.title || n.placeholder;
    if (!name?.trim() && n.type !== "file") found.push(`no name: ${n.outerHTML.slice(0, 80)}`);
    const boxes = [n, ...(n.labels || [])].map((x) => x.getBoundingClientRect());
    const r = boxes.sort((a, b) => b.height * b.width - a.height * a.width)[0];
    if (phone && !n.closest("p, dd, footer") && n.type !== "range" && (r.height < 32 || r.width < 32)) found.push(`small target ${Math.round(r.width)}x${Math.round(r.height)}: ${name.trim().slice(0, 30)}`);
  }
  return found;
}

const browser = await chromium.launch({ channel: "chrome", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const problems = [];
const SIZES = [["phone", { width: 390, height: 844 }], ["small", { width: 320, height: 640 }], ["desktop", { width: 1440, height: 900 }], ["light", { width: 390, height: 844 }]].filter(([name]) => !sizes || sizes.includes(name));
const walk = async ([size, viewport]) => {
  const context = await browser.newContext({ viewport, isMobile: size !== "desktop", hasTouch: size !== "desktop", reducedMotion: size === "desktop" ? "no-preference" : "reduce", serviceWorkers: "block" });
  const page = await context.newPage();
  const watch = (tab, path) => {
    const note = (text) => problems.push(`${size} ${path}: ${text}`);
    const says = (x) => { if (["error", "warning"].includes(x.type()) && !/GPU stall|swiftshader|WebGL|registration blocked/i.test(x.text())) note(x.text().slice(0, 300)); };
    const fails = (x) => note(x.message);
    tab.on("console", says).on("pageerror", fails);
    return () => tab.off("console", says).off("pageerror", fails);
  };
  const examine = async (tab, path) => {
    for (const x of await tab.evaluate(inspect, size !== "desktop")) problems.push(`${size} ${path}: ${x}`);
    if (shots) await tab.screenshot({ path: `${shots}/${size}-${path.slice(1) || "home"}.png`, fullPage: size !== "small" });
  };
  const done = watch(page, "/login");
  await page.goto(`${url}/login`);
  // Every size has another theme; tests/look.test.js checks the colours of all of them.
  const look = { phone: { accent: "purple", mode: "dark" }, small: { accent: "blue", mode: "light" }, desktop: { accent: "particle-cosmos", mode: "light" }, light: { accent: "purple", mode: "light" } }[size];
  await page.evaluate((x) => localStorage.setItem("spendly-look", x), JSON.stringify({ v: 2, language: "en", ...look }));
  await page.reload();
  await page.waitForSelector("form");
  await page.waitForTimeout(size === "desktop" ? 3500 : 700);
  if (!only || only.includes("/login")) await examine(page, "/login");
  await page.fill('input[type="email"]', PERSON.email);
  await page.fill('input[type="password"]', PERSON.password);
  await page.click("form button");
  await page.waitForSelector(".today");
  done();
  // Three tabs share the work
  const left = [...paths];
  await Promise.all([page, await context.newPage(), await context.newPage()].map(async (tab) => {
    while (left.length) {
      const path = left.shift();
      const done = watch(tab, path);
      await tab.goto(url + path);
      await tab.waitForSelector("h1");
      await tab.waitForLoadState("networkidle");
      if (size === "desktop") await tab.waitForTimeout(path === "/developer" ? 3000 : 900);
      await examine(tab, path);
      done();
    }
  }));
  await context.close();
};
// The desktop size draws moving 3D without a graphics card. Beside the others it starves them, so it runs alone.
await Promise.all(SIZES.filter(([size]) => size !== "desktop").map(walk));
for (const desktop of SIZES.filter(([size]) => size === "desktop")) await walk(desktop);
await Promise.race([browser.close(), new Promise((done) => setTimeout(done, 3000))]); // Chrome sometimes takes a minute to close; it ends with this program
site.close();
await backend.close();
console.log(problems.length ? [...new Set(problems)].sort().join("\n") : `No problems on ${paths.length + 1} pages in ${SIZES.length} sizes.`);
process.exit(problems.length ? 1 : 0);

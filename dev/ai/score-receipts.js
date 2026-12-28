// How well bills are read. Draws them in Chrome, reads them with the code of the app, and compares.
// Usage: node dev/ai/score-receipts.js [count per level] [--test] [--turned] [--wrong] [--keep file.json]
import { writeFileSync } from "node:fs";
import { chromium } from "playwright-core";
import { createServer } from "vite";
import { KINDS, receipt } from "./receipts.js";

const flag = (name) => process.argv.includes(name);
const value = (name) => (flag(name) ? process.argv[process.argv.indexOf(name) + 1] : null);
const each = Number(process.argv[2]) || 10;
const kinds = flag("--test") ? (await import("./receipts-test.js")).KINDS : KINDS;
const server = await createServer({ server: { port: 54397, strictPort: true, hmr: false }, logLevel: "error", appType: "custom", optimizeDeps: { include: ["onnxruntime-web/wasm"] } });
server.middlewares.use("/blank", (_, res) => { res.setHeader("Content-Type", "text/html"); res.end("<!doctype html><title>x</title>"); });
await server.listen();
const browser = await chromium.launch({ channel: "chrome" });
const jobs = [0, 1, 2].flatMap((level) => Array.from({ length: each }, (_, i) => receipt((flag("--test") ? 5000 : 0) + i + level * 100, level, kinds)));
const done = [];
const { readReceipt } = await import("../../src/ai/receipt.js").catch(() => ({}));
await Promise.all(Array.from({ length: 3 }, async () => {
  const [draw, read] = await Promise.all([browser.newPage({ viewport: { width: 900, height: 1200 }, deviceScaleFactor: 1.6 }), browser.newPage()]);
  await read.goto("http://localhost:54397/blank");
  while (jobs.length) {
    const { page, quality, ...job } = jobs.shift();
    await draw.setContent(page);
    const picture = await draw.screenshot({ type: "jpeg", quality });
    if (flag("--pictures")) writeFileSync(`node_modules/.cache/keep/bill-${job.level}-${done.length}.jpg`, picture);
    const start = performance.now();
    const rows = await read.evaluate(async ([data, turn]) => {
      const { readPicture } = await import("/src/lib/scan.js");
      let file = await (await fetch(`data:image/jpeg;base64,${data}`)).blob();
      if (turn) {
        const b = await createImageBitmap(file);
        const c = turn % 2 ? new OffscreenCanvas(b.height, b.width) : new OffscreenCanvas(b.width, b.height);
        const pen = c.getContext("2d");
        pen.translate(c.width / 2, c.height / 2);
        pen.rotate((turn * Math.PI) / 2);
        pen.drawImage(b, -b.width / 2, -b.height / 2);
        file = await c.convertToBlob({ type: "image/jpeg", quality: 0.9 });
      }
      return readPicture(file);
    }, [picture.toString("base64"), flag("--turned") ? 1 + (jobs.length % 3) : 0]);
    done.push({ ...job, rows, time: performance.now() - start });
  }
}));
await browser.close();
await server.close();
if (value("--keep")) writeFileSync(value("--keep"), `${JSON.stringify(done.map(({ time: _, ...x }) => ({ ...x, rows: x.rows.map((r) => ({ y: Math.round(r.y), height: Math.round(r.height), parts: r.parts.map((p) => [p.text, +p.sure.toFixed(2), Math.round(p.left), Math.round(p.right)]) })) })))}\n`);
const times = done.map((x) => x.time).sort((a, b) => a - b);
console.log(`${done.length} bills, half of them read in ${Math.round(times[times.length >> 1])} ms, the slowest in ${Math.round(times.at(-1))} ms`);
if (readReceipt) report(done, readReceipt, flag("--wrong"));

export function report(list, readIt, wrong) {
  const plain = (x) => String(x || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  for (const level of [0, 1, 2]) {
    const some = list.filter((x) => x.level === level).map((x) => ({ x, got: readIt(x.rows, "2026-12-28") }));
    const right = { total: some.filter(({ x, got }) => got.amount === x.total).length, date: some.filter(({ x, got }) => got.date === x.date).length, shop: some.filter(({ x, got }) => plain(got.shop) === plain(x.shop)).length };
    const unsure = some.filter(({ x, got }) => got.amount !== x.total && got.sure).length;
    console.log(`${["clean scan   ", "ordinary photo", "bad photo    "][level]} ${some.length}: amount ${right.total}, date ${right.date}, shop ${right.shop}; wrong amounts shown without a warning: ${unsure}`);
    if (wrong) for (const { x, got } of some) if (got.amount !== x.total || got.date !== x.date || plain(got.shop) !== plain(x.shop)) console.log(`  want ${x.shop} | ${x.total} | ${x.date}\n  got  ${got.shop} | ${got.amount} | ${got.date} | sure ${got.sure}\n${x.rows.map((r) => `      ${r.text}`).join("\n")}`);
  }
}
process.exit(0);

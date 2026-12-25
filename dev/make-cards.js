// Makes what the 3D card needs: a smaller lighting file (from a Poly Haven HDRI) and two still pictures, shown
// before the live card, and instead of it on phones and on computers without graphics hardware.
// Usage: node dev/make-cards.js [path of studio_small_09_1k.hdr], after changing scene.js.
import { readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright-core";
import { createServer } from "vite";

const FOLDER = "public/developer-files";
if (process.argv[2]) {
  const { HDRLoader } = await import("three/addons/loaders/HDRLoader.js");
  const { FloatType } = await import("three");
  const file = readFileSync(process.argv[2]);
  const { data, width, height } = new HDRLoader().setDataType(FloatType).parse(file.buffer.slice(file.byteOffset, file.byteOffset + file.length));
  const [w, h] = [width / 2, height / 2];
  const plane = [0, 1, 2, 3].map(() => new Uint8Array(w)); // red, green, blue and the shared exponent, one after another in each line
  const parts = [Buffer.from(`#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y ${h} +X ${w}\n`)];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const mean = [0, 1, 2].map((c) => [0, 1].flatMap((dy) => [0, 1].map((dx) => data[((y * 2 + dy) * width + x * 2 + dx) * 4 + c])).reduce((a, b) => a + b) / 4);
      const e = Math.max(...mean) > 1e-32 ? Math.floor(Math.log2(Math.max(...mean))) + 1 : -128;
      mean.forEach((v, c) => { plane[c][x] = e === -128 ? 0 : Math.min(255, Math.floor((v * 256) / 2 ** e)); });
      plane[3][x] = e + 128;
    }
    const line = [2, 2, w >> 8, w & 255];
    for (const p of plane) {
      for (let x = 0; x < w; ) {
        let run = 1;
        while (x + run < w && run < 127 && p[x + run] === p[x]) run++;
        if (run > 2) { line.push(128 + run, p[x]); x += run; continue; }
        const start = x;
        while (x < w && x - start < 128 && !(p[x] === p[x + 1] && p[x] === p[x + 2])) x++;
        line.push(x - start, ...p.subarray(start, x));
      }
    }
    parts.push(Buffer.from(line));
  }
  writeFileSync(`${FOLDER}/studio_small_09.hdr`, Buffer.concat(parts));
}

const server = await createServer({ logLevel: "error", server: { port: 0, host: "127.0.0.1" } });
await server.listen();
const browser = await chromium.launch({ channel: "chrome", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const page = await browser.newPage({ viewport: { width: 640, height: 480 }, deviceScaleFactor: 2, reducedMotion: "reduce" });
await page.goto(`${server.resolvedUrls.local[0]}install`);
await page.evaluate(() => document.fonts.load('700 20px "Anek Latin Variable"'));
for (const [name, words] of [["card", ["Your money", "Kept private"]], ["card-developer", ["Pranay Kumar Vonamala", "Developer, Hyderabad"]]]) {
  const url = await page.evaluate(async ([text]) => {
    const { startScene } = await import("/src/pages/Developer/scene.js");
    const box = document.createElement("div");
    box.style = "position:fixed;inset:0";
    const canvas = box.appendChild(document.createElement("canvas"));
    document.body.append(box);
    const stop = startScene(canvas, "/developer-files/studio_small_09.hdr", text, { picture: true });
    while (!canvas.classList.contains("is-ready")) await new Promise((done) => setTimeout(done, 100));
    await new Promise((done) => setTimeout(done, 1500));
    const result = canvas.toDataURL("image/webp", 0.86);
    stop();
    box.remove();
    return result;
  }, [words]);
  writeFileSync(`${FOLDER}/${name}.webp`, Buffer.from(url.split(",")[1], "base64"));
}
await browser.close();
await server.close();

// Draws the PNG icons from public/icons/icon.svg with the installed Chrome. Run after changing the SVG.
import { readFile, writeFile } from "node:fs/promises";
import { chromium } from "playwright-core";

const svg = await readFile("public/icons/icon.svg", "utf8");
const full = svg.replace(' rx="7"', "");
const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage();
const draw = async (size, mark, scale = 1, ground = "transparent") => {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<body style="margin:0;background:${ground};display:grid;place-items:center;height:100vh"><div style="width:${size * scale}px;height:${size * scale}px">${mark}</div></body>`);
  return page.screenshot({ omitBackground: true });
};
await writeFile("public/icons/icon-192.png", await draw(192, svg));
await writeFile("public/icons/icon-512.png", await draw(512, svg));
await writeFile("public/icons/icon-maskable-512.png", await draw(512, full, 0.8, "#a99bea"));
await writeFile("public/icons/apple-touch-icon.png", await draw(180, full));
const small = await draw(48, svg);
const head = Buffer.alloc(22); // an .ico file that holds one PNG
head.writeUInt16LE(1, 2); head.writeUInt16LE(1, 4); head[6] = 48; head[7] = 48; head.writeUInt16LE(1, 10); head.writeUInt16LE(32, 12); head.writeUInt32LE(small.length, 14); head.writeUInt32LE(22, 18);
await writeFile("public/favicon.ico", Buffer.concat([head, small]));
await browser.close();

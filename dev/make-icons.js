// Draws the PNG icons from public/icons/icon.svg, and the one for browser tabs from tab.svg, with the installed Chrome. Run after changing an SVG.
import { readFile, writeFile } from "node:fs/promises";
import { chromium } from "playwright-core";

const svg = await readFile("public/icons/icon.svg", "utf8");
const tab = await readFile("public/icons/tab.svg", "utf8"); // without the square, so the sign is larger where there is little room
const full = svg.replace(' rx="7"', "");
const round = svg.replace('rx="7"', 'rx="16"');
const inner = svg.replace(/<rect[^>]*>/, ""); // only the sign, for the icon that phones cut to their own shape
const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage();
const draw = async (size, mark, scale = 1, ground = "transparent") => {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<body style="margin:0;background:${ground};display:grid;place-items:center;height:100vh"><div style="width:${size * scale}px;height:${size * scale}px">${mark}</div></body>`);
  return page.screenshot({ omitBackground: true });
};
await writeFile("public/icons/icon-192.png", await draw(192, svg));
await writeFile("public/icons/icon-512.png", await draw(512, svg));
await writeFile("public/icons/icon-maskable-512.png", await draw(512, inner, 0.8, "linear-gradient(135deg, #7C3AED, #EC4899)"));
await writeFile("public/icons/apple-touch-icon.png", await draw(180, full));
const PHONE = "android/app/src/main/res/mipmap-xxxhdpi"; // Android 7; newer ones use the drawings in res/drawable
await writeFile(`${PHONE}/ic_launcher.png`, await draw(192, svg));
await writeFile(`${PHONE}/ic_launcher_round.png`, await draw(192, round));
const small = await draw(48, tab);
const head = Buffer.alloc(22); // an .ico file that holds one PNG
head.writeUInt16LE(1, 2); head.writeUInt16LE(1, 4); head[6] = 48; head[7] = 48; head.writeUInt16LE(1, 10); head.writeUInt16LE(32, 12); head.writeUInt32LE(small.length, 14); head.writeUInt32LE(22, 18);
await writeFile("public/favicon.ico", Buffer.concat([head, small]));
await browser.close();

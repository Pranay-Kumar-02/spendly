// Draws rent receipts, three on an A4 page, and puts the pages into a PDF. They are in English, because the
// employer reads them. Names and addresses may be in any script.
import { showDay, showMonth } from "../lib/dates.js";
import { rupees, toPaise } from "../lib/money.js";
import { inWords, pdfOf } from "../lib/rent.js";

const [W, H, EACH, SIDE] = [1240, 1754, 3, 90]; // 150 dots to the inch
const WAY = { "UPI or bank transfer": "by UPI or bank transfer", Cash: "in cash", Cheque: "by cheque" };
const words = (amount) => { const paise = toPaise(amount) % 100; return `Rupees ${inWords(amount)}${paise ? ` and ${inWords(paise)} paise` : ""} only`; };

/** Breaks a text into lines that fit. A word that is too long alone is cut. */
function wrap(pen, text, room) {
  const lines = [""];
  for (const word of text.split(/\s+/)) {
    const next = lines.at(-1) ? `${lines.at(-1)} ${word}` : word;
    if (pen.measureText(next).width <= room) { lines[lines.length - 1] = next; continue; }
    if (lines.at(-1)) lines.push("");
    let rest = word;
    while (pen.measureText(rest).width > room) { let n = rest.length - 1; while (n > 1 && pen.measureText(rest.slice(0, n)).width > room) n--; lines[lines.length - 1] = rest.slice(0, n); lines.push(""); rest = rest.slice(n); }
    lines[lines.length - 1] = rest;
  }
  return lines;
}

function draw(pen, font, { tenant, landlord, address, pan, way }, { month, amount, day }, number, top) {
  const tall = H / EACH;
  const say = (text, x, y, { size = 26, weight = 400, align = "left", color = "#1F2937" } = {}) => { pen.font = `${weight} ${size}px ${font}`; pen.textAlign = align; pen.fillStyle = color; pen.fillText(text, x, y); };
  pen.strokeStyle = "#9CA3AF";
  pen.lineWidth = 2;
  pen.strokeRect(SIDE / 2, top + 28, W - SIDE, tall - 56);
  say("Rent receipt", SIDE, top + 92, { size: 38, weight: 700 });
  say(`No. ${number}`, W - SIDE, top + 70, { size: 22, align: "right", color: "#4B5563" });
  say(`Date: ${showDay(day, "en-IN")}`, W - SIDE, top + 100, { size: 22, align: "right", color: "#4B5563" });
  pen.font = `400 26px ${font}`;
  const text = `Received ${rupees(amount)} (${words(amount)}) from ${tenant} ${WAY[way] ?? ""} as rent for ${showMonth(month, "en-IN")}, for the home at ${address}.`;
  const lines = wrap(pen, text, W - 2 * SIDE).slice(0, 7);
  lines.forEach((line, i) => say(line, SIDE, top + 160 + i * 38));
  const low = top + tall - 130;
  say(`Landlord: ${landlord}`, SIDE, low, { weight: 600 });
  if (pan) say(`PAN: ${pan}`, SIDE, low + 38);
  pen.beginPath(); pen.moveTo(W - SIDE - 360, low + 14); pen.lineTo(W - SIDE, low + 14); pen.stroke();
  say("Signature of the landlord", W - SIDE - 180, low + 46, { size: 22, align: "center", color: "#4B5563" });
}

export async function receipts(home, list) {
  await document.fonts?.ready;
  const font = getComputedStyle(document.body).fontFamily;
  const pages = [];
  for (let i = 0; i < list.length; i += EACH) {
    const canvas = Object.assign(document.createElement("canvas"), { width: W, height: H });
    const pen = canvas.getContext("2d");
    pen.direction = "ltr";
    pen.fillStyle = "#fff";
    pen.fillRect(0, 0, W, H);
    list.slice(i, i + EACH).forEach((one, n) => draw(pen, font, home, one, i + n + 1, (n * H) / EACH));
    const blob = await new Promise((done, fail) => canvas.toBlob((b) => (b ? done(b) : fail(new Error("no picture"))), "image/jpeg", 0.92));
    pages.push({ bytes: new Uint8Array(await blob.arrayBuffer()), width: W, height: H });
  }
  return pdfOf(pages);
}

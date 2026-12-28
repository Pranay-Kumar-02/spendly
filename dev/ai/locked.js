// A small made-up PDF, locked with a password the way banks do it (RC4, 128 bit), to test that locked files open.
import { createHash } from "node:crypto";

const PAD = Buffer.from("28BF4E5E4E758A4164004E56FFFA01082E2E00B6D0683E802F0CA9FE6453697A", "hex");
const md5 = (...parts) => parts.reduce((h, p) => h.update(p), createHash("md5")).digest();
function rc4(key, data) {
  const s = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 0, j = 0; i < 256; i++) { j = (j + s[i] + key[i % key.length]) & 255; [s[i], s[j]] = [s[j], s[i]]; }
  let [i, j] = [0, 0];
  return Buffer.from(data.map((byte) => { i = (i + 1) & 255; j = (j + s[i]) & 255; [s[i], s[j]] = [s[j], s[i]]; return byte ^ s[(s[i] + s[j]) & 255]; }));
}
const pad = (password) => Buffer.concat([Buffer.from(password, "latin1"), PAD]).subarray(0, 32);
const turns = (key, data) => { let out = data; for (let n = 0; n < 20; n++) out = rc4(Buffer.from(key.map((b) => b ^ n)), out); return out; };
const again = (value, times) => { let v = value; for (let n = 0; n < times; n++) v = md5(v); return v; };

/** `rows` are lists of [x, text]; each row stands 16 points below the last one. */
export function lockedPdf(rows, password) {
  const id = md5("made up");
  const rights = Buffer.from([0xfc, 0xff, 0xff, 0xff]);
  const owner = turns(again(md5(pad("owner")), 50), pad(password));
  const key = again(md5(pad(password), owner, rights, id), 50);
  const user = Buffer.concat([turns(key, md5(PAD, id)), Buffer.alloc(16)]);
  const text = Buffer.from(`BT /F1 9 Tf ${rows.flatMap((row, i) => row.map(([x, word]) => `1 0 0 1 ${x} ${780 - i * 16} Tm (${word.replace(/[()\\]/g, "\\$&")}) Tj`)).join("\n")} ET`, "latin1");
  const locked = password ? rc4(md5(key, Buffer.from([4, 0, 0, 0, 0])), text) : text;
  const objects = [
    "<</Type/Catalog/Pages 2 0 R>>", "<</Type/Pages/Kids[3 0 R]/Count 1>>",
    "<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>",
    Buffer.concat([Buffer.from(`<</Length ${locked.length}>>stream\n`), locked, Buffer.from("\nendstream")]),
    "<</Type/Font/Subtype/Type1/BaseFont/Helvetica/Encoding/WinAnsiEncoding>>",
    `<</Filter/Standard/V 2/R 3/Length 128/P -4/O<${owner.toString("hex")}>/U<${user.toString("hex")}>>>`,
  ];
  const parts = [Buffer.from("%PDF-1.4\n")];
  const places = objects.map((o, i) => { const at = parts.reduce((n, p) => n + p.length, 0); parts.push(Buffer.from(`${i + 1} 0 obj`), Buffer.from(o), Buffer.from("endobj\n")); return at; });
  const start = parts.reduce((n, p) => n + p.length, 0);
  parts.push(Buffer.from(`xref\n0 7\n0000000000 65535 f \n${places.map((p) => `${String(p).padStart(10, "0")} 00000 n \n`).join("")}trailer<</Size 7/Root 1 0 R${password ? "/Encrypt 6 0 R" : ""}/ID[<${id.toString("hex")}><${id.toString("hex")}>]>>\nstartxref\n${start}\n%%EOF`));
  return Buffer.concat(parts);
}

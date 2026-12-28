// Reads the writing in a picture, on the device and beside the page, so nothing stutters. The picture is not
// stored and not sent. The models are PP-OCRv6 tiny by PaddlePaddle (Apache-2.0).
import * as ort from "onnxruntime-web/wasm";
import wasm from "onnxruntime-web/ort-wasm-simd-threaded.wasm?url";
import det from "@img-text-selection/model-ppocrv6-tiny/det.onnx?url";
import rec from "@img-text-selection/model-ppocrv6-tiny/rec.onnx?url";
import alphabet from "@img-text-selection/model-ppocrv6-tiny/dictionary.json";
import { letters, rowsOf, strips } from "./eyes.js";

ort.env.wasm.wasmPaths = { wasm };
ort.env.wasm.numThreads = 1;
const LOOK = 1280; // the longer side of the picture in which writing is searched
const KEEP = 2600; // the longer side of the picture from which it is read
const TALL = 48; // the height of a strip, as the model learned it

let ready;
const load = () => (ready ??= Promise.all([det, rec].map(async (url) => {
  const r = await fetch(url);
  if (!r.ok) throw new Error("offline");
  return ort.InferenceSession.create(new Uint8Array(await r.arrayBuffer()));
})).catch((error) => { ready = undefined; throw error; }));

const canvasOf = (width, height) => { const canvas = new OffscreenCanvas(width, height); return { canvas, pen: canvas.getContext("2d", { willReadFrequently: true }) }; };
/** Blue, green, red, one after another, as both models want it. */
function tensorOf(pen, width, height, mean, spread) {
  const { data } = pen.getImageData(0, 0, width, height);
  const size = width * height;
  const out = new Float32Array(size * 3);
  for (let i = 0; i < size; i++) for (let c = 0; c < 3; c++) out[c * size + i] = (data[i * 4 + 2 - c] / 255 - mean[c]) / spread[c];
  return new ort.Tensor("float32", out, [1, 3, height, width]);
}
const only = async (session, tensor) => Object.values(await session.run({ [session.inputNames[0]]: tensor }))[0];

async function find(session, picture) {
  const scale = Math.min(1, LOOK / Math.max(picture.width, picture.height));
  const [w, h] = [picture.width, picture.height].map((x) => Math.max(64, Math.round((x * scale) / 32) * 32));
  const { pen } = canvasOf(w, h);
  pen.drawImage(picture, 0, 0, w, h);
  const out = await only(session, tensorOf(pen, w, h, [0.485, 0.456, 0.406], [0.229, 0.224, 0.225]));
  const [fx, fy] = [picture.width / w, picture.height / h];
  return strips(out.data, w, h).map((b) => ({ ...b, x: b.x * fx, y: b.y * fy, w: b.w * fx, h: b.h * fy }));
}
async function spell(session, picture, box) {
  const width = Math.min(1600, Math.max(48, Math.round((box.w / box.h) * TALL)));
  const { pen } = canvasOf(width, TALL);
  pen.fillStyle = "#fff";
  pen.fillRect(0, 0, width, TALL);
  pen.imageSmoothingQuality = "high";
  pen.translate(width / 2, TALL / 2);
  pen.scale(width / box.w, TALL / box.h);
  pen.rotate(-box.angle);
  pen.drawImage(picture, -box.x, -box.y);
  const out = await only(session, tensorOf(pen, width, TALL, [0.5, 0.5, 0.5], [0.5, 0.5, 0.5]));
  return { ...box, ...letters(out.data, out.dims[1], out.dims[2], alphabet) };
}
function turned(picture, quarter) {
  const side = quarter % 2;
  const { canvas, pen } = canvasOf(side ? picture.height : picture.width, side ? picture.width : picture.height);
  pen.translate(canvas.width / 2, canvas.height / 2);
  pen.rotate((quarter * Math.PI) / 2);
  pen.drawImage(picture, -picture.width / 2, -picture.height / 2);
  return canvas;
}

async function readPicture(file, tell) {
  const [finder, speller] = await load();
  tell("reading");
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, KEEP / Math.max(bitmap.width, bitmap.height));
  const { canvas, pen } = canvasOf(Math.max(1, Math.round(bitmap.width * scale)), Math.max(1, Math.round(bitmap.height * scale)));
  pen.imageSmoothingQuality = "high";
  pen.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  let picture = canvas;
  let boxes = await find(finder, picture);
  if (boxes.length > 2 && boxes.filter((b) => b.h > b.w * 1.3).length > boxes.length / 2) { picture = turned(picture, 1); boxes = await find(finder, picture); }
  // A few strips tell whether the picture is upside down.
  const trial = [...boxes].filter((b) => b.w > b.h * 2).sort((a, b) => b.w - a.w).slice(0, 5);
  const trust = async (p, list) => { let sum = 0; for (const b of list) sum += (await spell(speller, p, b)).sure; return list.length ? sum / list.length : 1; };
  const straight = await trust(picture, trial);
  if (straight < 0.85) {
    const other = turned(picture, 2);
    if ((await trust(other, trial.map((b) => ({ ...b, x: picture.width - b.x, y: picture.height - b.y })))) > straight + 0.05) { picture = other; boxes = await find(finder, picture); }
  }
  const read = [];
  for (const box of boxes.slice(0, 200)) read.push(await spell(speller, picture, box));
  return rowsOf(read.filter((b) => b.text && b.sure > 0.3));
}

self.onmessage = async ({ data: { id, file } }) => {
  try { self.postMessage({ id, rows: await readPicture(file, (state) => self.postMessage({ id, state })) }); } catch (error) { self.postMessage({ id, error: String(error?.message || error) }); }
};

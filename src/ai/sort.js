// Finds the category for a few words: a small linear model that runs on the device.
import { BUCKETS, features } from "./features.js";

function decode(text) {
  if (Uint8Array.fromBase64) return Uint8Array.fromBase64(text);
  const raw = atob(text);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

export function makeSorter({ labels, scale, weights }) {
  const count = labels.length;
  const bytes = typeof weights === "string" ? decode(weights) : weights;
  const table = new Int8Array(bytes.buffer, bytes.byteOffset, BUCKETS * count);
  /** Returns every label with its chance, best first. A label that starts with + is income. */
  return (text) => {
    const { ids, values } = features(text);
    const score = new Float64Array(count);
    ids.forEach((id, i) => { for (let c = 0; c < count; c++) score[c] += table[id * count + c] * values[i]; });
    const best = Math.max(...score);
    const raw = Array.from(score, (s) => Math.exp((s - best) * scale));
    const all = raw.reduce((a, b) => a + b, 0);
    return labels.map((label, i) => ({ label, chance: raw[i] / all })).sort((a, b) => b.chance - a.chance);
  };
}

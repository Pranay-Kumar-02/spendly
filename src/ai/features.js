// Turns words into numbers for the category model. The trainer and the app both use this file, so a
// change here needs a new model: npm run ai:train.
// Devanagari and Telugu are first written in Latin letters, and spellings that sound the same become
// one ("aata", "atta" and "आटा"), so what is learned in one script also helps in the others.
export const BUCKETS = 1 << 15;

// Both scripts use the same order of letters in Unicode, so one table is enough.
const VOWELS = { 5: "a", 6: "a", 7: "i", 8: "i", 9: "u", 0xa: "u", 0xb: "ri", 0xd: "e", 0xe: "e", 0xf: "e", 0x10: "ai", 0x11: "o", 0x12: "o", 0x13: "o", 0x14: "au" };
const SIGNS = { 0x3e: "a", 0x3f: "i", 0x40: "i", 0x41: "u", 0x42: "u", 0x43: "ri", 0x45: "e", 0x46: "e", 0x47: "e", 0x48: "ai", 0x49: "o", 0x4a: "o", 0x4b: "o", 0x4c: "au", 0x4d: "" };
const LETTERS = ["k", "kh", "g", "gh", "n", "ch", "ch", "j", "jh", "n", "t", "th", "d", "dh", "n", "t", "th", "d", "dh", "n", "n", "p", "f", "b", "bh", "m", "y", "r", "r", "l", "l", "l", "v", "sh", "sh", "s", "h"];

export function latin(word) {
  let out = "";
  let open = false; // a consonant that still carries its silent "a"
  for (const c of word.normalize("NFD")) {
    const code = c.codePointAt(0);
    const block = code >= 0x900 && code < 0x980 ? 0x900 : code >= 0xc00 && code < 0xc80 ? 0xc00 : 0;
    if (!block) { if (/[a-z0-9]/.test(c)) { out += (open ? "a" : "") + c; open = false; } continue; }
    const at = code - block;
    if (at >= 0x15 && at <= 0x39) { out += (open ? "a" : "") + LETTERS[at - 0x15]; open = true; }
    else if (at in SIGNS) { out += SIGNS[at]; open = false; }
    else if (at in VOWELS) { out += (open ? "a" : "") + VOWELS[at]; open = false; }
    else if (at === 1 || at === 2) { out += (open ? "a" : "") + "n"; open = false; }
  }
  return open && word.codePointAt(0) >= 0xc00 && word.codePointAt(0) < 0xc80 ? `${out}a` : out;
}

const sounds = new Map();
/** One spelling for everything that sounds alike. */
export function sound(word) {
  let out = sounds.get(word);
  if (out === undefined) {
    out = latin(word.toLowerCase()).replace(/ph/g, "f").replace(/w/g, "v").replace(/(ee|ii|ea)/g, "i").replace(/(oo|ou)/g, "u").replace(/z/g, "j").replace(/([kgcjtdpbs])h/g, "$1")
      .replace(/ck|q/g, "k").replace(/x/g, "ks").replace(/ay(?=$|[^aeiou])/g, "ai").replace(/y$/, "i").replace(/(.)\1+/g, "$1");
    if (sounds.size > 5000) sounds.clear();
    sounds.set(word, out);
  }
  return out;
}

function hash(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  h ^= h >>> 15;
  return (Math.imul(h, 0x2c1b3c6d) >>> 0) % BUCKETS;
}

/** The words of a text as they sound, without empty ones. */
export const wordsOf = (text) => text.toLowerCase().split(/[^\p{L}\p{M}\p{N}]+/u).map(sound).filter(Boolean);

/** Returns the numbers of the features that are present, and how much each counts. */
export function features(text) {
  const out = new Map();
  const put = (key, weight) => { const h = hash(key); out.set(h, (out.get(h) || 0) + weight); };
  const words = wordsOf(text);
  words.forEach((word, i) => {
    put(`w${word}`, 1.5);
    if (i) put(`b${words[i - 1]} ${word}`, 1);
    const edged = `<${word}>`;
    const each = 1 / Math.sqrt(edged.length);
    for (let n = 3; n <= 5; n++) for (let k = 0; k + n <= edged.length; k++) put(edged.slice(k, k + n), each);
  });
  let size = 0;
  for (const v of out.values()) size += v * v;
  size = Math.sqrt(size) || 1;
  return { ids: [...out.keys()], values: [...out.values()].map((v) => v / size) };
}

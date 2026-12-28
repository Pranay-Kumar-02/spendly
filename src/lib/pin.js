// The PIN keeps a person who picks up the phone out of the app. It stays on this device as a salted,
// slow hash. It does not encrypt the data, and signing in again removes it.
const KEY = "spendly-lock";
const ROUNDS = 310000;
const AWAY = 60000;

const read = () => {
  try { return JSON.parse(localStorage.getItem(KEY)) || null; } catch { return null; }
};
const write = (value) => (value ? localStorage.setItem(KEY, JSON.stringify(value)) : localStorage.removeItem(KEY));
const hex = (bytes) => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");

async function hash(pin, salt) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(pin), "PBKDF2", false, ["deriveBits"]);
  return hex(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: new TextEncoder().encode(salt), iterations: ROUNDS }, key, 256));
}

export const hasPin = () => Boolean(read());
export const removePin = () => write(null);
/** Kept with the PIN, so a new or a removed PIN switches it off. */
export const fingerAllowed = () => Boolean(read()?.finger);
export const allowFinger = (finger) => { const saved = read(); if (saved) write({ ...saved, finger }); };
export async function setPin(pin) {
  if (!/^\d{4,8}$/.test(pin)) throw new Error("A PIN has 4 to 8 digits");
  const salt = crypto.randomUUID();
  write({ salt, hash: await hash(pin, salt), wrong: 0, until: 0 });
}

/** After 5 wrong tries there is a wait, which doubles each time. */
export async function checkPin(pin, now = Date.now()) {
  const saved = read();
  if (!saved) return { ok: true };
  if (saved.until > now) return { ok: false, wait: Math.ceil((saved.until - now) / 1000) };
  if ((await hash(pin, saved.salt)) === saved.hash) {
    write({ ...saved, wrong: 0, until: 0 });
    return { ok: true };
  }
  const wrong = saved.wrong + 1;
  const wait = wrong >= 5 ? Math.min(30 * 2 ** (wrong - 5), 3600) : 0;
  write({ ...saved, wrong, until: wait ? now + wait * 1000 : 0 });
  return { ok: false, wait, left: Math.max(5 - wrong, 0) };
}

/** Calls `lock` when the app comes back after more than a minute away. */
export function watchAway(lock) {
  let left = 0;
  const change = () => {
    if (document.hidden) left = Date.now();
    else if (left && Date.now() - left > AWAY && hasPin()) lock();
  };
  document.addEventListener("visibilitychange", change);
  return () => document.removeEventListener("visibilitychange", change);
}

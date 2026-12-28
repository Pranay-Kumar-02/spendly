// Opens the PIN lock with the fingerprint or face that the phone knows already. Only the Android app can do it.
// The phone does the checking and answers yes or no; nothing about the finger reaches Spendly.
import { registerPlugin } from "@capacitor/core";
import { isApp } from "../worker.js";
import { allowFinger, fingerAllowed } from "./pin.js";

const Finger = registerPlugin("Finger");

/** True when the phone has a fingerprint or face set up. */
export async function canFinger() {
  if (!isApp()) return false;
  try { return Boolean((await Finger.state()).ready); } catch { return false; }
}
async function ask(title, cancel) {
  try { return Boolean((await Finger.ask({ title, cancel })).ok); } catch { return false; }
}
/** Switches it on after one try that worked. */
export async function turnOnFinger(title, cancel) {
  const ok = await ask(title, cancel);
  if (ok) allowFinger(true);
  return ok;
}
export const openWithFinger = async (title, cancel) => fingerAllowed() && (await ask(title, cancel));

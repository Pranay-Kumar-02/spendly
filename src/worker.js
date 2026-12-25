// Installing and offline use on the web. The Android app carries its own files and needs neither.
import { Capacitor } from "@capacitor/core";

export const isApp = () => Capacitor.isNativePlatform();
export const isInstalled = () => isApp() || matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;

let offer = null;
const listeners = new Set();
const tell = () => listeners.forEach((f) => f());
window.addEventListener("beforeinstallprompt", (event) => { event.preventDefault(); offer = event; tell(); });
window.addEventListener("appinstalled", () => { offer = null; tell(); });
export const onOffer = (f) => { listeners.add(f); return () => listeners.delete(f); };
export const hasOffer = () => Boolean(offer);
export async function install() {
  const event = offer;
  offer = null;
  await event?.prompt();
  const choice = await event?.userChoice;
  tell();
  return choice?.outcome === "accepted";
}

export async function startWorker() {
  if (isApp() || !import.meta.env.PROD || !("serviceWorker" in navigator)) return;
  try { await navigator.serviceWorker.register("/sw.js"); } catch (error) { console.warn("Offline use is not available", error); }
}

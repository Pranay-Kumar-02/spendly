import { isApp } from "../worker.js";

/** Saves a file: a download in a browser, the share sheet in the Android app. */
export async function saveFile(name, blob) {
  if (isApp()) return (await import("../native-files.js")).share(name, blob);
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
}
/** Offers a text to other apps. Where that is not possible it is copied, and the answer is "copied". */
export async function shareText(text) {
  try {
    if (isApp()) await (await import("../native-files.js")).shareText(text);
    else if (navigator.share) await navigator.share({ text });
    else { await navigator.clipboard.writeText(text); return "copied"; }
  } catch (error) { if (error.name !== "AbortError" && !/cancel/i.test(error.message)) throw error; } // closed without choosing
  return "shared";
}

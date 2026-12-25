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

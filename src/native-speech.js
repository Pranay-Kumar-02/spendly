// The Android app opens the phone's own speech window, so it needs no permission for the microphone.
import { registerPlugin } from "@capacitor/core";

const Native = registerPlugin("Speech");
export const Speech = {
  listen: (options) => Native.listen(options).catch((error) => { throw Object.assign(error, { reason: error.code === "MISSING" ? "missing" : "failed" }); }),
};

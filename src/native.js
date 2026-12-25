// What only the Android app can do: the back button, and reminders that arrive while it is closed.
import { store } from "./data/index.js";
import { isApp } from "./worker.js";

export function startNative(go) {
  if (!isApp()) return undefined;
  let stop = () => {};
  let gone = false;
  import("./native-app.js").then((app) => { if (!gone) stop = app.start(store, go); });
  return () => { gone = true; stop(); };
}

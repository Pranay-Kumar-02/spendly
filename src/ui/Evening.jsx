import { useKept } from "../data/index.js";
import { useT } from "../i18n/index.js";
import { isApp } from "../worker.js";
import { Switch } from "./Page.jsx";
import { toast } from "./toast.jsx";

/** Only in the Android app: a question at eight in the evening on days without an entry. The choice stays on this phone. */
export function Evening() {
  const t = useT();
  const [on, setOn] = useKept("evening", false);
  if (!isApp()) return null;
  const turn = async (next) => {
    if (next && !(await (await import("../native-app.js")).mayNotify())) { toast(t("Your phone does not allow notifications from Spendly. Allow them in the phone's settings.")); return; }
    await setOn(next);
    dispatchEvent(new Event("planagain"));
  };
  return <Switch icon="🌙" label={t("Evening reminder")} hint={t("At 8 in the evening, when nothing was entered that day")} on={on} onChange={(e) => turn(e.target.checked).catch(() => {})} />;
}

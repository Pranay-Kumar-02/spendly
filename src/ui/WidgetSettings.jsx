import { useEffect, useState } from "react";
import { registerPlugin } from "@capacitor/core";
import { useKept } from "../data/index.js";
import { useT } from "../i18n/index.js";
import { hasPin } from "../lib/pin.js";
import { isApp } from "../worker.js";
import { Section, Switch } from "./Page.jsx";
import { say } from "./say.js";
import { toast } from "./toast.jsx";

const Phone = registerPlugin("Widget");

/** Only in the Android app: puts the widget on the home screen, and says whether it shows the amount. */
export function WidgetSettings() {
  const t = useT();
  const [state, setState] = useState(null);
  const [shown, setShown] = useKept("widgetamount", null);
  useEffect(() => {
    if (!isApp()) return undefined;
    let here = true;
    const look = () => { if (!document.hidden) Phone.state().then((x) => { if (here) setState(x); }).catch(() => {}); }; // an older app has none
    look();
    document.addEventListener("visibilitychange", look);
    return () => { here = false; document.removeEventListener("visibilitychange", look); };
  }, []);
  if (!state || !("placed" in state)) return null;
  const place = async () => {
    const asked = state.can && (await Phone.pin()).asked;
    if (!asked) toast(t("Your phone cannot do this by itself. Touch and hold an empty place on the home screen, choose Widgets, then Spendly."));
  };
  return (
    <Section icon="📌" title={t("Home screen widget")}>
      <div className="setting"><div>{t("Widget on your home screen")}<small>{state.placed ? t("It is there. Your phone lets you move it and change its size.") : t("See what is safe to spend, and add an expense without opening Spendly.")}</small></div>
        {!state.placed && <button type="button" className="button" onClick={() => place().catch((error) => toast(say(error)))}>{t("Add widget")}</button>}</div>
      <Switch icon="👁️" label={t("Show the amount on the widget")} hint={t("Anyone who sees your home screen can read it.")} on={shown ?? !hasPin()} onChange={async (e) => { await setShown(e.target.checked); dispatchEvent(new Event("planagain")); }} />
    </Section>
  );
}

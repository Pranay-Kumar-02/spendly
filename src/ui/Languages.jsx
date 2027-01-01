import { actions } from "../data/index.js";
import { applyLook, useLook } from "../look.js";
import { LANGUAGES, covered, useT } from "../i18n/index.js";
import { Emoji } from "./emoji.jsx";
import { say } from "./say.js";
import { toast } from "./toast.jsx";

const FLAGS = { en: "🇬🇧", bn: "🇧🇩", fr: "🇫🇷", es: "🇪🇸", de: "🇩🇪", ar: "🇸🇦" };

/** The languages to choose from, each in its own writing. */
export function Languages() {
  const t = useT();
  const { language } = useLook();
  const choose = (code) => { applyLook({ language: code }); actions.saveSettings({ language: code }).catch((error) => toast(say(error))); };
  return <div className="tongues" role="group" aria-label={t("Language")}>{LANGUAGES.map(([code, label]) => <button key={code} type="button" lang={code} aria-pressed={language === code} onClick={() => choose(code)}><Emoji>{FLAGS[code] || "🇮🇳"}</Emoji><span>{label}{covered(code) < 100 ? ` (${covered(code)}%)` : ""}</span>{language === code && <Emoji>✓</Emoji>}</button>)}</div>;
}

// A photo of a bill fills in the entry. The picture is read on the device, shown for comparison, and dropped
// when the window closes: it is not stored and not sent.
import { useEffect, useRef, useState } from "react";
import { loadAi } from "../ai/load.js";
import { store } from "../data/index.js";
import { today } from "../lib/dates.js";
import { readPicture } from "../lib/scan.js";
import { useT } from "../i18n/index.js";
import { Emoji } from "./emoji.jsx";

const TOUCH = globalThis.matchMedia?.("(pointer: coarse)").matches;

/** The buttons, and what happens while a bill is read. `onBill` gets the values to start the form with. */
export function Scan({ bill, onBill }) {
  const t = useT();
  const [state, setState] = useState(""); // "", "loading", "reading"
  const [problem, setProblem] = useState("");
  const [picture, setPicture] = useState("");
  const last = useRef(0);
  // The Android app deletes the camera's file then.
  useEffect(() => () => { if (picture) { URL.revokeObjectURL(picture); dispatchEvent(new Event("picturedone")); } }, [picture]);
  useEffect(() => () => { last.current = -1; }, []); // the window was closed

  const read = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const turn = ++last.current;
    const mine = () => last.current === turn;
    setProblem("");
    setPicture(URL.createObjectURL(file));
    setState("loading");
    onBill(null);
    try {
      const [ai, rows] = await Promise.all([loadAi(), readPicture(file, (s) => mine() && setState(s))]);
      if (!mine()) return;
      const { expenses, income } = store.get().rows;
      const found = ai.understandBill(rows, { today: today(), sort: ai.sort, lesson: ai.learn({ expenses, income, limits: store.get().budget.limits }) });
      if (!rows.length) setProblem(t("No writing was found in this picture. Take the photo from closer, in good light."));
      else onBill({ ...found, id: turn });
    } catch (error) {
      if (!mine()) return;
      const away = error.message === "offline" || (!navigator.onLine && /fetch|import|load|worker/i.test(error.message));
      setProblem(away ? t("This part is not on your device yet. Connect to the internet and try again.") : t("This picture could not be read. Try another one, or type the amount."));
    }
    if (mine()) setState("");
  };
  const input = (more) => <input type="file" accept="image/*" disabled={Boolean(state)} onChange={read} {...more} />;

  return (
    <div className="scan" role="group" aria-label={t("Scan a bill")}>
      <p className="soft small">{t("Spendly can read a printed bill:")}</p>
      <div className="choices">
        {TOUCH && <label><Emoji>📷</Emoji>&nbsp;{t("Take a photo")}{input({ capture: "environment" })}</label>}
        <label><Emoji>🖼️</Emoji>&nbsp;{t("Choose a picture")}{input()}</label>
      </div>
      {picture && !problem && <div className="scan-picture" tabIndex={0} role="group" aria-label={t("Your picture")}><img src={picture} alt={t("The bill you scanned")} /></div>}
      <div aria-live="polite">
        {state && <p className="soft small">{state === "loading" ? t("Getting the reader ready. The first time takes a little longer.") : t("Reading the bill…")}</p>}
        {!state && bill && <p className={bill.sure && bill.amount !== null ? "soft small" : "notice"}>{bill.amount === null ? t("No amount was found. Type it in.") : bill.sure ? t("Compare it with the bill before you save.") : t("The amount is not certain. Compare it with the bill.")}{!bill.found && ` ${t("No date was found, so today is filled in.")}`}</p>}
      </div>
      {problem && <p className="form-error" role="alert">{problem}</p>}
    </div>
  );
}

import { useState, useSyncExternalStore } from "react";
import { hasOffer, install, isApp, isInstalled, onOffer } from "../worker.js";
import { useT } from "../i18n/index.js";
import { useAndroidApp } from "../ui/NewVersion.jsx";
import { Page, Section } from "../ui/Page.jsx";

export default function Install() {
  const t = useT();
  const offer = useSyncExternalStore(onOffer, hasOffer);
  const [done, setDone] = useState(false);
  const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const app = useAndroidApp(!apple && !isApp());
  return (
    <Page title={t("Phone app")} note={t("Spendly runs as an app on your phone or computer, with its own icon and without the browser around it.")}>
      {isInstalled() || done ? <p className="card">{isApp() ? t("You are using the Android app.") : t("Spendly is installed on this device.")}</p> : <>
        {offer && <button type="button" className="button main-action" style={{ width: "100%", marginBottom: 16 }} onClick={async () => setDone(await install())}>{t("Install Spendly")}</button>}
        {!offer && !apple && <p className="note">{t("Open this page in Chrome or Edge on your phone or computer to install.")}</p>}
        <Section icon="📱" title={apple ? "iPhone, iPad" : "Android"}>
          <ol className="steps">{(apple ? [t("Open this page in Safari."), t("Tap the Share button."), t("Tap Add to Home Screen, then Add.")] : [t("Open this page in Chrome."), t("Tap the three dots at the top right."), t("Tap Add to home screen, then Install.")]).map((x) => <li key={x}>{x}</li>)}</ol>
        </Section>
      </>}
      {app && <Section icon="🤖" title={t("Android app as a file")}>
        <p>{t("It can also remind you of bills while it is closed. Android asks you to allow the installation, because the file does not come from the Play Store.")}</p>
        <p style={{ marginTop: "0.75rem" }}><a className="button" href={app.file}>{t("Download version {version}", { version: app.version })}</a></p>
      </Section>}
      <Section icon="💬" title={t("Add a payment from a bank message")}>
        <p>{apple ? t("Copy the message and paste it into Tell Spendly.") : t("Share the message, or select its text, and choose Spendly. You can also paste it into Tell Spendly.")}</p>
        <p className="soft" style={{ marginTop: "0.375rem" }}>{t("Spendly reads payment notifications only if you switch that on in the Android app. Everything else it sees only when you give it, and it reads all of it on your device.")}</p>
      </Section>
      <Section icon="📡" title={t("What works without a connection")}>
        <ul className="points"><li>{t("Reading everything that was loaded before.")}</li><li>{t("Adding expenses and income. They are sent when you are online again.")}</li><li>{t("All calculators.")}</li></ul>
        <p className="soft" style={{ marginTop: "0.75rem" }}>{t("Changing or deleting saved entries needs a connection.")}</p>
      </Section>
    </Page>
  );
}

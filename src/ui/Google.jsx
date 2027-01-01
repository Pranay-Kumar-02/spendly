import { useEffect, useState } from "react";
import { client } from "../data/index.js";
import { APP_BACK } from "../data/google.js";
import { useT } from "../i18n/index.js";
import { isApp } from "../worker.js";

const OFFERED = "spendly-google-offered"; // the last answer, so that the form does not jump every time

/** "Continue with Google", only while the sign-in server offers it. */
export function Google({ busy, onError }) {
  const t = useT();
  const [offered, setOffered] = useState(() => localStorage.getItem(OFFERED) === "1");
  useEffect(() => {
    let here = true;
    client.google.offered().then((yes) => { localStorage.setItem(OFFERED, yes ? "1" : "0"); if (here) setOffered(yes); }, () => {}); // without a connection the last answer stays
    return () => { here = false; };
  }, []);
  if (!offered) return null;
  const open = async () => {
    try { location.assign(await client.google.begin(isApp() ? APP_BACK : `${location.origin}/login`)); } catch (error) { onError(error); }
  };
  return (
    <div className="google">
      <p className="or">{t("or")}</p>
      <button type="button" className="button" onClick={open} disabled={busy}>
        <svg viewBox="0 0 18 18" width="18" height="18" aria-hidden="true">
          <path fill="#4285F4" d="M17.64 9.2c0-.637-.057-1.251-.164-1.84H9v3.481h4.844c-.209 1.125-.843 2.078-1.796 2.717v2.258h2.908c1.702-1.567 2.684-3.874 2.684-6.615z" />
          <path fill="#34A853" d="M9 18c2.43 0 4.467-.806 5.956-2.18l-2.908-2.259c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332A8.997 8.997 0 0 0 9 18z" />
          <path fill="#FBBC05" d="M3.964 10.71A5.41 5.41 0 0 1 3.682 9c0-.593.102-1.17.282-1.71V4.958H.957A8.996 8.996 0 0 0 0 9c0 1.452.348 2.827.957 4.042l3.007-2.332z" />
          <path fill="#EA4335" d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0A8.997 8.997 0 0 0 .957 4.958L3.964 7.29C4.672 5.163 6.656 3.58 9 3.58z" />
        </svg>
        {t("Continue with Google")}
      </button>
    </div>
  );
}

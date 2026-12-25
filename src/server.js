import { isApp } from "./worker.js";

export const SITE = "https://spendly-eosin.vercel.app";
/** The address of a server function. The Android app has no server of its own and uses the website's. */
export const API = (path) => `${isApp() ? SITE : ""}/api${path}`;
/** Where links in emails lead back to. */
export const BACK = () => (isApp() ? SITE : location.origin);

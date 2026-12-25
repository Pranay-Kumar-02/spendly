import { DataError } from "../data/api.js";
import { t } from "../i18n/index.js";

const TEXTS = {
  offline: () => t("Spendly can't reach its server. Check your connection and try again."),
  signedOut: () => t("Your session has ended. Sign in again."),
  refused: () => t("The server didn't accept this. Check the values and try again."),
  setup: () => t("The database is missing something this version needs. The developer has to update it."),
  busy: () => t("The server is busy. Wait a minute and try again."),
};
/** Turns an error into words for the person. The technical text goes to the console. */
export function say(error) {
  if (error instanceof DataError) {
    if (error.detail) console.warn(error.kind, error.detail);
    return TEXTS[error.kind]();
  }
  console.error(error);
  return error?.shown || t("Something went wrong. Try again.");
}

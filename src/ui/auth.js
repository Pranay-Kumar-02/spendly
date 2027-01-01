import { explain } from "../data/api.js";
import { say } from "./say.js";

/** What the sign-in server answered, in the person's language. */
export function authText(t, error) {
  const text = `${error?.message}`.toLowerCase();
  if (error?.code === "google") return t("Signing in with Google was not finished. Try again.");
  if (error?.code === "invalid_credentials" || text.includes("invalid login")) return t("The email or the password is wrong.");
  if (error?.code === "user_already_exists" || text.includes("already registered")) return t("There is already an account with this email. Sign in instead.");
  if (error?.code === "weak_password" || text.includes("password should")) return t("Choose a longer or less common password.");
  if (error?.code === "email_address_not_authorized" || text.includes("not authorized") || text.includes("error sending")) return t("The email could not be sent. Try again in a few minutes.");
  if (text.includes("rate limit") || error?.status === 429) return t("Too many tries. Wait a few minutes.");
  if (text.includes("expired") || text.includes("otp") || text.includes("token")) return t("The code is wrong or too old. Ask for a new one.");
  if (text.includes("different from the old")) return t("Choose a password you have not used before.");
  if (text.includes("valid") && text.includes("email")) return t("Check the email address.");
  return say(explain(error, error?.status));
}

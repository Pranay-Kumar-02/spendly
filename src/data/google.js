// Signing in with Google. Google tells the sign-in server who somebody is; Spendly never sees the Google password.
// What comes back is only a code that works once, and only together with a secret that stays on this device (PKCE).
// So another app on the phone that catches the way back can do nothing with it.
const SECRET = "spendly-google";
const text = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=/g, "");
const failed = () => Object.assign(new Error("Google sign-in was not finished"), { code: "google" });

/** The Android app is opened again by this address. The manifest names it too. */
export const APP_BACK = "io.github.pranaykumar02.spendly://login";

export function createGoogle({ url, key, auth, storage = globalThis.localStorage }) {
  return {
    /**
     * Whether the server offers it. It also has to ask new accounts for the code from their email: Google's answer opens
     * an older account with the same address, and that one must not belong to somebody who only typed the address.
     */
    async offered() {
      const answer = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: key } });
      if (!answer.ok) throw new Error(`settings ${answer.status}`);
      const { external, mailer_autoconfirm: unchecked } = await answer.json();
      return Boolean(external?.google) && unchecked === false;
    },
    /** The address to open for signing in. Google then leads to `back`. */
    async begin(back) {
      const secret = text(crypto.getRandomValues(new Uint8Array(48)));
      const challenge = text(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(secret)));
      storage.setItem(SECRET, secret);
      return `${url}/auth/v1/authorize?${new URLSearchParams({ provider: "google", redirect_to: back, code_challenge: challenge, code_challenge_method: "s256", prompt: "select_account" })}`;
    },
    /** Ends what `begin` started. Says false when the address is about something else, or was used already. */
    async finish(address) {
      const { search, hash } = new URL(address);
      const said = new URLSearchParams(`${search.slice(1)}&${hash.slice(1)}`);
      const secret = storage.getItem(SECRET);
      if (!secret || !(said.get("code") || said.get("error"))) return false;
      storage.removeItem(SECRET);
      if (!said.get("code")) throw failed();
      const answer = await fetch(`${url}/auth/v1/token?grant_type=pkce`, { method: "POST", headers: { apikey: key, "content-type": "application/json" }, body: JSON.stringify({ auth_code: said.get("code"), code_verifier: secret }) });
      if (!answer.ok) throw failed();
      const { access_token, refresh_token } = await answer.json();
      const { error } = await auth.setSession({ access_token, refresh_token });
      if (error) throw error;
      return true;
    },
  };
}

/** Whether somebody has a password here. Who came with Google has none, unless the account is older than that. */
export const hasPassword = (user) => { const ways = user?.app_metadata?.providers; return !ways?.length || ways.includes("email"); };

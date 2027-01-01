// Only the two parts of Supabase that Spendly needs. The whole package adds file storage and live channels to the first load.
import { AuthClient } from "@supabase/auth-js";
import { PostgrestClient } from "@supabase/postgrest-js";
import { createGoogle } from "./google.js";

// Both values are public by design: the key only names the project. What a person can read is decided
// by the database rules in supabase/migrations. A secret key must never be put in this file.
const env = import.meta.env || {};
export const SUPABASE_URL = env.VITE_SUPABASE_URL || "https://qxxojctvzcvnqeaxevdw.supabase.co";
const ANON_KEY = env.VITE_SUPABASE_ANON_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InF4eG9qY3R2emN2bnFlYXhldmR3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODc0Mjg2OTQsImV4cCI6MjEwMzAwNDY5NH0.zlodfz7yuNLF5eQKXA_9sRfrOiOWcbsQvwysMua0RIk";
const SESSION = `sb-${new URL(SUPABASE_URL).hostname.split(".")[0]}-auth-token`;

export function makeClient(url = SUPABASE_URL, key = ANON_KEY, options = {}) {
  const auth = new AuthClient({ url: `${url}/auth/v1`, headers: { apikey: key, Authorization: `Bearer ${key}` }, flowType: "implicit", ...options });
  // Every request carries the newest session of the person who is signed in
  const send = async (input, init) => {
    const { data } = await auth.getSession();
    const headers = new Headers(init?.headers);
    headers.set("apikey", key);
    headers.set("Authorization", `Bearer ${data.session?.access_token || key}`);
    return fetch(input, { ...init, headers });
  };
  const rest = new PostgrestClient(`${url}/rest/v1`, { fetch: send });
  return { auth, google: createGoogle({ url, key, auth }), from: (table) => rest.from(table), rpc: (name, values) => rest.rpc(name, values) };
}
export const connect = () => makeClient(SUPABASE_URL, ANON_KEY, { storageKey: SESSION });

/** The person whose session is on this device, even when it is too old to use without a connection. */
export function storedUser() {
  try { return JSON.parse(localStorage.getItem(SESSION))?.user || null; } catch { return null; }
}

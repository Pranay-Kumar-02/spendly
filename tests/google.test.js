// Signing in with Google, with the real client against the stand-in server.
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { createBackend } from "../dev/backend/server.js";
import { makeClient } from "../src/data/client.js";
import { APP_BACK, createGoogle, hasPassword } from "../src/data/google.js";

let backend, url;
beforeAll(async () => { backend = await createBackend(); url = await backend.listen(); });
afterAll(() => backend.close());
beforeEach(() => { backend.google.length = 0; backend.google.push({ email: "asha@example.test", name: "Asha Example" }); });

let count = 0;
/** One phone or browser, with its own storage. */
const device = () => {
  const kept = new Map();
  const storage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v), removeItem: (k) => kept.delete(k) };
  const { auth } = makeClient(url, "public", { persistSession: false, autoRefreshToken: false, storageKey: `g${++count}` });
  return { auth, kept, google: createGoogle({ url, key: "public", auth, storage }) };
};
/** Opens the address as a browser would, and gives back where the chosen link leads. */
const choose = async (address, label) => {
  const page = await (await fetch(address)).text();
  return page.match(new RegExp(`href="([^"]*)">${label}<`))[1].replace(/&amp;/g, "&");
};

it("is offered only when Google is on and new emails are checked", async () => {
  const { google } = device();
  expect(await google.offered()).toBe(true);
  backend.google.length = 0;
  expect(await google.offered()).toBe(false);
  const real = globalThis.fetch;
  const says = (body, ok = true) => { globalThis.fetch = async () => ({ ok, json: async () => body }); };
  try {
    says({ external: { google: true }, mailer_autoconfirm: true }); // an account there may belong to somebody who only typed the address
    expect(await google.offered()).toBe(false);
    says({ external: { google: true } });
    expect(await google.offered()).toBe(false);
    says({}, false);
    await expect(google.offered()).rejects.toThrow("settings");
  } finally { globalThis.fetch = real; }
});

it("signs a new person in, once, and only on the device that asked", async () => {
  const mine = device(), other = device();
  const address = await mine.google.begin(APP_BACK);
  expect(address).not.toContain([...mine.kept.values()][0]); // the secret stays here
  const back = await choose(address, "asha@example.test");
  expect(back.startsWith(`${APP_BACK}?code=`)).toBe(true);
  expect(await other.google.finish(back)).toBe(false); // another app that caught the address has no secret
  await other.google.begin(APP_BACK);
  const stolen = await choose(await mine.google.begin(APP_BACK), "asha@example.test");
  await expect(other.google.finish(stolen)).rejects.toMatchObject({ code: "google" }); // and its own secret does not fit
  const mineAgain = await choose(await mine.google.begin(APP_BACK), "asha@example.test");
  expect(await mine.google.finish(mineAgain)).toBe(true);
  const { data: { user } } = await mine.auth.getUser();
  expect([user.email, user.user_metadata.full_name, hasPassword(user)]).toEqual(["asha@example.test", "Asha Example", false]);
  expect(mine.kept.size).toBe(0);
  expect(await mine.google.finish(mineAgain)).toBe(false); // used already
});

it("says so when the person cancels, and leaves other addresses alone", async () => {
  const { google, kept, auth } = device();
  const address = await google.begin("https://spendly.test/login");
  expect(await google.finish("https://spendly.test/login")).toBe(false);
  expect(kept.size).toBe(1);
  await expect(google.finish(await choose(address, "Cancel"))).rejects.toMatchObject({ code: "google" });
  expect(kept.size).toBe(0);
  expect((await auth.getSession()).data.session).toBe(null);
});

it("opens the older account with the same confirmed email, which keeps its password", async () => {
  const email = "ravi@example.test", password = "made-up-password";
  await fetch(`${url}/auth/v1/signup`, { method: "POST", headers: { "x-confirmed": "1" }, body: JSON.stringify({ email, password }) });
  backend.google.push({ email, name: "Ravi" });
  const { google, auth } = device();
  await google.finish(await choose(await google.begin(APP_BACK), email));
  const { data: { user } } = await auth.getUser();
  expect(hasPassword(user)).toBe(true);
  expect((await device().auth.signInWithPassword({ email, password })).data.user.id).toBe(user.id);
});

it("knows who has a password, also in a session from before", () => {
  expect(hasPassword({ app_metadata: { provider: "email" } })).toBe(true);
  expect(hasPassword({ app_metadata: { providers: ["google"] } })).toBe(false);
  expect(hasPassword(null)).toBe(true);
});

it("has the same way back in the Android app", () => {
  const manifest = readFileSync("android/app/src/main/AndroidManifest.xml", "utf8");
  const { protocol, host } = new URL(APP_BACK);
  expect(manifest).toContain(`<data android:scheme="${protocol.slice(0, -1)}" android:host="${host}" />`);
  expect(readFileSync("android/app/build.gradle", "utf8")).toContain(`applicationId "${protocol.slice(0, -1)}"`);
});

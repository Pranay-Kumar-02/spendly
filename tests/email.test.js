import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { codeOf, looksReal, meant } from "../src/lib/email.js";
import { makeClient } from "../src/data/client.js";
import { createBackend } from "../dev/backend/server.js";

describe("email addresses", () => {
  it("tells a possible address from nonsense", () => {
    for (const good of ["asha@gmail.com", "a.b+c@mail.example.co.in", "x@büro.de", "ASHA@GMAIL.COM"]) expect(looksReal(good), good).toBe(true);
    for (const bad of ["asha", "asha@", "@gmail.com", "asha@gmail", "a b@gmail.com", "asha@gmail..com", "asha.@gmail.com", ".asha@gmail.com", "as..ha@gmail.com", "asha@gmail.c", "asha@gmail.com,", "asha@1.2.3.4", `${"a".repeat(70)}@gmail.com`]) expect(looksReal(bad), bad).toBe(false);
  });
  it("notices a mistyped provider, and leaves others alone", () => {
    for (const wrong of ["gmial.com", "gmai.com", "gmail.con", "gmaill.com", "gmail.co", "GMIAL.COM"]) expect(meant(`asha@${wrong}`), wrong).toBe("asha@gmail.com");
    expect(meant("asha@yaho.com")).toBe("asha@yahoo.com");
    for (const fine of ["asha@gmail.com", "asha@ymail.com", "asha@mail.com", "asha@example.com", "asha@zoho.in", "asha@", "", "@gmial.com"]) expect(meant(fine), fine).toBe(null);
  });
  it("reads a code however it was typed", () => {
    expect(codeOf(" 123 456\n")).toBe("123456");
    expect(codeOf("१२३४५६")).toBe("123456");
    expect(codeOf("٠٩٨-٧٦٥")).toBe("098765");
    expect(codeOf("௧௨౩౪೫൬")).toBe("123456");
    expect(codeOf("Code: none")).toBe("");
  });
});

describe("a new account with a code", () => {
  let backend, client;
  beforeAll(async () => { backend = await createBackend(); client = makeClient(await backend.listen(), "anon", { persistSession: false, autoRefreshToken: false }); });
  afterAll(() => backend.close());
  const person = { email: "new@example.test", password: "made-up-password-1" };
  it("gives no session before the right code", async () => {
    const { data, error } = await client.auth.signUp(person);
    expect([error, data.session]).toEqual([null, null]);
    expect((await client.auth.signInWithPassword(person)).error.code).toBe("email_not_confirmed");
    const right = backend.codeFor(person.email);
    expect((await client.auth.verifyOtp({ email: person.email, token: right === "111111" ? "222222" : "111111", type: "signup" })).error.code).toBe("otp_expired");
    expect((await client.auth.verifyOtp({ email: person.email, token: right, type: "recovery" })).error.code).toBe("otp_expired");
    expect((await client.auth.verifyOtp({ email: person.email, token: right, type: "signup" })).data.session.user.email).toBe(person.email);
    expect((await client.auth.verifyOtp({ email: person.email, token: right, type: "signup" })).error.code).toBe("otp_expired"); // works once
    expect((await client.auth.signInWithPassword(person)).error).toBe(null);
  });
  it("does not tell a stranger that an email has an account", async () => {
    const { data, error } = await client.auth.signUp(person);
    expect([error, data.session, backend.codeFor(person.email)]).toEqual([null, null, undefined]);
  });
});

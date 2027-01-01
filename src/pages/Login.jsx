import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { actions, client, useData } from "../data/index.js";
import { explain } from "../data/api.js";
import { BACK } from "../server.js";
import { codeOf, looksReal, meant, waiting } from "../lib/email.js";
import { LANGUAGES, covered, useT } from "../i18n/index.js";
import { applyLook } from "../look.js";
import { Emoji } from "../ui/emoji.jsx";
import { Logo, Segment } from "../ui/Page.jsx";
import { say } from "../ui/say.js";
import { toast } from "../ui/toast.jsx";

export function authText(t, error) {
  const text = `${error?.message}`.toLowerCase();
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

const PAUSE = 60; // the server sends one email a minute to the same address

export default function Login({ recovering }) {
  const t = useT();
  const go = useNavigate();
  const { state } = useLocation();
  const signedIn = useData((s) => Boolean(s.user));
  const [before, forget] = useState(() => (recovering ? null : waiting.get()));
  const [chosen, setStep] = useState(before ? "code" : "in");
  const step = recovering ? "new" : chosen;
  const [kind, setKind] = useState(before?.type || "signup"); // what the code is for: a new account, or a new password
  const [values, setValues] = useState({ name: "", email: before?.email || "", password: "", code: "" });
  const sentTo = (type, email) => (type === "signup" ? t("A code was sent to {email}, if it has no account yet.", { email }) : t("If {email} has an account, a code to choose a new password is on its way.", { email }));
  const [error, setError] = useState("");
  const [note, setNote] = useState(before ? sentTo(before.type, before.email) : "");
  const [pause, setPause] = useState(() => (before ? Math.max(0, Math.ceil(PAUSE - (Date.now() - before.at) / 1000)) : 0));
  const [busy, setBusy] = useState(false);

  useEffect(() => { if (signedIn) waiting.clear(); if (signedIn && !recovering) go(state?.from || "/", { replace: true }); }, [signedIn, recovering, go, state]);
  useEffect(() => { document.title = `${t("Sign in")} | Spendly`; }, [t]);

  useEffect(() => { if (!pause) return undefined; const timer = setTimeout(() => setPause(pause - 1), 1000); return () => clearTimeout(timer); }, [pause]);

  const move = (next) => { setStep(next); setError(""); setNote(""); };
  const set = (name) => (e) => setValues({ ...values, [name]: e.target.value });
  const ask = (type, email) => { waiting.set(email, type); setKind(type); setValues((v) => ({ ...v, code: "" })); move("code"); setNote(sentTo(type, email)); setPause(PAUSE); };
  const leave = (next) => { waiting.clear(); forget(null); setPause(0); move(next); };
  const run = async (event) => {
    event.preventDefault();
    if (busy) return;
    setError("");
    setNote("");
    const email = values.email.trim();
    if (step !== "new" && !looksReal(email)) { setError(t("Check the email address.")); return; }
    if (step === "up" && !values.name.trim()) { setError(t("Enter your name.")); return; }
    if ((step === "up" || step === "new" || (step === "code" && kind === "signup" && before)) && values.password.length < 8) { setError(t("Use at least 8 characters for the password.")); return; }
    if (step === "in" && !values.password) { setError(t("Enter your password.")); return; }
    if (step === "code" && codeOf(values.code).length < 6) { setError(t("Enter the code from the email.")); return; }
    setBusy(true);
    try {
      const auth = client.auth;
      const need = async (call) => { const { data, error: wrong } = await call; if (wrong) throw wrong; return data; };
      if (step === "in") await need(auth.signInWithPassword({ email, password: values.password }));
      else if (step === "up") {
        const data = await need(auth.signUp({ email, password: values.password, options: { data: { display_name: values.name.trim() }, emailRedirectTo: `${BACK()}/login` } }));
        if (!data.session) ask("signup", email);
      } else if (step === "code") { await need(auth.verifyOtp({ email, token: codeOf(values.code), type: kind }));
        waiting.clear();
        // Who creates an account twice before confirming it would be left with the first password, perhaps not even their own.
        // So the one typed now is set again; the server refuses when it is the same, and that is fine.
        if (kind === "signup" && values.password) await auth.updateUser({ password: values.password }).catch(() => {});
      }
      else if (step === "forgot") { await need(auth.resetPasswordForEmail(email, { redirectTo: `${BACK()}/login` })); ask("recovery", email); }
      else { await need(auth.updateUser({ password: values.password })); actions.recovered(); toast(t("Password changed")); go("/", { replace: true }); }
    } catch (wrong) {
      if (/not confirmed/i.test(wrong?.message)) { waiting.set(values.email.trim(), "signup"); setKind("signup"); move("code"); setNote(t("This email is not confirmed yet. Enter the code from the email, or ask for a new one.")); }
      else setError(authText(t, wrong));
    }
    setBusy(false);
  };
  const resend = async () => {
    const email = values.email.trim();
    setError("");
    const { error: wrong } = await (kind === "signup" ? client.auth.resend({ type: "signup", email }) : client.auth.resetPasswordForEmail(email, { redirectTo: `${BACK()}/login` }));
    if (wrong) { setError(authText(t, wrong)); return; }
    waiting.set(email, kind);
    setNote(t("A new code was sent."));
    setPause(PAUSE);
  };
  const better = step === "up" ? meant(values.email.trim()) : null;
  const box = (name, label, rest) => <label className="field">{label}<input className="input" value={values[name]} onChange={set(name)} required {...rest} /></label>;
  const title = { in: t("Sign in"), up: t("Create an account"), code: kind === "signup" ? t("Confirm your email") : t("Forgot your password?"), forgot: t("Forgot your password?"), new: t("Choose a new password") }[step];
  const action = { in: t("Sign in"), up: t("Create account"), code: t("Confirm"), forgot: t("Send the code"), new: t("Save password") }[step];
  const again = step === "code" && kind === "signup" && Boolean(before); // Spendly was closed in between, so the password is not known any more
  const plain = step === "in" || step === "up";
  return (
    <main className="login"><i /><i /><i />
      <div className="login-form">
        <div className="login-top"><Logo to={null} /><p>{t("Track your money, grow your future")} <Emoji>🚀</Emoji></p></div>
        {plain ? <><h1 className="sr">{title}</h1><Segment label={t("Sign in or create an account")} value={step} onChange={move} options={[["in", t("Sign in")], ["up", t("Create account")]]} /></>
          : <div className="login-head"><i aria-hidden="true">{step === "code" ? "📩" : "🔑"}</i><h1>{title}</h1></div>}
        <form className="form" onSubmit={run} noValidate>
          {step === "up" && box("name", t("Your name"), { autoComplete: "name", maxLength: 80 })}
          {step !== "new" && step !== "code" && box("email", t("Email"), { type: "email", autoComplete: "email", inputMode: "email", maxLength: 200 })}
          {better && <p className="soft small">{t("Did you mean {email}?", { email: better })} <button type="button" className="link" onClick={() => setValues({ ...values, email: better })}>{t("Yes, change it")}</button></p>}
          {step === "code" && box("code", t("Code from the email"), { className: "input code", inputMode: "numeric", autoComplete: "one-time-code", maxLength: 20, autoFocus: true })}
          {(plain || again || step === "new") && box("password", step === "new" ? t("New password") : t("Password"), { type: "password", autoComplete: step === "in" ? "current-password" : "new-password", maxLength: 72 })}
          {note && <p role="status">{note}</p>}
          {step === "code" && <p className="soft small">{t("Nothing there? Look in the spam folder too.")}</p>}
          {error && <p className="form-error" role="alert">{error}</p>}
          <button type="submit" className="button main-action" disabled={busy}>{busy ? t("One moment…") : <>{action} <Emoji>→</Emoji></>}</button>
        </form>
        <div className="login-links">
          {step === "in" && <button type="button" className="link" onClick={() => move("forgot")}>{t("Forgot your password?")}</button>}
          {step === "code" && <button type="button" className="link" onClick={resend} disabled={pause > 0}>{pause > 0 ? t("New code in {seconds} s", { seconds: pause }) : t("Send a new code")}</button>}
          {step === "code" && <button type="button" className="link" onClick={() => leave(kind === "signup" ? "up" : "forgot")}>{t("Use another email")}</button>}
          {!plain && step !== "new" && <button type="button" className="link" onClick={() => leave("in")}><Emoji>←</Emoji> {t("Back to sign in")}</button>}
        </div>
        <footer><select className="input" aria-label={t("Language")} value={t.code} onChange={(e) => applyLook({ language: e.target.value })}>{LANGUAGES.filter(([code]) => covered(code) === 100 || code === t.code).map(([code, name]) => <option key={code} value={code}>{name}</option>)}</select>
          <Link to="/install">{t("Phone app")}</Link><Link to="/privacy">{t("Privacy")}</Link><Link to="/developer">{t("Made by Pranay Kumar Vonamala")}</Link></footer>
      </div>
    </main>
  );
}

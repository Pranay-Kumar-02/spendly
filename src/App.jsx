import { Suspense, lazy, useEffect, useRef, useState } from "react";
import { Link, Navigate, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { actions, useData } from "./data/index.js";
import { hasPin, watchAway } from "./lib/pin.js";
import { applyLook, lookFrom } from "./look.js";
import { codeOf, useT } from "./i18n/index.js";
import { OPEN, PAGES } from "./routes.jsx";
import { Background } from "./ui/Background.jsx";
import { Emoji } from "./ui/emoji.jsx";
import { EntryDialog, openAdd } from "./ui/EntryDialog.jsx";
import { Mark } from "./ui/icons.jsx";
import { NewVersion } from "./ui/NewVersion.jsx";
import { Empty, Navbar } from "./ui/Page.jsx";
import { startNative } from "./native.js";
import { say } from "./ui/say.js";
import { Toasts, toast } from "./ui/toast.jsx";
import { toTop } from "./ui/motion.js";
import { warm } from "./ui/warm.js";

// After a new version is published, an open page can ask for a file that is gone. Loading again fixes it.
// A page that is already here opens at once, without a moment of "Loading…".
const here = new Map();
const fetchPage = (load) => load().then((x) => { here.set(load, x); return x; });
const page = (load) => lazy(() => here.has(load) ? { then: (done) => done(here.get(load)) } : fetchPage(load).then((x) => { sessionStorage.removeItem("spendly-reloaded"); return x; }, (error) => {
  if (navigator.onLine && !sessionStorage.getItem("spendly-reloaded")) { sessionStorage.setItem("spendly-reloaded", "1"); location.reload(); return new Promise(() => {}); }
  return { default: () => <PageFailed error={error} /> };
}));
const VIEWS = Object.fromEntries(Object.entries(PAGES).map(([path, load]) => [path, page(load)]));
const Login = page(() => import("./pages/Login.jsx"));
const Lock = page(() => import("./pages/Lock.jsx"));
const NotFound = page(() => import("./pages/NotFound.jsx"));

function PageFailed({ error }) {
  const t = useT();
  useEffect(() => console.warn(error), [error]);
  return <><Navbar /><div className="page"><Empty icon="📡" title={t("This page is not on your device yet")} action={<button className="button" onClick={() => location.reload()}>{t("Try again")}</button>}>{t("Connect to the internet and open it again.")}</Empty></div></>;
}

/** The bar at the bottom of a phone, and the sidebar of a wide screen. */
function Tabs() {
  const t = useT();
  const { pathname } = useLocation();
  const main = ["/", "/expenses", "/reports"];
  const tab = (to, text, icon, on = pathname === to) => <Link to={to} aria-current={on ? "page" : undefined}><Emoji>{icon}</Emoji>{t(text)}</Link>;
  return (
    <nav className="tabs" aria-label={t("Main")}>
      {tab("/", "Home", "📊")}{tab("/expenses", "Expenses", "💸")}
      <button type="button" className="quick-add" onClick={() => openAdd("expenses")} aria-label={t("Add expense or income")}><Emoji>➕</Emoji><b>{t("Quick Add")}</b></button>
      {tab("/reports", "Reports", "📉")}{tab("/more", "More", "☰", !main.includes(pathname))}
    </nav>
  );
}
function Adviser() {
  const t = useT();
  const { pathname } = useLocation();
  const [seen, setSeen] = useState(false); // on a phone the words would cover the page, so they leave after a moment
  useEffect(() => { const id = setTimeout(() => setSeen(true), 6000); return () => clearTimeout(id); }, []);
  if (pathname === "/advisor") return null;
  return <Link to="/advisor" className={`adviser ${seen ? "seen" : ""}`}><b>{t("AI Financial Advisor")}</b><Emoji>🤖</Emoji></Link>;
}
function Notice() {
  const t = useT();
  const stale = useData((s) => s.stale && !s.refreshing);
  const problem = useData((s) => s.problem);
  const waiting = useData((s) => s.rows.expenses.filter((r) => r.waiting).length + s.rows.income.filter((r) => r.waiting).length);
  if (!stale) return null;
  return (
    <div className="notice" role="status">
      <span>{problem && problem.kind !== "offline" ? say(problem) : t("You're offline. This is what was saved on this device.")}{waiting > 0 && ` ${t("Entries waiting to be sent: {count}.", { count: waiting })}`}</span>
      <button type="button" className="button" onClick={actions.refresh}>{t("Try again")}</button>
    </div>
  );
}
function Failed() {
  const t = useT();
  const problem = useData((s) => s.problem);
  const busy = useData((s) => s.refreshing);
  return (
    <><Navbar /><div className="page"><Empty icon="📡" title={t("Your data could not be loaded")} action={<div className="save-bar" style={{ justifyContent: "center" }}><button className="button main-action" disabled={busy} onClick={actions.refresh}>{t("Try again")}</button><button className="button" onClick={() => actions.signOut().catch((e) => toast(say(e)))}>{t("Sign out")}</button></div>}>{problem && say(problem)}</Empty></div></>
  );
}
const Waiting = () => { const t = useT(); return <><Navbar /><p className="page soft" role="status">{t("Loading…")}</p></>; };

/** Fetches the pages of the bar one by one while nothing else happens, so that a tap opens them at once. */
function fetchAhead() {
  const wait = window.requestIdleCallback || ((run) => setTimeout(run, 300));
  const next = ([path, ...rest]) => (path ? wait(() => { fetchPage(PAGES[path]).then(() => next(rest), () => {}); }) : warm());
  next(["/", "/expenses", "/reports", "/more"]);
}

function Frame() {
  const t = useT();
  const { pathname } = useLocation();
  const main = useRef(null);
  const first = useRef(true);
  const status = useData((s) => s.status);
  useEffect(() => {
    toTop();
    if (first.current) first.current = false;
    else main.current?.focus({ preventScroll: true });
  }, [pathname]);
  useEffect(() => { if (status === "ready") fetchAhead(); }, [status]);
  return (
    <>
      <a className="skip" href="#main">{t("Skip to the page")}</a>
      <main className="main" id="main" ref={main} tabIndex={-1} style={{ outline: "none" }}>
        <Notice /><NewVersion />
        <Suspense fallback={<Waiting />}>
          {status === "failed" && !OPEN.includes(pathname) ? <Failed /> : status === "loading" ? <Waiting /> : (
            <Routes>
              {Object.entries(VIEWS).map(([path, View]) => <Route key={path} path={path} element={<View kind={path.slice(1)} key={path} />} />)}
              <Route path="/login" element={<Navigate to="/" replace />} />
              <Route path="*" element={<NotFound />} />
            </Routes>
          )}
        </Suspense>
        <footer className="foot"><Link to="/developer">{t("Made by Pranay Kumar Vonamala")}</Link><Link to="/privacy">{t("Privacy")}</Link><a href="https://github.com/Pranay-Kumar-02/spendly" target="_blank" rel="noopener noreferrer">{t("Source code")}</a></footer>
      </main>
      <Tabs />
      {status === "ready" && <Adviser />}
      {status === "ready" && <EntryDialog />}
    </>
  );
}

export function App() {
  const t = useT();
  const { pathname } = useLocation();
  const go = useRef();
  go.current = useNavigate();
  const status = useData((s) => s.status);
  const recovering = useData((s) => s.recovering);
  const settings = useData((s) => s.settings);
  const booked = useData((s) => s.booked);
  const [locked, setLocked] = useState(hasPin);

  useEffect(() => watchAway(() => setLocked(true)), []);
  useEffect(() => startNative((path) => go.current(path)), []);
  useEffect(() => {
    const look = lookFrom(settings);
    if (settings.language) look.language = codeOf(settings.language);
    if (Object.keys(look).length) applyLook(look);
  }, [settings]);
  useEffect(() => {
    if (!booked) return;
    toast(t("Subscription payments added to expenses: {count}", { count: booked }));
    actions.seenBooked();
  }, [booked, t]);

  if (status === "starting") return <div style={{ display: "grid", placeItems: "center", minHeight: "100dvh", color: "var(--accent)" }}><div style={{ width: "4rem" }}><Mark /></div></div>;
  let view;
  if (status === "signedOut" || recovering) {
    const Open = OPEN.includes(pathname) && VIEWS[pathname];
    if (Open) view = <main className="main open"><Open /><p style={{ marginTop: "2rem", textAlign: "center" }}><Link to="/login" className="button">{t("Back to sign in")}</Link></p></main>;
    else view = pathname === "/login" || recovering ? <Login recovering={recovering} /> : <Navigate to="/login" replace state={{ from: pathname }} />;
  } else view = locked ? <Lock onOpen={() => setLocked(false)} /> : <Frame />;
  return <><Background />{<Suspense fallback={<Waiting />}>{view}</Suspense>}<Toasts /></>;
}

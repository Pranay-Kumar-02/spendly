import { Suspense, lazy, useEffect, useRef, useState } from "react";
import { Link, NavLink, Navigate, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { actions, useData } from "./data/index.js";
import { hasPin, watchAway } from "./lib/pin.js";
import { accentOf, applyLook } from "./look.js";
import { codeOf, useT } from "./i18n/index.js";
import { GROUPS, OPEN, PAGES } from "./routes.jsx";
import { AlertsButton } from "./ui/Alerts.jsx";
import { EntryDialog, openAdd } from "./ui/EntryDialog.jsx";
import { Icon, Mark } from "./ui/icons.jsx";
import { startNative } from "./native.js";
import { say } from "./ui/say.js";
import { Toasts, toast } from "./ui/toast.jsx";
import { toTop } from "./ui/motion.js";

// After a new version is published, an open page can ask for a file that is gone. Loading again fixes it.
const page = (load) => lazy(() => load().then((x) => { sessionStorage.removeItem("spendly-reloaded"); return x; }, (error) => {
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
  return <div className="page empty"><strong>{t("This page is not on your device yet")}</strong>{t("Connect to the internet and open it again.")}<div><button className="button" onClick={() => location.reload()}>{t("Try again")}</button></div></div>;
}

function Rail() {
  const t = useT();
  return (
    <div className="rail">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <Link to="/" className="mark"><Mark />Spendly</Link><AlertsButton />
      </div>
      <nav aria-label={t("Main")}>
        {GROUPS.map(([name, links]) => <ul key={name || "main"} aria-label={name ? t(name) : undefined}>{links.map(([to, text, icon]) => <li key={to}><NavLink to={to} end={to === "/"}><Icon name={icon} />{t(text)}</NavLink></li>)}</ul>)}
      </nav>
    </div>
  );
}
function Tabs() {
  const t = useT();
  const { pathname } = useLocation();
  const main = ["/", "/expenses", "/reports"];
  const tab = (to, text, icon, on = pathname === to) => <Link to={to} aria-current={on ? "page" : undefined}><Icon name={icon} />{t(text)}</Link>;
  return (
    <nav className="tabs" aria-label={t("Main")}>
      {tab("/", "Home", "home")}{tab("/expenses", "Expenses", "out")}
      <button type="button" className="plus" onClick={() => openAdd("expenses")} aria-label={t("Add expense or income")}><span><Icon name="plus" /></span></button>
      {tab("/reports", "Reports", "chart")}{tab("/more", "More", "more", !main.includes(pathname))}
    </nav>
  );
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
    <div className="page empty"><strong>{t("Your data could not be loaded")}</strong>{problem && say(problem)}
      <div style={{ display: "flex", gap: "0.625rem" }}><button className="button main-action" disabled={busy} onClick={actions.refresh}>{t("Try again")}</button><button className="button" onClick={() => actions.signOut().catch((e) => toast(say(e)))}>{t("Sign out")}</button></div>
    </div>
  );
}
const Waiting = () => { const t = useT(); return <p className="page soft" role="status">{t("Loading…")}</p>; };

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
  return (
    <>
      <a className="skip" href="#main">{t("Skip to the page")}</a>
      <Rail />
      <main className="main" id="main" ref={main} tabIndex={-1} style={{ outline: "none" }}>
        <div className="page"><Notice /></div>
        <Suspense fallback={<Waiting />}>
          {status === "failed" && !OPEN.includes(pathname) ? <Failed /> : status === "loading" ? <Waiting /> : (
            <Routes>
              {Object.entries(VIEWS).map(([path, View]) => <Route key={path} path={path} element={<View kind={path.slice(1)} key={path} />} />)}
              <Route path="/login" element={<Navigate to="/" replace />} />
              <Route path="*" element={<NotFound />} />
            </Routes>
          )}
        </Suspense>
        <footer className="foot"><span>Spendly</span><Link to="/developer">{t("Made by Pranay Kumar Vonamala")}</Link><a href="https://github.com/Pranay-Kumar-02/spendly" target="_blank" rel="noopener noreferrer">{t("Source code")}</a></footer>
      </main>
      <Tabs />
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
    const look = {};
    if (settings.theme) look.accent = accentOf(settings.theme);
    if (typeof settings.dark_mode === "boolean") look.light = !settings.dark_mode;
    if (settings.language) look.language = codeOf(settings.language);
    if (Object.keys(look).length) applyLook(look);
  }, [settings]);
  useEffect(() => {
    if (!booked) return;
    toast(t("Subscription payments added to expenses: {count}", { count: booked }));
    actions.seenBooked();
  }, [booked, t]);

  if (status === "starting") return <div style={{ display: "grid", placeItems: "center", minHeight: "100dvh", color: "var(--accent)" }}><div style={{ width: "3.5rem" }}><Mark /></div></div>;
  let view;
  if (status === "signedOut" || recovering) {
    const Open = OPEN.includes(pathname) && VIEWS[pathname];
    if (Open) view = <main className="main" style={{ marginInlineStart: 0, paddingBottom: "2rem" }}><div style={{ maxWidth: "68rem", margin: "0 auto" }}><p style={{ marginBottom: "1.25rem" }}><Link to="/login" className="mark" style={{ padding: 0 }}><Mark />Spendly</Link></p><Open /></div></main>;
    else view = pathname === "/login" || recovering ? <Login recovering={recovering} /> : <Navigate to="/login" replace state={{ from: pathname }} />;
  } else view = locked ? <Lock onOpen={() => setLocked(false)} /> : <Frame />;
  return <>{<Suspense fallback={<Waiting />}>{view}</Suspense>}<Toasts /></>;
}

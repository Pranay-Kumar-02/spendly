import { m } from "./i18n/index.js";

// path, name, icon, file. Every page is its own file and is loaded when it is opened.
export const GROUPS = [
  [null, [["/", m("Home"), "home"], ["/expenses", m("Expenses"), "out"], ["/income", m("Income"), "in"], ["/budget", m("Budget"), "budget"], ["/reports", m("Reports"), "chart"], ["/advisor", m("Advisor"), "talk"]]],
  [m("Plan"), [["/bills", m("Bills"), "bill"], ["/subscriptions", m("Subscriptions"), "repeat"], ["/goals", m("Goals"), "goal"], ["/emergency", m("Emergency fund"), "shield"], ["/creditcard", m("Credit cards"), "card"], ["/networth", m("Net worth"), "scale"]]],
  [m("Calculators"), [["/loans", m("Loan and EMI"), "loan"], ["/sip", m("SIP"), "sip"], ["/gst", m("GST"), "percent"], ["/tax", m("Income tax"), "tax"]]],
  [m("App"), [["/import", m("Import a statement"), "import"], ["/install", m("Phone app"), "phone"], ["/settings", m("Settings"), "settings"], ["/privacy", m("Privacy"), "lock"], ["/developer", m("Developer"), "person"]]],
];
export const PAGES = {
  "/": () => import("./pages/Home.jsx"), "/expenses": () => import("./pages/Entries.jsx"), "/income": () => import("./pages/Entries.jsx"),
  "/budget": () => import("./pages/Budget.jsx"), "/reports": () => import("./pages/Reports.jsx"), "/advisor": () => import("./pages/Advisor.jsx"),
  "/more": () => import("./pages/More.jsx"), "/bills": () => import("./pages/Bills.jsx"), "/subscriptions": () => import("./pages/Subscriptions.jsx"),
  "/goals": () => import("./pages/Goals.jsx"), "/emergency": () => import("./pages/Emergency.jsx"), "/creditcard": () => import("./pages/Cards.jsx"),
  "/networth": () => import("./pages/NetWorth.jsx"), "/loans": () => import("./pages/Loans.jsx"), "/sip": () => import("./pages/Sip.jsx"),
  "/gst": () => import("./pages/Gst.jsx"), "/tax": () => import("./pages/Tax.jsx"), "/import": () => import("./pages/Import.jsx"),
  "/install": () => import("./pages/Install.jsx"), "/settings": () => import("./pages/Settings.jsx"), "/developer": () => import("./pages/Developer.jsx"),
  "/privacy": () => import("./pages/Privacy.jsx"),
};
/** These work without an account. */
export const OPEN = ["/developer", "/install", "/privacy"];

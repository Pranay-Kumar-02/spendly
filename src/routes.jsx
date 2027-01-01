import { m } from "./i18n/index.js";

// What the More page lists: path, name, picture and its colour. Every page is its own file and is loaded when it is opened.
export const GROUPS = [
  [m("Finance Tools"), [["/sip", m("SIP Calculator"), "📈", "#10B981"], ["/loans", m("Loan and EMI"), "🏠", "#3B82F6"], ["/creditcard", m("Credit cards"), "💳", "#EC4899"], ["/income", m("Income"), "💰", "#F59E0B"], ["/accounts", m("My accounts"), "🏦", "#06B6D4"], ["/budget", m("Budget"), "🏦", "#7C3AED"], ["/needs", m("Needs, wants and savings"), "⚖️", "#3B82F6"], ["/habits", m("What habits cost"), "☕", "#F97316"], ["/debts", m("Get out of debt"), "🧗", "#EF4444"], ["/subscriptions", m("Subscriptions"), "🤖", "#8B5CF6"], ["/advisor", m("AI Financial Advisor"), "🧠", "#D946EF"]]],
  [m("Goals & Planning"), [["/goals", m("Goals"), "🎯", "#8B5CF6"], ["/payday", m("Payday plan"), "💼", "#10B981"], ["/trips", m("Trips and events"), "🧳", "#F59E0B"], ["/bills", m("Bills"), "📅", "#EF4444"], ["/calendar", m("Money calendar"), "🗓️", "#EC4899"], ["/helpers", m("Milk, maid and more"), "🥛", "#3B82F6"], ["/vehicles", m("Vehicles and fuel"), "⛽", "#F97316"], ["/renewals", m("Renewals and warranties"), "🛡️", "#10B981"], ["/shopping", m("Shopping list"), "🛒", "#F59E0B"], ["/wishes", m("Wish list"), "🌠", "#8B5CF6"], ["/split", m("Split bills"), "👥", "#10B981"], ["/family", m("Family budget"), "🏡", "#EC4899"], ["/group", m("Settle a group"), "🤝", "#D946EF"], ["/upi", m("Get paid by UPI"), "📲", "#7C3AED"], ["/emergency", m("Emergency fund"), "🆘", "#F97316"], ["/networth", m("Net worth"), "💎", "#06B6D4"]]],
  [m("Calculators"), [["/salary", m("In-hand salary"), "💵", "#10B981"], ["/emi", m("No-cost EMI check"), "🏷️", "#F59E0B"], ["/chit", m("Chit fund"), "🪙", "#EC4899"], ["/deposits", m("FD and RD"), "🏛️", "#8B5CF6"], ["/tax", m("Income tax"), "🧾", "#6B7280"], ["/gst", m("GST"), "🧮", "#10B981"], ["/rent", m("Rent receipts and HRA"), "📝", "#3B82F6"]]],
  [m("Account"), [["/settings", m("Settings"), "⚙️", "#7C3AED"], ["/import", m("Import a statement"), "📥", "#3B82F6"], ["/install", m("Phone app"), "📱", "#EC4899"], ["/privacy", m("Privacy"), "🔒", "#10B981"], ["/developer", m("Developer"), "👤", "#3B82F6"]]],
];
export const PAGES = {
  "/": () => import("./pages/Home.jsx"), "/expenses": () => import("./pages/Entries.jsx"), "/income": () => import("./pages/Entries.jsx"),
  "/budget": () => import("./pages/Budget.jsx"), "/reports": () => import("./pages/Reports.jsx"), "/advisor": () => import("./pages/Advisor.jsx"),
  "/more": () => import("./pages/More.jsx"), "/bills": () => import("./pages/Bills.jsx"), "/subscriptions": () => import("./pages/Subscriptions.jsx"),
  "/goals": () => import("./pages/Goals.jsx"), "/emergency": () => import("./pages/Emergency.jsx"), "/creditcard": () => import("./pages/Cards.jsx"),
  "/networth": () => import("./pages/NetWorth.jsx"), "/loans": () => import("./pages/Loans.jsx"), "/sip": () => import("./pages/Sip.jsx"),
  "/gst": () => import("./pages/Gst.jsx"), "/tax": () => import("./pages/Tax.jsx"), "/import": () => import("./pages/Import.jsx"),
  "/install": () => import("./pages/Install.jsx"), "/settings": () => import("./pages/Settings.jsx"), "/developer": () => import("./pages/Developer.jsx"),
  "/accounts": () => import("./pages/Accounts.jsx"), "/split": () => import("./pages/Split.jsx"), "/trips": () => import("./pages/Trips.jsx"), "/calendar": () => import("./pages/Calendar.jsx"), "/helpers": () => import("./pages/Helpers.jsx"),
  "/vehicles": () => import("./pages/Vehicles.jsx"), "/renewals": () => import("./pages/Renewals.jsx"), "/shopping": () => import("./pages/Shopping.jsx"), "/wishes": () => import("./pages/Wishes.jsx"), "/rent": () => import("./pages/Rent.jsx"), "/payday": () => import("./pages/Payday.jsx"), "/family": () => import("./pages/Family.jsx"), "/group": () => import("./pages/Group.jsx"), "/upi": () => import("./pages/Upi.jsx"), "/needs": () => import("./pages/Needs.jsx"), "/habits": () => import("./pages/Habits.jsx"), "/deposits": () => import("./pages/Deposits.jsx"), "/salary": () => import("./pages/Salary.jsx"), "/emi": () => import("./pages/Emi.jsx"), "/chit": () => import("./pages/Chit.jsx"), "/debts": () => import("./pages/Debts.jsx"), "/privacy": () => import("./pages/Privacy.jsx"),
};
/** These work without an account. */
export const OPEN = ["/developer", "/install", "/privacy"];

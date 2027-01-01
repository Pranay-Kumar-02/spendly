// One search over everything: the pages of the app, and what the person entered. Nothing leaves the device.
const clean = (text) => String(text ?? "").toLowerCase().normalize("NFC").replace(/[₹,]/g, "").trim();

// What people call a page besides its name.
const ALSO = {
  "/loans": "emi home loan car loan interest prepay", "/sip": "mutual fund investment invest", "/creditcard": "credit card due bill", "/income": "salary earn earned", "/expenses": "spend spent spending history transactions",
  "/accounts": "bank balance cash wallet count transfer", "/budget": "limit category categories", "/subscriptions": "netflix trial recharge", "/advisor": "ai ask question forecast tips afford", "/goals": "save saving savings target", "/payday": "salary plan",
  "/trips": "holiday wedding festival event travel", "/bills": "electricity water gas due reminder", "/calendar": "month day days without spending no spend", "/helpers": "maid cook newspaper delivery driver", "/vehicles": "petrol diesel fuel mileage bike car service",
  "/renewals": "insurance warranty licence puc fd fixed deposit", "/shopping": "grocery groceries list compare pack price", "/wishes": "want buy later", "/split": "friends share owe lent borrowed udhaar refund", "/family": "household home parents partner wife husband flatmates roommates shared together", "/group": "friends trip who pays whom splitwise settle", "/emergency": "savings safety", "/upi": "qr code scan phonepe gpay paytm bhim receive money request", "/needs": "50 30 20 rule essential luxury salary split", "/habits": "coffee chai tea smoking snacks small daily year save", "/deposits": "fixed deposit recurring deposit bank interest calculator maturity",
  "/salary": "ctc package offer letter take home pf epf gratuity payslip pay", "/emi": "no cost emi instalment installment phone fee gst discount card", "/chit": "chitty chitti kuri committee bishi bc prize auction", "/debts": "loan credit card pay off repay snowball avalanche interest",
  "/networth": "assets debts", "/tax": "income tax regime 80c", "/gst": "tax", "/rent": "hra landlord receipt", "/settings": "theme language dark mode pin lock password photo backup restore delete notification reminder", "/import": "bank statement pdf csv upload", "/install": "android iphone apk download",
  "/reports": "excel csv export print story year month week health score", "/privacy": "data", "/developer": "about contact",
};

// Table: the page it is on, its picture, and the fields to look in. The first one is the name that is shown.
const PLACES = {
  bills: ["/bills", "🧾", "name", "category"], subscriptions: ["/subscriptions", "🔁", "name", "category"], creditcards: ["/creditcard", "💳", "card_name"], accounts: ["/accounts", "🏦", "name", "kind", "tail"], goals: ["/goals", "🎯", "name"],
  trips: ["/trips", "🧳", "name"], helpers: ["/helpers", "🥛", "name", "kind"], vehicles: ["/vehicles", "⛽", "name"], renewals: ["/renewals", "🛡️", "name", "kind"], shares: ["/split", "👥", "person", "note"], shopping: ["/shopping", "🛒", "name"], wishes: ["/wishes", "🌠", "name"],
};

/** `pages` are [path, name, picture, colour]. The answer is { pages, things: [{ id, name, icon, to }], entries }; `entries` have their kind, the newest first. */
export function findAll(typed, rows, pages, t = (x) => x, most = 6) {
  const words = clean(typed).split(/\s+/).filter(Boolean);
  if (!words.length) return null;
  const has = (...texts) => { const all = clean(texts.join(" ")); return words.every((w) => all.includes(w)); };
  // A word of a page has to begin with what was typed: "tea" is not in "steady".
  const starts = (...texts) => { const all = clean(texts.join(" ")).split(/[\s/&]+/); return words.every((w) => all.some((x) => x.startsWith(w))); };
  const named = pages.filter(([, name]) => starts(name, t(name)));
  const meant = pages.filter((p) => !named.includes(p) && starts(p[1], t(p[1]), ALSO[p[0]] || ""));
  const things = Object.entries(PLACES).flatMap(([table, [to, icon, name, ...more]]) => (rows[table] || []).filter((r) => has(r[name], ...more.flatMap((f) => (r[f] ? [r[f], t(r[f])] : [])))).map((r) => ({ id: r.id, name: r[name], icon, to })));
  const seen = new Set(); // "Ravi" has many open shares, but there is one page for them
  const once = things.filter((x) => { const key = `${x.to}|${clean(x.name)}`; return !seen.has(key) && seen.add(key); });
  const entries = [["expenses", "category"], ["income", "type"]].flatMap(([kind, field]) => rows[kind].filter((r) => has(r.description, r[field], t(r[field] || ""), r.amount)).map((r) => ({ ...r, kind })));
  entries.sort((a, b) => ((a.date || "") < (b.date || "") ? 1 : -1));
  return { pages: [...named, ...meant].slice(0, most), things: once.slice(0, most * 2), entries };
}

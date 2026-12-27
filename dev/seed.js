// Made-up entries for one made-up person, so the pages have something to show. Never used online.
import { addDays, addMonths, daysInMonth, monthOf, today } from "../src/lib/dates.js";

export const PERSON = { email: "asha@example.test", password: "made-up-password", name: "Asha Example" };

export async function seed(backend, url, { full = true } = {}) {
  const post = (path, body, token) => fetch(`${url}${path}`, { method: "POST", headers: { "content-type": "application/json", ...(token && { authorization: `Bearer ${token}` }) }, body: JSON.stringify(body) }).then(async (r) => { if (!r.ok) throw new Error(`${path}: ${await r.text()}`); return r.status === 201 ? null : r.json(); });
  const { access_token: token, user } = await post("/auth/v1/signup", { ...PERSON, data: { display_name: PERSON.name } });
  if (!full) return user.id;
  const day = today();
  const month = monthOf(day);
  const last = +day.slice(8);
  let n = 7;
  const next = (max) => (n = (n * 48271) % 2147483647) % max; // the same figures each time
  const shops = [["Groceries", ["BigBasket", "Local market", "Milk and eggs"], 1400], ["Food", ["Lunch", "Tea with Ravi", "Dinner out"], 600], ["Transport", ["Metro card", "Cab to the office", "Petrol"], 500], ["Shopping", ["Shoes", "Phone cover"], 2200], ["Health", ["Pharmacy"], 700], ["Entertainment", ["Cinema"], 800], ["Utilities", ["Phone recharge"], 500]];
  const expenses = [];
  const income = [];
  for (let back = 13; back >= 0; back--) {
    const m = addMonths(month, -back);
    const end = back ? daysInMonth(m) : last;
    income.push({ user_id: user.id, amount: 62000, type: "Salary", description: "Salary", date: `${m}-01` });
    if (back % 4 === 1) income.push({ user_id: user.id, amount: 8500, type: "Freelance", description: "Website for a shop", date: `${m}-${Math.min(18, end)}` });
    expenses.push({ user_id: user.id, amount: 16000, category: "Rent", description: "Rent", date: `${m}-0${Math.min(3, end)}` });
    for (let d = 1; d <= end; d++) if (next(10) < 7) { const [category, names, most] = shops[next(shops.length)]; expenses.push({ user_id: user.id, amount: 40 + next(most) + (next(4) ? 0 : 0.5), category, description: names[next(names.length)], date: `${m}-${String(d).padStart(2, "0")}` }); }
  }
  const own = (row) => ({ user_id: user.id, ...row });
  await Promise.all([
    post("/rest/v1/expenses", expenses, token), post("/rest/v1/income", income, token),
    post("/rest/v1/budgets", { id: user.id, total_budget: 45000, categories: { Food: 3000, Groceries: 6000, Shopping: 2500 } }, token),
    post("/rest/v1/settings", { id: user.id, display_name: PERSON.name }, token),
    post("/rest/v1/bills", [own({ name: "Electricity", amount: 1840, due_date: addDays(day, 1), category: "Utilities", is_paid: false }), own({ name: "Water", amount: 420, due_date: addDays(day, -3), category: "Utilities", is_paid: false }), own({ name: "Broadband", amount: 999, due_date: addDays(day, -20), category: "Utilities", is_paid: true })], token),
    post("/rest/v1/subscriptions", [own({ name: "Music", amount: 119, category: "Entertainment", cycle: "Monthly", next_date: addDays(day, 5), billing_day: +addDays(day, 5).slice(8) }), own({ name: "Gym", amount: 9000, category: "Health", cycle: "Yearly", next_date: addDays(day, 90), billing_day: +addDays(day, 90).slice(8) })], token),
    post("/rest/v1/goals", [own({ name: "Trip to Ladakh", target: 60000, saved: 21500, deadline: addDays(day, 160) }), own({ name: "New laptop", target: 70000, saved: 70000 })], token),
    post("/rest/v1/creditcards", [own({ card_name: "Everyday card", bank: "Example Bank", limit: 100000, used: 34000, due_amount: 12400, due_date: addDays(day, 9) })], token),
    post("/rest/v1/shares", [["Ravi", 450, "Dinner out", -4], ["Ravi", 120, "Cinema", -2], ["Meena", 300, "Groceries", -6, false], ["Ravi", 200, "Lunch", -30, true, true]].map(([person, amount, note, back, owed_to_me = true, settled = false]) => own({ person, amount, note, date: addDays(day, back), owed_to_me, settled })), token),
    post("/rest/v1/emergency", own({ target: 180000, saved: 74000, monthly_expense: 30000 }), token),
    post("/rest/v1/networth", own({ assets: { cash: 84000, stocks: 120000, gold: 60000, pf: 95000 }, liabilities: { education_loan: 150000, credit_card: 34000 }, updated_at: new Date().toISOString() }), token),
  ]);
  return user.id;
}

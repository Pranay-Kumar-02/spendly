// Made-up entries for one made-up person, so the pages have something to show. Never used online.
import { addDays, addMonths, daysInMonth, monthOf, today } from "../src/lib/dates.js";

export const PERSON = { email: "asha@example.test", password: "made-up-password", name: "Asha Example" };

export async function seed(backend, url, { full = true } = {}) {
  const post = (path, body, token) => fetch(`${url}${path}`, { method: "POST", headers: { "content-type": "application/json", "x-confirmed": "1", ...(token && { authorization: `Bearer ${token}` }) }, body: JSON.stringify(body) }).then(async (r) => { if (!r.ok) throw new Error(`${path}: ${await r.text()}`); return r.status === 201 ? null : r.json(); });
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
  const trip = "7b0d5f0e-3c1a-4c55-9d0e-1f2a3b4c5d6e"; // made up
  for (const row of expenses) row.trip_id = row.date >= addDays(day, -2) && !["Rent", "Utilities"].includes(row.category) ? trip : null;
  // Two full tanks and more for a scooter, a milkman and a maid who are owed for last month, and two papers.
  const scooter = "7b0d5f0e-3c1a-4c55-9d0e-1f2a3b4c5d70";
  const before = `${addDays(`${day.slice(0, 7)}-01`, -1).slice(0, 7)}-01`;
  for (const row of expenses) Object.assign(row, { vehicle_id: null, odometer: null, litres: null, full_tank: null });
  for (const [back, odometer, litres] of [[-38, 14200, 4.6], [-26, 14415, 4.7], [-13, 14630, 4.8], [-3, 14840, 4.7]]) expenses.push({ ...expenses[0], trip_id: null, date: addDays(day, back), amount: Math.round(litres * 104), category: "Transport", description: "Petrol", vehicle_id: scooter, odometer, litres, full_tank: true });
  await Promise.all([
    post("/rest/v1/helpers", [["Milk", "Milk", false, 62, 1.5, 0, { [addDays(day, -1)]: 0 }], ["Lakshmi", "Maid", true, 3000, 1, 2, { [addDays(day, -2)]: 0.5 }]].map(([name, kind, monthly, amount, usual, free_days, days]) => own({ name, kind, monthly, amount, usual, free_days, days, start_date: before })), token),
    post("/rest/v1/shopping", [["Atta", "5 kg", 285, true, {}], ["Onion", "2 kg", 70, true, { [addDays(day, -20)]: { price: 55, quantity: "2 kg" }, [addDays(day, -8)]: { price: 70, quantity: "2 kg" } }], ["Toothpaste", "", 0, true, {}], ["Gas cylinder", "1", 905, false, Object.fromEntries([-119, -79, -39].map((n) => [addDays(day, n), { price: 905, quantity: "1" }]))], ["Rice", "10 kg", 640, false, { [addDays(day, -15)]: { price: 640, quantity: "10 kg" } }]].map(([name, quantity, price, wanted, bought]) => own({ name, quantity, price, wanted, bought })), token),
    post("/rest/v1/wishes", [["Headphones", 3499, 6, "waiting", null], ["Running shoes", 2799, -1, "waiting", null], ["Smart watch", 8999, -30, "dropped", -28], ["Backpack", 1299, -50, "bought", -45]].map(([name, price, ahead, state, done]) => own({ name, price, wait_until: addDays(day, ahead), state, done_on: done && addDays(day, done) })), token),
    post("/rest/v1/vehicles", own({ id: scooter, name: "Scooter", kind: "Scooter", fuel: "Petrol", service_every: 3000, service_at: 12000 }), token),
    post("/rest/v1/renewals", [["Scooter insurance", "Insurance", 12, 1350, "Paper is in the blue folder"], ["Pollution certificate", "Pollution certificate", -2, 100, ""], ["Fridge", "Warranty", 210, 0, ""]].map(([name, kind, ahead, amount, note]) => own({ name, kind, end_date: addDays(day, ahead), amount, note })), token),
    post("/rest/v1/expenses", expenses, token), post("/rest/v1/income", income, token),
    post("/rest/v1/budgets", { id: user.id, total_budget: 45000, categories: { Food: 3000, Groceries: 6000, Shopping: 2500 } }, token),
    post("/rest/v1/settings", { id: user.id, display_name: PERSON.name }, token),
    post("/rest/v1/bills", [own({ name: "Electricity", amount: 1840, due_date: addDays(day, 1), category: "Utilities", is_paid: false }), own({ name: "Water", amount: 420, due_date: addDays(day, -3), category: "Utilities", is_paid: false }), own({ name: "Broadband", amount: 999, due_date: addDays(day, -20), category: "Utilities", is_paid: true })], token),
    post("/rest/v1/subscriptions", [own({ name: "Music", amount: 119, category: "Entertainment", cycle: "Monthly", next_date: addDays(day, 5), billing_day: +addDays(day, 5).slice(8) }), own({ name: "Gym", amount: 9000, category: "Health", cycle: "Yearly", next_date: addDays(day, 90), billing_day: +addDays(day, 90).slice(8) }), own({ name: "Films", amount: 299, category: "Entertainment", cycle: "Monthly", next_date: addDays(day, 3), billing_day: +addDays(day, 3).slice(8), trial_ends: addDays(day, 3) })].map((x) => ({ trial_ends: null, ...x })), token),
    post("/rest/v1/trips", [own({ id: trip, name: "Goa", budget: 12000, start_date: addDays(day, -2), end_date: addDays(day, 2) }), own({ id: "7b0d5f0e-3c1a-4c55-9d0e-1f2a3b4c5d6f", name: "Diwali", budget: 0, start_date: addDays(day, -52), end_date: addDays(day, -48) })], token),
    post("/rest/v1/goals", [own({ name: "Trip to Ladakh", target: 60000, saved: 21500, deadline: addDays(day, 160) }), own({ name: "New laptop", target: 70000, saved: 70000 })], token),
    post("/rest/v1/creditcards", [own({ card_name: "Everyday card", bank: "Example Bank", limit: 100000, used: 34000, due_amount: 12400, due_date: addDays(day, 9) })], token),
    post("/rest/v1/shares", [["Ravi", 450, "Dinner out", -4], ["Ravi", 120, "Cinema", -2], ["Meena", 300, "Groceries", -6, false], ["Shoe shop", 1499, "Refund", -14], ["Ravi", 200, "Lunch", -30, true, true]].map(([person, amount, note, back, owed_to_me = true, settled = false]) => own({ person, amount, note, date: addDays(day, back), owed_to_me, settled })), token),
    post("/rest/v1/accounts", [["Salary account", "Bank", 48250.75, "1234"], ["Purse", "Cash", 1300, null], ["Metro wallet", "Wallet", 240, null]].map(([name, kind, balance, tail]) => own({ name, kind, balance, tail })), token),
    post("/rest/v1/emergency", own({ target: 180000, saved: 74000, monthly_expense: 30000 }), token),
    post("/rest/v1/networth", own({ assets: { cash: 84000, stocks: 120000, gold: 60000, pf: 95000 }, liabilities: { education_loan: 150000, credit_card: 34000 }, updated_at: new Date().toISOString() }), token),
  ]);
  // A second made-up person shares a budget.
  const ravi = await post("/auth/v1/signup", { email: "ravi@example.test", password: PERSON.password, data: { display_name: "Ravi Example" } });
  await post("/rest/v1/rpc/family_create", { family_name: "Our flat", person: "Asha", monthly: 30000 }, token);
  const { id: family_id, code } = await post("/rest/v1/rpc/family_invite", {}, token);
  await post("/rest/v1/rpc/family_join", { invite: code, person: "Ravi" }, ravi.access_token);
  await post("/rest/v1/rpc/family_share", { names: ["Groceries", "Rent"] }, token);
  await post("/rest/v1/expenses", [["Groceries", "Vegetables and rice", 1260, 0], ["Utilities", "Gas cylinder", 905, 0]].map(([category, description, amount]) => ({ user_id: ravi.user.id, family_id, category, description, amount, date: day })), ravi.access_token);
  await post("/rest/v1/expenses", own({ family_id, category: "Groceries", description: "Weekly market", amount: 840, date: day }), token);
  return user.id;
}

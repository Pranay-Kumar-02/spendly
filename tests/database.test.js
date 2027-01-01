import { readFile } from "node:fs/promises";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createBackend } from "../dev/backend/server.js";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const files = ["../supabase/migrations/20261225120000_spendly.sql", "../supabase/migrations/20261226150000_delete_account.sql", "../supabase/migrations/20261227180000_shares.sql", "../supabase/migrations/20261228120000_accounts.sql", "../supabase/migrations/20261228150000_trips.sql", "../supabase/migrations/20261228160000_trials.sql", "../supabase/migrations/20261228180000_helpers.sql", "../supabase/migrations/20261228190000_vehicles.sql", "../supabase/migrations/20261228200000_renewals.sql", "../supabase/migrations/20261228210000_shopping.sql", "../supabase/migrations/20261228220000_wishes.sql", "../supabase/migrations/20270101120000_family.sql", "./data/first-version.sql", "./data/live-version.sql"];
let migration;
let shares;
let accounts;
let trips;
let trials;
let home;
let first;
let live;
beforeAll(async () => {
  let more;
  [migration, more, shares, accounts, trips, trials, ...home] = await Promise.all(files.map((f) => readFile(new URL(f, import.meta.url), "utf8")));
  [first, live] = home.splice(-2);
  migration += more + shares + accounts + trips + trials + home.join("");
});

const as = (db, user, work) =>
  db.transaction(async (tx) => {
    await tx.query("select set_config('request.jwt.claims', $1, true)", [user ? JSON.stringify({ sub: user }) : "{}"]);
    await tx.exec(`set local role ${user ? "authenticated" : "anon"}`);
    return work(tx);
  });
const day = (offset) => new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);

for (const kind of ["an empty database", "the first version's database", "live database of December 2026"])
  describe(kind, () => {
    let backend;
    let db;
    beforeAll(async () => {
      const old = kind.startsWith("the") ? `${first}
        insert into bills (user_id, name, amount, due_date) values ('${A}', 'Power', 900, '2026-12-28');
        insert into expenses (user_id, amount, category, date) values ('${A}', -5, 'Food', '2026-12-01T00:00:00Z');
        insert into settings (id, "displayName", "pinCode", "darkMode") values ('${A}', 'Asha', '1234', true);
        insert into budgets (id, "totalBudget", categories, "Food", "Rent") values ('${A}', 40000, '{"Food": 3000}', 9000, 12000);
        insert into creditcards (user_id, "cardName", "limit", "dueDate", "dueAmount") values ('${A}', 'Gold', 50000, '2026-12-30', 700);
        create policy "Anyone" on expenses for all using (true) with check (true);` : kind.startsWith("live") ? `${live}
        insert into settings (id, display_name) values ('${A}', 'Asha');
        insert into expenses (user_id, amount, category) values ('${A}', 250, 'Food');
        insert into bills (user_id, name, amount, due_date) values ('${A}', 'Power', 900, '2026-12-28');
        insert into creditcards (user_id, name, limit_amount, balance, due_date) values ('${A}', 'Gold', 50000, 700, '2026-12-30');
        insert into emergency (user_id, amount) values ('${A}', 5000);
        insert into subscriptions (user_id, name, amount, billing_cycle, next_due) values ('${A}', 'Gym', 9000, 'Yearly', '2099-03-31');` : "";
      backend = await createBackend({ schema: `insert into auth.users (id, email, password) values ('${A}', 'a@example.test', ''), ('${B}', 'b@example.test', '');
${old}\n${migration}\n${migration}` }); // twice on purpose
      db = backend.db;
    });
    afterAll(() => backend.close());

    if (kind.startsWith("the"))
      it("keeps every row and fills the new names from the old ones", async () => {
        const one = async (sql) => (await db.query(sql)).rows[0];
        expect(await one("select count(*)::int n from expenses")).toEqual({ n: 1 });
        expect(await one("select display_name, dark_mode, \"pinCode\" from settings")).toEqual({ display_name: "Asha", dark_mode: true, pinCode: null });
        expect(await one("select total_budget::int, categories from budgets")).toEqual({ total_budget: 40000, categories: { Food: 3000, Rent: 12000 } });
        expect(await one("select card_name, due_date::text, due_amount::int from creditcards")).toEqual({ card_name: "Gold", due_date: "2026-12-30", due_amount: 700 });
      });

    if (kind.startsWith("live"))
      it("keeps every row, reads the other column names, and does not turn on the light look by itself", async () => {
        const one = async (sql) => (await db.query(sql)).rows[0];
        expect(await one("select (select count(*) from expenses)::int e, (select count(*) from settings)::int s, (select count(*) from bills)::int b")).toEqual({ e: 1, s: 1, b: 1 });
        expect(await one('select card_name, "limit"::int, used::int, due_amount::int from creditcards')).toEqual({ card_name: "Gold", limit: 50000, used: 700, due_amount: 0 });
        expect(await one("select saved::int from emergency")).toEqual({ saved: 5000 });
        expect(await one("select cycle, next_date::date::text, billing_day from subscriptions")).toEqual({ cycle: "Yearly", next_date: "2099-03-31", billing_day: 31 });
        await as(db, B, (tx) => tx.query("insert into settings (id, language) values ($1, 'English')", [B]));
        expect(await one(`select dark_mode from settings where id = '${B}'`)).toEqual({ dark_mode: null });
        await db.query("delete from settings where id = $1", [B]);
      });

    it("keeps two people apart in every table", async () => {
      const rows = {
        expenses: "(user_id, amount) values ($1, 5)", income: "(user_id, amount) values ($1, 5)", goals: "(user_id, target) values ($1, 5)",
        bills: "(user_id, amount) values ($1, 5)", creditcards: '(user_id, "limit") values ($1, 5)', emergency: "(user_id, target) values ($1, 5)",
        subscriptions: "(user_id, amount) values ($1, 5)", networth: "(user_id) values ($1)", shares: "(user_id, person, amount) values ($1, 'Ravi', 5)", accounts: "(user_id, name) values ($1, 'Purse')", trips: "(user_id, name, start_date, end_date) values ($1, 'Goa', '2026-12-01', '2026-12-05')", helpers: "(user_id, name, amount) values ($1, 'Milk', 60)", vehicles: "(user_id, name) values ($1, 'Scooter')", renewals: "(user_id, name, end_date) values ($1, 'Insurance', '2027-01-01')", shopping: "(user_id, name) values ($1, 'Atta')", wishes: "(user_id, name, price, wait_until) values ($1, 'Headphones', 5, '2027-01-01')", settings: "(id) values ($1)", budgets: "(id) values ($1)",
      };
      for (const [table, insert] of Object.entries(rows)) {
        const owner = ["settings", "budgets"].includes(table) ? "id" : "user_id";
        await as(db, B, (tx) => tx.query(`insert into ${table} ${insert}`, [B]));
        await expect(as(db, A, (tx) => tx.query(`insert into ${table} ${insert}`, [B])), table).rejects.toThrow(/row-level security/);
        const seen = await as(db, A, (tx) => tx.query(`select * from ${table} where ${owner} = $1`, [B]));
        expect(seen.rows, table).toEqual([]);
        expect((await as(db, A, (tx) => tx.query(`delete from ${table} where ${owner} = $1`, [B]))).affectedRows, table).toBe(0);
        await expect(as(db, null, (tx) => tx.query(`select * from ${table}`)), table).rejects.toThrow(/permission denied/);
      }
    });

    it("refuses an amount of zero or less", () =>
      expect(as(db, A, (tx) => tx.query("insert into expenses (user_id, amount) values ($1, -1)", [A]))).rejects.toThrow(/spendly_amount/));

    it("refuses a trip that ends before it begins", () =>
      expect(as(db, A, (tx) => tx.query("insert into trips (user_id, name, start_date, end_date) values ($1, 'Goa', '2026-12-05', '2026-12-01')", [A]))).rejects.toThrow(/check constraint/));

    it("books a due subscription once per date and moves it on", async () => {
      await as(db, A, (tx) => tx.query(
        "insert into subscriptions (user_id, name, amount, category, cycle, next_date, billing_day) values ($1, 'Music', 119, 'Entertainment', 'Weekly', $2, 1)", [A, day(-8)]));
      const post = () => as(db, A, (tx) => tx.query("select post_due_subscriptions($1) as n", [day(0)]));
      expect([(await post()).rows[0].n, (await post()).rows[0].n]).toEqual([2, 0]);
      const { rows } = await db.query("select date::date::text as d, amount::int from expenses where description = 'Music' order by date");
      expect(rows).toEqual([{ d: day(-8), amount: 119 }, { d: day(-1), amount: 119 }]);
      expect((await db.query("select next_date::date::text d from subscriptions where name = 'Music'")).rows).toEqual([{ d: day(6) }]);
    });

    it("cannot be asked to book far into the future", async () => {
      await as(db, A, (tx) => tx.query("select post_due_subscriptions('2099-01-01')"));
      expect((await db.query("select count(*)::int n from expenses where date > now() + interval '3 days'")).rows).toEqual([{ n: 0 }]);
    });

    it("keeps the 31st through short months", async () => {
      const next = async (d, cycle, on) => (await db.query("select next_due($1, $2, $3)::text d", [d, cycle, on])).rows[0].d;
      expect(await next("2027-01-31", "Monthly", 31)).toBe("2027-02-28");
      expect(await next("2027-02-28", "Monthly", 31)).toBe("2027-03-31");
      expect(await next("2028-02-29", "Yearly", 29)).toBe("2029-02-28");
      expect(await next("2026-11-30", "Quarterly", 30)).toBe("2027-02-28");
    });

    it("allows 15 advisor questions a day per person, and nobody can reset the count", async () => {
      const ask = (who) => as(db, who, (tx) => tx.query("select take_ai_turn() as ok")).then((r) => r.rows[0].ok);
      const answers = [];
      for (let i = 0; i < 16; i++) answers.push(await ask(A));
      expect(answers).toEqual([...Array(15).fill(true), false]);
      expect(await ask(B)).toBe(true);
      await expect(as(db, A, (tx) => tx.query("delete from ai_usage"))).rejects.toThrow(/permission denied/);
      await expect(ask(null)).rejects.toThrow(/permission denied/);
    });

    it("deletes an account with everything in it, and nothing of anybody else", async () => {
      const tables = (await db.query("select conrelid::regclass::text t, attname o from pg_constraint join pg_attribute on attrelid = conrelid and attnum = conkey[1] where contype = 'f' and confrelid = 'auth.users'::regclass order by 1")).rows;
      const all = (await db.query("select tablename t from pg_tables where schemaname = 'public' order by 1")).rows.map((x) => x.t);
      expect(tables.map((x) => x.t)).toEqual(all.filter((t) => t !== "families" && (kind.startsWith("live") || !["loans", "sip"].includes(t)))); // a family is nobody's own, and goes with its last member
      if (kind.startsWith("live")) for (const who of [A, B]) await db.query("insert into loans (user_id, name) values ($1, 'Old loan')", [who]).then(() => db.query("insert into sip (user_id, name) values ($1, 'Old plan')", [who]));
      for (const table of ["settings", "budgets"]) await db.query(`insert into ${table} (id) values ($1) on conflict do nothing`, [A]);
      await db.query("insert into networth (user_id) values ($1)", [A]);
      await as(db, A, (tx) => tx.query("select family_create('Ours', 'Asha', 0)"));
      const count = async (who) => Promise.all(tables.map(async ({ t, o }) => (await db.query(`select count(*)::int n from ${t} where ${o} = $1`, [who])).rows[0].n));
      const others = await count(B);
      expect((await count(A)).reduce((a, b) => a + b)).toBeGreaterThan(4);
      await expect(as(db, null, (tx) => tx.query("select delete_account()"))).rejects.toThrow(/permission denied/);
      await as(db, A, (tx) => tx.query("select delete_account()"));
      expect(await count(A)).toEqual(tables.map(() => 0));
      expect(await count(B)).toEqual(others);
      expect((await db.query("select count(*)::int n from families")).rows).toEqual([{ n: 0 }]);
      expect(others.filter((n) => n > 0).length).toBeGreaterThanOrEqual(10);
      expect((await db.query("select email from auth.users")).rows).toEqual([{ email: "b@example.test" }]);
      // A device that is still signed in cannot save anything for the account that is gone.
      await expect(as(db, A, (tx) => tx.query("insert into networth (user_id) values ($1)", [A]))).rejects.toThrow(/foreign key/);
    });
  });

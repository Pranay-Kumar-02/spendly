// A budget that several people share: who sees what, who may do what, and what happens when somebody leaves.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createBackend } from "../dev/backend/server.js";
import { familyMonth, shareIt, showCode } from "../src/lib/family.js";

const [A, B, C] = ["1", "2", "3"].map((n) => `${n.repeat(8)}-1111-4111-8111-111111111111`);
let backend;
let db;
beforeAll(async () => { backend = await createBackend(); db = backend.db; });
afterAll(() => backend.close());
beforeEach(async () => {
  await db.exec("delete from auth.users");
  for (const id of [A, B, C]) await db.query("insert into auth.users (id, email, password) values ($1, $2, '')", [id, `${id}@example.test`]);
});
const as = (user, sql, values = []) => db.transaction(async (tx) => {
  await tx.query("select set_config('request.jwt.claims', $1, true)", [user ? JSON.stringify({ sub: user }) : "{}"]);
  await tx.exec(`set local role ${user ? "authenticated" : "anon"}`);
  return (await tx.query(sql, values)).rows;
});
const call = async (user, name, ...args) => (await as(user, `select ${name}(${args.map((_, i) => `$${i + 1}`)}) as x`, args))[0].x;
const spend = async (user, amount, family = null, category = "Food", date = "2026-12-05") => (await as(user, "insert into expenses (user_id, amount, category, date, family_id) values ($1, $2, $3, $4, $5) returning id, family_id", [user, amount, category, date, family]))[0];
const list = (user) => call(user, "family_expenses", "2026-12-01", "2026-12-31");
async function together() {
  const { id } = await call(A, "family_create", " Home ", " Asha ", 30000);
  const { code } = await call(A, "family_invite");
  await call(B, "family_join", `${code.slice(0, 4)}-${code.slice(4, 8)} ${code.slice(8).toLowerCase()}`, "Ravi");
  return { id, code };
}

describe("a family budget", () => {
  it("is joined with a code, and every member sees the others by name only", async () => {
    const { id } = await together();
    const seen = await call(B, "my_family");
    expect(seen).toMatchObject({ id, name: "Home", budget: 30000, owner: false, code: null, members: [{ name: "Asha", owner: true, me: false }, { name: "Ravi", owner: false, me: true }] });
    expect(JSON.stringify(seen)).not.toMatch(new RegExp(`${A}|${B}|example`)); // neither account nor email
    expect((await call(A, "my_family")).code).toMatch(/^[0-9A-F]{12}$/);
    expect(await call(C, "my_family")).toBe(null);
  });
  it("shows only what was shared, and to members only", async () => {
    const { id } = await together();
    await spend(A, 100, id);
    await spend(A, 999);
    await spend(B, 40, id, "Transport");
    await spend(B, 7, id, "Food", "2026-11-30"); // another month
    for (const who of [A, B]) expect((await list(who)).map((r) => [r.amount, r.category])).toEqual([[40, "Transport"], [100, "Food"]]);
    expect(await list(C)).toEqual([]);
    // The usual way into the table still gives each person only their own rows.
    expect(await as(B, "select amount::int a from expenses order by 1")).toEqual([{ a: 7 }, { a: 40 }]);
    expect(await as(B, "update expenses set amount = 1 where user_id = $1 returning id", [A])).toEqual([]);
  });
  it("takes nothing from somebody who is no member", async () => {
    const { id } = await together();
    const row = await spend(C, 5000, id);
    expect(row.family_id).toBe(null);
    await as(C, "update expenses set family_id = $1", [id]);
    expect(await list(A)).toEqual([]);
    expect((await spend(C, 1, "99999999-1111-4111-8111-111111111111")).family_id).toBe(null); // one that never was
  });
  it("keeps its tables closed, and its functions from people who are not signed in", async () => {
    await together();
    for (const sql of ["select * from families", "select * from family_members", "update family_members set owner = true", "delete from families"]) await expect(as(B, sql)).rejects.toThrow(/permission denied/);
    for (const sql of ["my_family()", "family_invite()", "family_join('x', 'y')", "family_create('x', 'y', 0)", "family_leave()", "family_share('{}')", "family_change('x', 0)", "family_expenses('2026-01-01', '2026-12-31')"]) await expect(as(null, `select ${sql}`)).rejects.toThrow(/permission denied/);
  });
  it("lets only the owner invite, change it and take somebody out", async () => {
    await together();
    const [asha, ravi] = (await call(A, "my_family")).members;
    await expect(call(B, "family_invite")).rejects.toThrow(/only the owner/);
    await expect(call(B, "family_change", "Mine", 1)).rejects.toThrow(/only the owner/);
    await expect(call(B, "family_leave", asha.id)).rejects.toThrow(/only the owner/);
    expect(await call(A, "family_change", "Our home", 500)).toMatchObject({ name: "Our home", budget: 500 });
    expect((await call(A, "family_leave", ravi.id)).members).toHaveLength(1);
    expect(await call(B, "my_family")).toBe(null);
  });
  it("refuses a wrong, an old and a replaced code, a second family and a thirteenth member", async () => {
    const { code } = await together();
    expect(await call(C, "family_join", "000000000000", "Cara")).toBe(null);
    expect(await call(C, "family_join", "", "Cara")).toBe(null);
    await expect(call(B, "family_join", code, "Ravi")).rejects.toThrow(/already/);
    await expect(call(B, "family_create", "Second", "Ravi", 0)).rejects.toThrow(/already/);
    const next = (await call(A, "family_invite")).code;
    expect(await call(C, "family_join", code, "Cara")).toBe(null);
    await db.exec("update families set code_until = now() - interval '1 minute'");
    expect(await call(C, "family_join", next, "Cara")).toBe(null);
    expect((await call(A, "my_family")).code).toBe(null);
    const last = (await call(A, "family_invite")).code;
    for (let i = 0; i < 10; i++) await db.query("with u as (insert into auth.users (email, password) values ($1, '') returning id) insert into family_members (user_id, family_id, name) select u.id, f.id, 'More' from u, families f", [`m${i}@example.test`]);
    expect(await call(C, "family_join", last, "Cara")).toBe(null);
  });
  it("gives a person who leaves their entries back, and goes on with another owner", async () => {
    const { id } = await together();
    await spend(A, 100, id);
    await spend(B, 40, id);
    expect(await call(A, "family_leave")).toBe(null);
    expect(await as(A, "select amount::int a, family_id from expenses")).toEqual([{ a: 100, family_id: null }]);
    expect(await call(B, "my_family")).toMatchObject({ owner: true, members: [{ name: "Ravi", owner: true }] });
    expect((await list(B)).map((r) => r.amount)).toEqual([40]);
    await call(B, "family_leave");
    expect((await db.query("select count(*)::int n from families")).rows).toEqual([{ n: 0 }]);
    expect(await as(B, "select amount::int a, family_id from expenses")).toEqual([{ a: 40, family_id: null }]);
  });
  it("goes on when the owner's account is deleted", async () => {
    const { id } = await together();
    await spend(A, 100, id);
    await spend(B, 40, id);
    await as(A, "select delete_account()");
    expect(await call(B, "my_family")).toMatchObject({ owner: true, members: [{ name: "Ravi" }] });
    expect((await list(B)).map((r) => r.amount)).toEqual([40]);
  });
  it("remembers which categories each person always shares", async () => {
    await together();
    expect((await call(B, "family_share", ["Food", "Rent"])).categories).toEqual(["Food", "Rent"]);
    expect((await call(A, "my_family")).categories).toEqual([]);
  });
});

describe("the sums of a family", () => {
  const family = { id: "f", budget: 1000, categories: ["Food"], since: "2026-12-04", members: [{ id: "a", me: true, name: "Asha" }, { id: "b", name: "Ravi" }] };
  const own = [{ id: 1, amount: 100.1, category: "Food", date: "2026-12-05", family_id: "f" }, { id: 2, amount: 999, category: "Food", date: "2026-12-05", family_id: null }, { id: 3, amount: 5, category: "Food", date: "2026-11-05", family_id: "f" }];
  const others = [{ id: 4, member: "b", amount: 200.2, category: "Rent", date: "2026-12-06" }, { id: 1, member: "a", amount: 1, category: "Food", date: "2026-12-05" }, { id: 5, member: "gone", amount: 7, category: "Food", date: "2026-12-06" }];
  it("adds the others to one's own, which are always the newest known", () => {
    const x = familyMonth(family, others, own, "2026-12", "2026-12-22");
    expect(x).toMatchObject({ spent: 300.3, left: 699.7, days: 10, share: 69.97 });
    expect(x.rows.map((r) => r.id)).toEqual([4, 1]);
    expect(x.members.map((m) => [m.name, m.amount, Math.round(m.part)])).toEqual([["Asha", 100.1, 33], ["Ravi", 200.2, 67]]);
  });
  it("gives nothing for each day without a budget, over it, or in another month", () => {
    expect(familyMonth({ ...family, budget: 0 }, others, own, "2026-12", "2026-12-22")).toMatchObject({ left: null, share: null });
    expect(familyMonth({ ...family, budget: 100 }, others, own, "2026-12", "2026-12-22")).toMatchObject({ left: -200.3, share: null });
    expect(familyMonth(family, others, own, "2026-12", "2027-01-03")).toMatchObject({ days: 0, share: null });
  });
  it("shares by category only from the day the person joined", () => {
    const row = { category: "Food", date: "2026-12-04" };
    expect(shareIt(family, row).family_id).toBe("f");
    for (const values of [{ ...row, date: "2026-12-03" }, { ...row, category: "Rent" }, { category: "Food" }]) expect(shareIt(family, values)).toBe(values);
    expect(shareIt(family, { ...row, family_id: null }).family_id).toBe(null);
    for (const none of [null, false]) expect(shareIt(none, row)).toBe(row);
  });
  it("writes the code in parts", () => expect(showCode("0123456789AB")).toBe("0123-4567-89AB"));
});

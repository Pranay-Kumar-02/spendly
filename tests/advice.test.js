import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createBackend } from "../dev/backend/server.js";
import { answer, tips } from "../src/lib/advice.js";

describe("the health check on the server", () => {
  let backend, health;
  beforeAll(async () => {
    backend = await createBackend();
    vi.stubEnv("SUPABASE_URL", await backend.listen());
    vi.resetModules();
    health = (await import("../api/health.js")).GET;
  });
  afterAll(async () => { vi.unstubAllEnvs(); await backend.close(); });
  it("reports the real state of the database", async () => {
    expect(await (await health()).json()).toEqual({ database: true });
    backend.setDown(true);
    expect(await (await health()).json()).toEqual({ database: false });
    backend.setDown(false);
  });
});

describe("advice on the device", () => {
  const today = "2026-12-25";
  const none = { expenses: [], income: [], goals: [], bills: [], creditcards: [], subscriptions: [], emergency: [] };
  it("says nothing when there is nothing to say", () => {
    expect(tips({ rows: none, budget: { total: 0 }, today })).toEqual([]);
    expect(answer("what is love", { rows: none, budget: { total: 0 }, today })).toBeNull();
  });
  it("uses the person's own figures", () => {
    const rows = { ...none, income: [{ date: today, amount: 1000 }], expenses: [{ date: "2026-12-02", amount: 1200, category: "Food", description: "private note" }, { date: "2026-11-02", amount: 100, category: "Food" }] };
    const data = { rows, budget: { total: 900 }, today };
    expect(tips(data).map((t) => [t.id, t.values.amount])).toEqual([["over", "₹300"], ["more", "₹200"], ["jump", "₹1,100"]]);
    expect(answer("Where did most of my money go?", data).values).toMatchObject({ category: "Food", percent: 100 });
  });
});

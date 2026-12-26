import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { afterAll, afterEach, beforeAll, expect, it, vi } from "vitest";
import { newer } from "../src/lib/version.js";

it("knows which version is newer", () => {
  expect(newer("2.0.1", "2.0.0")).toBe(true);
  expect(newer("2.10.0", "2.9.9")).toBe(true);
  expect(newer("3.0.0", "2.9.9")).toBe(true);
  expect(newer("2.0.0", "2.0.0")).toBe(false);
  expect(newer("1.9.9", "2.0.0")).toBe(false);
});
it("describes the version it carries", () => {
  const { version } = JSON.parse(readFileSync("package.json", "utf8"));
  expect(readFileSync("CHANGELOG.md", "utf8").split(/\r?\n/)).toContain(`## ${version}`);
});

let site, base, answer, GET;
beforeAll(async () => {
  site = createServer((_, res) => answer(res));
  await new Promise((done) => site.listen(0, "127.0.0.1", done));
  base = `http://127.0.0.1:${site.address().port}/releases`;
  vi.stubEnv("RELEASES_URL", base);
  ({ GET } = await import("../api/android.js"));
});
afterEach(() => { answer = undefined; });
afterAll(() => { vi.unstubAllEnvs(); site.close(); });
const forwards = (to) => { answer = (res) => res.writeHead(302, { location: to }).end(); };
it("finds the newest published Android app", async () => {
  forwards(`${base}/tag/v2.3.4`);
  const reply = await GET();
  expect(await reply.json()).toEqual({ version: "2.3.4", file: `${base}/download/v2.3.4/spendly.apk` });
  expect(reply.headers.get("access-control-allow-origin")).toBe("*");
});
it("offers nothing when nothing is published, the name is odd, or GitHub is down", async () => {
  forwards(base);
  expect(await (await GET()).json()).toEqual({ version: null, file: null });
  forwards(`${base}/tag/v2.0.0-beta`);
  expect(await (await GET()).json()).toEqual({ version: null, file: null });
  answer = (res) => res.writeHead(503).end();
  const reply = await GET();
  expect(await reply.json()).toEqual({ version: null, file: null });
  expect(reply.headers.get("cache-control")).toContain("s-maxage=60");
});

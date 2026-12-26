// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const phone = vi.hoisted(() => ({ app: true }));
vi.mock("../src/worker.js", () => ({ isApp: () => phone.app }));
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let root;
const kept = {};
async function show(version) {
  vi.resetModules();
  vi.stubGlobal("__VERSION__", "2.0.0");
  vi.stubGlobal("localStorage", { getItem: (k) => kept[k] ?? null, setItem: (k, v) => { kept[k] = v; } });
  vi.stubGlobal("fetch", vi.fn(async () => Response.json({ version, file: version && `https://example.test/v${version}/spendly.apk` })));
  const { NewVersion } = await import("../src/ui/NewVersion.jsx");
  root = createRoot(document.body.appendChild(document.createElement("div")));
  await act(async () => { root.render(<NewVersion />); });
  return document.body;
}
beforeEach(() => { phone.app = true; delete kept["spendly-later"]; document.body.innerHTML = ""; });
afterEach(async () => { await act(async () => root.unmount()); vi.unstubAllGlobals(); });

it("tells the installed app about a newer version, until it is put off", async () => {
  const page = await show("2.1.0");
  expect(page.textContent).toContain("Version 2.1.0 of Spendly is ready");
  expect(page.querySelector("a").href).toBe("https://example.test/v2.1.0/spendly.apk");
  await act(async () => { page.querySelector("button").click(); });
  expect(page.textContent).toBe("");
  expect(kept["spendly-later"]).toBe("2.1.0");
});
it("speaks up again for the version after that", async () => {
  kept["spendly-later"] = "2.1.0";
  expect((await show("2.1.0")).textContent).toBe("");
  await act(async () => root.unmount());
  expect((await show("2.2.0")).textContent).toContain("2.2.0");
});
it.each([["the same version", "2.0.0"], ["an older one", "1.9.0"], ["none", null]])("says nothing about %s", async (_, version) => {
  expect((await show(version)).textContent).toBe("");
});
it("never asks on the website, which updates itself", async () => {
  phone.app = false;
  expect((await show("9.0.0")).textContent).toBe("");
  expect(fetch).not.toHaveBeenCalled();
});

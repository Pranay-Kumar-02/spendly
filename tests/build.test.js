import { existsSync, readFileSync, readdirSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { coverage, usedTexts } from "../dev/texts.js";

// The first version published its AI key inside the website. This looks at the files that would be published.
describe.skipIf(!existsSync("dist/index.html"))("the built site", () => {
  const files = () => readdirSync("dist", { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => `${f.parentPath}/${f.name}`);
  it("holds no secret key", () => {
    for (const f of files().filter((x) => /\.(js|html|css|json|webmanifest)$/.test(x))) {
      const text = readFileSync(f, "utf8");
      expect(text.match(/sk-[a-z]+-[\w-]{16}|sb_secret_[\w-]{16}|AI_API_KEY/)?.[0], f).toBeUndefined();
      for (const [, part] of text.matchAll(/eyJ[\w-]+\.(eyJ[\w-]+)\.[\w-]+/g)) expect(JSON.parse(Buffer.from(part, "base64url")).role, f).toBe("anon");
    }
  });
  it("starts with less than 200 KB of code", () => {
    const html = readFileSync("dist/index.html", "utf8");
    const first = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+\.js)"/g)].map((x) => gzipSync(readFileSync(`dist${x[1]}`)).length);
    expect(first.reduce((a, b) => a + b, 0)).toBeLessThan(200_000);
  });
  it("lists only files that exist for offline use", () => {
    const list = JSON.parse(readFileSync("dist/sw.js", "utf8").match(/const FILES = (\[.*?\]);/)[1]);
    expect(list).toContain("/");
    expect(list).toContain("/developer-files/card.webp"); // the picture on the sign-in page
    expect(list.some((x) => /\/model-.*\.js$/.test(x))).toBe(true); // sorting entries works offline
    for (const f of list.filter((x) => x !== "/")) expect(existsSync(`dist${f}`), f).toBe(true);
  });
});
it("has every text in every language, each in its own letters", () => {
  const LETTERS = { hi: "Devanagari", mr: "Devanagari", te: "Telugu", ta: "Tamil", kn: "Kannada", ml: "Malayalam", bn: "Bengali", gu: "Gujarati", pa: "Gurmukhi", ar: "Arabic", fr: "Latin", es: "Latin", de: "Latin" };
  expect(readdirSync("src/i18n/texts").map((f) => f.replace(".json", "")).sort()).toEqual(Object.keys(LETTERS).sort());
  for (const [code, script] of Object.entries(LETTERS)) {
    const texts = JSON.parse(readFileSync(`src/i18n/texts/${code}.json`, "utf8"));
    expect(usedTexts().filter((x) => !texts[x]), code).toEqual([]);
    const foreign = new RegExp(`[^\\p{Script=${script}}\\p{Script=Latin}\\p{Script=Common}\\p{Script=Inherited}]`, "u");
    expect(Object.values(texts).filter((x) => foreign.test(x)), code).toEqual([]);
    for (const [text, other] of Object.entries(texts)) expect((other.match(/\d+/g) || []).sort(), `${code}: ${text}`).toEqual((text.match(/\d+/g) || []).sort());
  }
});
it("says honestly how much of each language is translated", () => {
  expect(JSON.parse(readFileSync("src/i18n/coverage.json", "utf8"))).toEqual(coverage());
  const used = new Set(usedTexts());
  for (const f of readdirSync("src/i18n/texts")) for (const [text, other] of Object.entries(JSON.parse(readFileSync(`src/i18n/texts/${f}`, "utf8")))) {
    expect(used.has(text), `${f}: ${text}`).toBe(true);
    expect([...other.matchAll(/\{\w+\}/g)].map(String).sort(), `${f}: ${text}`).toEqual([...text.matchAll(/\{\w+\}/g)].map(String).sort());
  }
});

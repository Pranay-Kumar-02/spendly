import { afterAll, expect, it } from "vitest";
import { showDay } from "../src/lib/dates.js";
import { deviceLanguage, setLanguage, t } from "../src/i18n/index.js";

globalThis.document ??= { documentElement: {} };
afterAll(() => setLanguage("en"));
const bare = (text) => text.replace(/[\u2066\u2069]/g, "");

it("starts in the language of the device", () => {
  expect(["ta-IN", "ar", "es-US", "pt-BR"].map((x) => deviceLanguage([x]))).toEqual(["ta", "ar", "es", "en"]);
});
it("keeps an amount and a date in one piece in Arabic", async () => {
  await setLanguage("ar");
  expect(document.documentElement).toMatchObject({ lang: "ar", dir: "rtl" });
  expect(t("{amount} spent", { amount: "₹1,250.50" })).toContain("\u2066₹1,250.50\u2069");
  expect(t("{percent}% used", { percent: 57 })).toContain("\u206657%\u2069");
  expect(t("Most banks offer CSV next to PDF when you download a statement. A date like 05/12/2026 is read as 5 December.")).toContain("\u206605/12/2026\u2069");
  expect(bare(t("NPS: 80CCD(1B)"))).toBe("NPS: 80CCD(1B)");
});
it("writes dates the same way in every browser", () => {
  const show = (locale) => [showDay("2026-12-06", locale), showDay("2026-12-06", locale, { day: "numeric", month: "short" }), showDay("2026-12-06", locale, { month: "long", year: "numeric" }), showDay("2026-12-06", locale, { weekday: "short" })];
  expect(show("pa-u-nu-latn")).toEqual(["6 ਦਸੰ 2026", "6 ਦਸੰ", "ਦਸੰਬਰ 2026", "ਐਤ"]);
  expect(show("te-u-nu-latn")).toEqual(["6 డిసెం 2026", "6 డిసెం", "డిసెంబర్ 2026", "ఆది"]);
  expect(show("kn-u-nu-latn")).toEqual(["6 ಡಿಸೆಂ 2026", "6 ಡಿಸೆಂ", "ಡಿಸೆಂಬರ್ 2026", "ಭಾನು"]);
});
it("leaves other languages alone", async () => {
  await setLanguage("de");
  expect(document.documentElement).toMatchObject({ lang: "de", dir: "ltr" });
  expect(t("{amount} spent", { amount: "₹1,250.50" })).toBe("₹1,250.50 ausgegeben");
});

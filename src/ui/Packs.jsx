import { useState } from "react";
import { rupees, parseAmount } from "../lib/money.js";
import { UNITS, comparePacks } from "../lib/packs.js";
import { m, useT } from "../i18n/index.js";
import { Section } from "./Page.jsx";

const NAMES = { g: m("g"), kg: m("kg"), ml: m("ml"), l: m("l"), pieces: m("pieces") };
const EACH = { kg: m("{amount} for a kilogram"), l: m("{amount} for a litre"), pieces: m("{amount} for each") };
const EMPTY = { price: "", size: "", unit: "g" };

/** Two or three packs side by side: which one costs less for the same amount. */
export function Packs() {
  const t = useT();
  const [packs, setPacks] = useState([EMPTY, { ...EMPTY, unit: "kg" }]);
  const result = comparePacks(packs.map((p) => ({ price: parseAmount(p.price), size: parseAmount(p.size), unit: p.unit })));
  const change = (at, value) => setPacks(packs.map((p, i) => (i === at ? { ...p, ...value } : p)));
  return (
    <Section icon="⚖️" title={t("Which pack is cheaper?")}>
      <div className="packs">{packs.map((p, i) => {
        const name = t("Pack {number}", { number: i + 1 });
        const best = result?.best === i;
        return (
          <div key={i} role="group" aria-label={name} className={best ? "best" : undefined}>
            <strong>{name}{best && <span aria-hidden="true"> 🏆</span>}</strong>
            <div className="with-unit"><span aria-hidden="true">₹</span><input className="input num" inputMode="decimal" autoComplete="off" maxLength={12} aria-label={t("Price")} placeholder={t("Price")} value={p.price} onChange={(e) => change(i, { price: e.target.value })} /></div>
            <div className="size"><input className="input num" inputMode="decimal" autoComplete="off" maxLength={9} aria-label={t("How much")} placeholder={t("How much")} value={p.size} onChange={(e) => change(i, { size: e.target.value })} /><select className="input" aria-label={t("Unit")} value={p.unit} onChange={(e) => change(i, { unit: e.target.value })}>{Object.keys(UNITS).map((u) => <option key={u} value={u}>{t(NAMES[u])}</option>)}</select></div>
            {result?.each?.[i] && <small className="soft">{t(EACH[result.of], { amount: rupees(result.each[i]) })}</small>}
          </div>
        );
      })}</div>
      <p aria-live="polite" className={result?.mixed ? "warn small" : result ? "good" : "soft small"} style={{ marginTop: 12 }}>{!result ? t("Enter the price and the amount of two packs.") : result.mixed ? t("Weight, volume and pieces cannot be compared with each other.") : result.best === null ? t("They cost the same.") : t("Pack {number} is {percent}% cheaper.", { number: result.best + 1, percent: result.less })}</p>
      {packs.length < 3 && <div className="row-actions"><button type="button" className="button" onClick={() => setPacks([...packs, { ...EMPTY, unit: packs[1].unit }])}>{t("Add a third pack")}</button></div>}
    </Section>
  );
}

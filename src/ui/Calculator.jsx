import { useId, useState } from "react";
import { parseAmount } from "../lib/money.js";
import { useT } from "../i18n/index.js";

/** Inputs that calculate while typing. `read` returns the numbers, or null when one is not usable. */
export function useInputs(start) {
  const [values, setValues] = useState(start);
  const number = (name, { zero = false, max = Infinity } = {}) => { const v = parseAmount(values[name], { zero }); return v === null || v > max ? null : v; };
  return { values, set: (name, value) => setValues((v) => ({ ...v, [name]: value })), number };
}
export function NumberField({ inputs, name, label, unit, bad, range }) {
  const t = useT();
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className={unit === "₹" ? "with-unit" : "with-end"}>{unit && <span aria-hidden="true">{unit}</span>}<input id={id} className="input num" inputMode="decimal" autoComplete="off" maxLength={18} value={inputs.values[name]} onChange={(e) => inputs.set(name, e.target.value)} aria-invalid={bad || undefined} aria-describedby={bad ? `${id}-e` : undefined} /></div>
      {range && <input type="range" aria-label={label} min={range[0]} max={range[1]} step={range[2]} value={Math.min(Math.max(Number(String(inputs.values[name]).replace(/,/g, "")) || 0, range[0]), range[1])} onChange={(e) => inputs.set(name, e.target.value)} />}
      {bad && <p className="error" id={`${id}-e`}>{typeof bad === "string" ? bad : t("Enter an amount, like 250 or 1,250.50")}</p>}
    </div>
  );
}

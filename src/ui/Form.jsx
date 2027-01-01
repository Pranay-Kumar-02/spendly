// One form for every kind of entry: it checks the values, shows what is wrong next to the field, and
// stays open with the typed values when the server refuses.
import { useId, useRef, useState } from "react";
import { IDEAS, LONGEST, tidyName } from "../lib/categories.js";
import { parseAmount } from "../lib/money.js";
import { useT } from "../i18n/index.js";
import { Dialog } from "./Dialog.jsx";
import { Emoji, emojiOf } from "./emoji.jsx";
import { say } from "./say.js";

export function readField(field, raw) {
  const text = typeof raw === "string" && field.type !== "secret" ? raw.trim() : raw;
  if (field.type === "money" || field.type === "number") {
    if (text === "" && !field.required) return { value: field.zero ? 0 : null };
    const value = parseAmount(text, { zero: field.zero });
    return value === null ? { error: field.type } : { value };
  }
  if (!text) return field.required ? { error: field.type === "date" ? "date" : "text" } : { value: field.type === "date" ? null : "" };
  if (field.type === "date" && !/^(19|20)\d{2}-\d{2}-\d{2}$/.test(text)) return { error: "date" };
  return { value: text };
}

const NEW = "+"; // no category begins with it
/** A category from the list, or a new one that is typed or picked from a few ideas. */
function Category({ shared, field, value, onChange }) {
  const t = useT();
  const [fresh, setFresh] = useState(Boolean(field.fresh));
  const list = value && !fresh && !field.options.includes(value) ? [...field.options, value] : field.options;
  const typed = { value: IDEAS.includes(value) ? t(value) : value ?? "", onChange: shared.onChange, className: "input", maxLength: LONGEST, autoComplete: "off", autoFocus: true };
  return (
    <>
      {!field.fresh && <select {...shared} aria-invalid={fresh ? undefined : shared["aria-invalid"]} className="input" value={fresh ? NEW : value} onChange={(e) => { const own = e.target.value === NEW; setFresh(own); onChange(own ? "" : e.target.value); }}>
        {list.map((o) => <option key={o} value={o}>{emojiOf(o)} {t(o)}</option>)}<option value={NEW}>➕ {t("New category…")}</option></select>}
      {fresh && <><input {...shared} {...typed} {...(!field.fresh && { id: undefined, "aria-label": t("Name of the new one") })} placeholder={t("Name of the new one")} />
        <div className="choices">{IDEAS.filter((x) => !field.options.includes(x)).map((x) => <button key={x} type="button" aria-pressed={value === x} onClick={() => { onChange(x); if (!field.fresh) { setFresh(false); document.getElementById(shared.id)?.focus(); } }}><Emoji>{emojiOf(x)}</Emoji>&nbsp;{t(x)}</button>)}</div></>}
    </>
  );
}

export function Field({ field, value, error, onChange }) {
  const t = useT();
  const id = useId();
  const shared = {
    id, name: field.name, value: value ?? "", onChange: (e) => onChange(e.target.value),
    "aria-invalid": Boolean(error) || undefined, "aria-describedby": error ? `${id}-e` : field.hint ? `${id}-h` : undefined,
  };
  if (field.type === "choice")
    return (
      <fieldset className="choices" aria-describedby={error ? `${id}-e` : undefined}>
        <legend className="sr">{t(field.label)}</legend>
        {field.options.map((o) => (
          <label key={o}><input type="radio" name={id} value={o} checked={value === o} onChange={() => onChange(o)} />{t(o)}</label>
        ))}
      </fieldset>
    );
  return (
    <div className="field">
      <label htmlFor={id}>{t(field.label)}{!field.required && field.optional !== false && <span className="soft"> ({t("optional")})</span>}</label>
      {field.type === "money" ? (
        <div className="with-unit"><span aria-hidden="true">₹</span><input {...shared} className={`input num ${field.big ? "amount" : ""}`} inputMode="decimal" autoComplete="off" autoFocus={field.focus} maxLength={20} /></div>
      ) : field.type === "number" ? (
        <input {...shared} className="input num" inputMode="decimal" autoComplete="off" maxLength={12} />
      ) : field.type === "select" ? (
        <select {...shared} className="input">{field.options.map((o) => <option key={o} value={o}>{field.names ? field.names[o] : <>{field.icons && `${emojiOf(o)} `}{t(o)}</>}</option>)}</select>
      ) : field.type === "category" ? (
        <Category shared={shared} field={field} value={value} onChange={onChange} />
      ) : field.type === "date" ? (
        <input {...shared} type="date" className="input" min="1970-01-01" max="2099-12-31" />
      ) : field.type === "secret" ? (
        <input {...shared} type={field.complete === "email" ? "email" : "password"} className="input" autoComplete={field.complete} inputMode={field.mode} maxLength={field.max} autoFocus={field.focus} />
      ) : (
        <input {...shared} className="input" maxLength={field.max || 200} autoComplete="off" autoFocus={field.focus} list={field.suggest ? `${id}-l` : undefined} />
      )}
      {field.suggest && <datalist id={`${id}-l`}>{field.suggest.map((o) => <option key={o} value={o} />)}</datalist>}
      {error ? <p className="error" id={`${id}-e`}>{error === "money" ? t("Enter an amount, like 250 or 1,250.50") : error === "number" ? t("Enter a number, like 12 or 2.5") : error === "date" ? t("Choose a date") : error === "text" ? t("Fill this in") : t(error)}</p>
        : field.hint && <p className="hint" id={`${id}-h`}>{t(field.hint)}</p>}
    </div>
  );
}

export function Form({ fields, start = {}, submit, leave, danger, waiting = danger, intro, className = "", onSave, onClose, children }) {
  const t = useT();
  const [typed, setValues] = useState(() => Object.fromEntries(fields.map((f) => [f.name, start[f.name] ?? f.start ?? (f.from ? undefined : f.type === "select" || f.type === "choice" ? f.options[0] : "")])));
  // A field with `from` follows the others until the person changes it.
  const values = Object.fromEntries(fields.map((f) => [f.name, typed[f.name] ?? f.from?.(typed)]));
  const [errors, setErrors] = useState({});
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  const form = useRef(null);

  const save = async (event) => {
    event.preventDefault();
    if (busy) return;
    const read = fields.map((f) => [f, readField(f, f.type === "category" ? tidyName(values[f.name], f.options, t) : values[f.name])]);
    const wrong = Object.fromEntries(read.filter(([, r]) => r.error).map(([f, r]) => [f.name, r.error]));
    const clean = Object.fromEntries(read.map(([f, r]) => [f.name, r.value]));
    for (const f of fields) if (!wrong[f.name] && f.check) { const e = f.check(clean[f.name], clean); if (e) wrong[f.name] = e; }
    setErrors(wrong);
    setProblem("");
    if (Object.keys(wrong).length) {
      requestAnimationFrame(() => form.current?.querySelector('[aria-invalid="true"]')?.focus());
      return;
    }
    setBusy(true);
    try { await onSave(clean); } catch (error) { setProblem(say(error)); setBusy(false); return; }
    setBusy(false);
  };
  return (
    <form className={`form ${className}`} ref={form} onSubmit={save} noValidate>
      {intro && <p>{intro}</p>}
      {fields.map((f) => <Field key={f.name} field={f} value={values[f.name]} error={errors[f.name]} onChange={(v) => { setValues({ ...typed, [f.name]: v }); if (errors[f.name]) setErrors({ ...errors, [f.name]: undefined }); }} />)}
      {typeof children === "function" ? children(values) : children}
      {problem && <p className="form-error" role="alert">{problem}</p>}
      <div className="ends">
        {onClose && <button type="button" className="button quiet" onClick={onClose}>{leave || t("Cancel")}</button>}
        <button type="submit" className={`button ${danger ? "danger" : "main-action"}`} disabled={busy}>{busy ? (waiting ? t("One moment…") : t("Saving…")) : submit}</button>
      </div>
    </form>
  );
}
export const FormDialog = ({ title, onClose, onSave, ...rest }) => (
  <Dialog title={title} onClose={onClose}><Form {...rest} onClose={onClose} onSave={async (v) => { await onSave(v); onClose(); }} /></Dialog>
);

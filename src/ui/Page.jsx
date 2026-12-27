import { useEffect } from "react";
import { flushSync } from "react-dom";
import { Link } from "react-router-dom";
import { actions as store, useData } from "../data/index.js";
import { applyLook, isLive, savedLook, useLook } from "../look.js";
import { useT } from "../i18n/index.js";
import { AlertsButton } from "./Alerts.jsx";
import { Emoji, Tile } from "./emoji.jsx";
import { reveal } from "./motion.js";

export const Logo = ({ to = "/" }) => (to ? <Link to={to} className="logo">Spend<span>ly</span></Link> : <div className="logo">Spend<span>ly</span></div>);

/** The bar at the top: the name, the page, light or dark, and the alerts. */
export function Navbar({ title, as: Title = "h1" }) {
  const t = useT();
  const look = useLook();
  const inside = useData((s) => s.status === "ready");
  const dark = look.mode === "dark";
  const turn = (event) => {
    const { left, top, width, height } = event.currentTarget.getBoundingClientRect();
    const change = { mode: dark ? "light" : "dark" };
    reveal(() => flushSync(() => applyLook(change)), left + width / 2, top + height / 2);
    if (inside) store.saveSettings(savedLook({ ...look, ...change })).catch(() => {}); // the device keeps it anyway
  };
  return (
    <header className="navbar">
      <div><Logo />{title && <Title tabIndex={-1}>{title}</Title>}</div>
      <div className="round-buttons">
        {!isLive(look.accent) && <button type="button" className="round" onClick={turn} aria-pressed={dark} aria-label={t("Dark mode")}><Emoji>{dark ? "☀️" : "🌙"}</Emoji></button>}
        {inside && <AlertsButton />}
      </div>
    </header>
  );
}
/** `hero` is the coloured card, `actions` the wide buttons under it. Home brings its own h1. */
export function Page({ title, name = title, note, hero, actions, children }) {
  useEffect(() => { document.title = name ? `${name} | Spendly` : "Spendly"; }, [name]);
  return (
    <>
      <Navbar title={title} />
      <div className="page">
        {note && <p className="note">{note}</p>}
        {hero}
        {actions && <div className="actions">{actions}</div>}
        {children}
      </div>
    </>
  );
}
export const Hero = ({ label, value, children, className = "" }) => <section className={`today ${className}`}><h2>{label}</h2><span className="big num">{value}</span>{children}</section>;
export const Section = ({ title, icon, side, children }) => (
  <section className="section"><header><h2>{icon && <><Emoji>{icon}</Emoji> </>}{title}</h2>{side}</header>{children}</section>
);
export const Empty = ({ icon, title, children, action }) => <div className="empty">{icon && <i aria-hidden="true">{icon}</i>}<strong>{title}</strong>{children}{action && <div>{action}</div>}</div>;
/** Small coloured cards. The third value of an item is its colour. */
export const Switch = ({ icon, label, hint, on, off, onChange }) => <label className="switch"><Tile>{icon}</Tile><span>{label}{hint && <small>{hint}</small>}</span><input type="checkbox" role="switch" checked={on} disabled={off} onChange={(e) => onChange(e)} /></label>;
export const Figures = ({ items, className = "" }) => (
  <dl className={`figures ${className}`}>{items.filter(Boolean).map(([label, value, tone]) => <div key={label} className={tone || undefined}><dt>{label}</dt><dd className="num">{value}</dd></div>)}</dl>
);
export function Meter({ value, label, plain }) {
  const width = Math.min(Math.max(value || 0, 0), 100);
  return <div className={`meter ${plain ? (value >= 100 ? "full" : "") : value > 100 ? "over" : value >= 80 ? "near" : ""}`} role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(width)} aria-valuetext={`${Math.round(value || 0)}%`}><i style={{ width: `${width}%` }} /></div>;
}
export const Segment = ({ options, value, onChange, label, className = "segment" }) => (
  <div className={className} role="tablist" aria-label={label}>
    {options.map(([id, text, tone], i) => (
      <button key={id} type="button" role="tab" className={tone} aria-selected={value === id} tabIndex={value === id ? 0 : -1} onClick={() => onChange(id)}
        onKeyDown={(e) => {
          const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
          if (!step) return;
          const next = (i + step + options.length) % options.length;
          onChange(options[next][0]);
          e.currentTarget.parentElement.children[next].focus();
        }}>{text}</button>
    ))}
  </div>
);
/** The two small buttons at the end of a row. */
export function Tools({ name, onEdit, onDelete }) {
  const t = useT();
  return (
    <span className="tools">
      {onEdit && <button type="button" className="icon-button" onClick={onEdit} aria-label={t("Change {name}", { name })}><Emoji>✏️</Emoji></button>}
      <button type="button" className="icon-button delete" onClick={onDelete} aria-label={t("Delete {name}", { name })}><Emoji>🗑️</Emoji></button>
    </span>
  );
}

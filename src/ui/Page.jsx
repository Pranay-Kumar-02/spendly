import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useT } from "../i18n/index.js";
import { Icon } from "./icons.jsx";

export function Page({ title, note, actions, narrow, back = true, children }) {
  const t = useT();
  const go = useNavigate();
  useEffect(() => { document.title = title === "Spendly" ? title : `${title} | Spendly`; }, [title]);
  return (
    <div className={`page ${narrow ? "narrow" : ""}`}>
      <header className="top">
        <div>
          <div className="title">
            {back && <button type="button" className="icon-button back" onClick={() => (window.history.state?.idx > 0 ? go(-1) : go("/more"))} aria-label={t("Back")}><Icon name="back" /></button>}
            <h1 tabIndex={-1}>{title}</h1>
          </div>
          {note && <p>{note}</p>}
        </div>
        {actions && <div className="actions">{actions}</div>}
      </header>
      {children}
    </div>
  );
}
export const Section = ({ title, side, children }) => (
  <section className="section"><header><h2>{title}</h2>{side}</header>{children}</section>
);
export const Empty = ({ title, children, action }) => <div className="empty"><strong>{title}</strong>{children}{action && <div>{action}</div>}</div>;
export const Figures = ({ items }) => (
  <dl className="figures">{items.filter(Boolean).map(([label, value, tone]) => <div key={label}><dt>{label}</dt><dd className={`num ${tone || ""}`}>{value}</dd></div>)}</dl>
);
export function Meter({ value, label, plain }) {
  const width = Math.min(Math.max(value || 0, 0), 100);
  return <div className={`meter ${plain ? "" : value > 100 ? "over" : value >= 80 ? "near" : ""}`} role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(width)} aria-valuetext={`${Math.round(value || 0)}%`}><i style={{ width: `${width}%` }} /></div>;
}
export const Segment = ({ options, value, onChange, label }) => (
  <div className="segment" role="tablist" aria-label={label}>
    {options.map(([id, text], i) => (
      <button key={id} type="button" role="tab" aria-selected={value === id} tabIndex={value === id ? 0 : -1} onClick={() => onChange(id)}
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

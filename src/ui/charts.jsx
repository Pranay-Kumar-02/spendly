// Small charts drawn as SVG at the width they are shown, each with its figures as a table.
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { showDay } from "../lib/dates.js";
import { rupees, shortRupees } from "../lib/money.js";
import { useT } from "../i18n/index.js";
import { RING, emojiOf } from "./emoji.jsx";
import { grow } from "./motion.js";

let lastWidth = 640;
/** The browser tells the width once it has laid the page out, before it paints, so nothing is laid out twice. */
function useWidth() {
  const node = useRef(null);
  const [width, setWidth] = useState(lastWidth);
  useLayoutEffect(() => {
    const watch = new ResizeObserver(([{ contentRect }]) => { lastWidth = Math.max(260, Math.round(contentRect.width) || 640); flushSync(() => setWidth(lastWidth)); });
    watch.observe(node.current);
    return () => watch.disconnect();
  }, []);
  return [node, width];
}
/** Round steps that cover the values. */
export function ticks(low, high) {
  if (low === high) high = low + 1;
  const raw = (high - low) / 4;
  const size = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((s) => s * size).find((s) => s >= raw * 0.999);
  const list = [];
  for (let v = Math.floor(low / step) * step; v < high + step * 0.999; v += step) list.push(Math.round(v * 100) / 100);
  return list;
}
const Table = ({ rows, series, t, head }) => (
  <details className="data"><summary>{t("Show as a table")}</summary>
    <div className="table-wrap"><table><thead><tr><th>{head}</th>{series.map((s) => <th key={s.key} className="num">{s.name}</th>)}</tr></thead>
      <tbody>{rows.map((r, i) => <tr key={i}><td>{r.long || r.label}</td>{series.map((s) => <td key={s.key} className="num">{rupees(r[s.key])}</td>)}</tr>)}</tbody></table></div>
  </details>
);
const LEFT = 52;
const HEIGHT = 280;
const BOTTOM = 26;

function Frame({ rows, series, head, label, draw, low, high }) {
  const t = useT();
  const [node, width] = useWidth();
  const [at, setAt] = useState(null);
  const marks = ticks(low, high);
  const [min, max] = [marks[0], marks.at(-1)];
  const y = (v) => 8 + (1 - (v - min) / (max - min)) * (HEIGHT - BOTTOM - 8);
  const slot = (width - LEFT) / rows.length;
  const every = Math.ceil(44 / slot);
  const pick = (e) => {
    const x = e.clientX - e.currentTarget.getBoundingClientRect().left - LEFT;
    setAt(x < 0 ? null : Math.min(Math.floor(x / slot), rows.length - 1));
  };
  const row = at === null ? null : rows[at];
  const middle = LEFT + slot * ((at ?? 0) + 0.5);
  return (
    <figure className="chart">
      <div ref={node} style={{ position: "relative" }}>
        <svg className="plot" viewBox={`0 0 ${width} ${HEIGHT}`} height={HEIGHT} role="img" aria-label={label} tabIndex={0} direction="ltr"
          onPointerMove={pick} onPointerDown={pick} onPointerLeave={() => setAt(null)} onBlur={() => setAt(null)}
          onKeyDown={(e) => { const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (step) { e.preventDefault(); setAt(Math.min(Math.max((at ?? (step > 0 ? -1 : rows.length)) + step, 0), rows.length - 1)); } }}>
          <defs><linearGradient id="spent" x1="0" y1="0" x2="0" y2="1"><stop stopColor="var(--from)" /><stop offset="1" stopColor="var(--to)" /></linearGradient></defs>
          {marks.map((v) => <g key={v}><line x1={LEFT} x2={width} y1={y(v)} y2={y(v)} className={v === 0 ? "base" : "grid"} /><text x={LEFT - 8} y={y(v) + 4} textAnchor="end">{shortRupees(v)}</text></g>)}
          {row && <rect x={middle - slot / 2} y={8} width={slot} height={HEIGHT - BOTTOM - 8} fill="var(--raised)" opacity="0.7" />}
          {draw({ y, slot, at, left: LEFT, width })}
          {rows.map((r, i) => i % every === 0 && <text key={i} x={LEFT + slot * (i + 0.5)} y={HEIGHT - 6} textAnchor="middle">{r.label}</text>)}
        </svg>
        {row && <div className="tip" style={middle > width / 2 ? { right: width - middle + slot / 2 + 6 } : { left: middle + slot / 2 + 6 }}><b>{row.long || row.label}</b>{series.map((s) => <div key={s.key} className="num">{series.length > 1 && <i style={{ display: "inline-block", width: 9, height: 9, borderRadius: 2, marginInlineEnd: 6, background: s.color }} />}{series.length > 1 && `${s.name} `}{rupees(row[s.key])}</div>)}</div>}
      </div>
      {series.length > 1 && <div className="legend">{series.map((s) => <span key={s.key}><i style={{ background: s.color === "var(--out)" ? "var(--gradient)" : s.color }} />{s.name}</span>)}</div>}
      <Table rows={rows} series={series} t={t} head={head} />
    </figure>
  );
}

export function Columns({ rows, series, head, label }) {
  const group = useRef(null);
  useEffect(() => grow(group.current?.querySelectorAll("path"), "scaleY"), []);
  const high = Math.max(0, ...rows.flatMap((r) => series.map((s) => r[s.key])));
  return <Frame {...{ rows, series, head, label }} low={0} high={high} draw={({ y, slot, left }) => {
    const each = Math.min((slot * 0.72) / series.length, 40);
    return <g ref={group}>{rows.map((r, i) => series.map((s, n) => {
      const [x, top, base] = [left + slot * (i + 0.5) + (n - series.length / 2) * each, y(r[s.key]), y(0)];
      const w = Math.max(each - 2, 2);
      const round = Math.min(6, w / 2, base - top);
      return r[s.key] > 0 && <path key={`${i}${s.key}`} fill={s.color === "var(--out)" ? "url(#spent)" : s.color} style={{ transformBox: "fill-box", transformOrigin: "bottom" }} d={`M${x},${base}V${top + round}q0,${-round} ${round},${-round}h${w - 2 * round}q${round},0 ${round},${round}V${base}z`} />;
    }))}</g>;
  }} />;
}
export function Line({ rows, series, head, label }) {
  const values = rows.flatMap((r) => series.map((s) => r[s.key]));
  return <Frame {...{ rows, series, head, label }} low={Math.min(0, ...values)} high={Math.max(0, ...values)} draw={({ y, slot, left, at }) => series.map((s) => (
    <g key={s.key}>
      {s.fill && <polygon fill={s.color} opacity="0.16" points={[`${left + slot * 0.5},${y(0)}`, ...rows.map((r, i) => `${left + slot * (i + 0.5)},${y(r[s.key])}`), `${left + slot * (rows.length - 0.5)},${y(0)}`].join(" ")} />}
      <polyline fill="none" stroke={s.color} strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" points={rows.map((r, i) => `${left + slot * (i + 0.5)},${y(r[s.key])}`).join(" ")} />
      {rows.length <= 12 && rows.map((r, i) => <circle key={i} cx={left + slot * (i + 0.5)} cy={y(r[s.key])} r="5" fill={s.color} stroke="var(--menu)" strokeWidth="2" />)}
      {(at !== null || rows.length === 1) && <circle cx={left + slot * ((at ?? 0) + 0.5)} cy={y(rows[at ?? 0][s.key])} r="5" fill={s.color} stroke="var(--menu)" strokeWidth="2" />}
    </g>
  ))} />;
}
/** The month's spending adding up: a solid line until today, then the expected one inside its range. */
export function Ahead({ path, left, limit }) {
  const t = useT();
  const now = path.length - 1 - left;
  const series = [{ key: "expected", name: t("Spent and expected"), color: "var(--accent)" }, limit && { key: "limit", name: limit.kind === "budget" ? t("Budget") : t("Income"), color: "var(--soft)" }].filter(Boolean);
  const rows = path.map((p) => ({ ...p, limit: limit?.amount, label: String(+p.date.slice(8)), long: showDay(p.date, t.locale, { day: "numeric", month: "short" }) }));
  const high = Math.max(path.at(-1).high, limit?.amount || 0);
  return <Frame {...{ rows, series }} head={t("Day")} label={t("Money out in this month, day by day, until its expected end")} low={0} high={high} draw={({ y, slot, left: x0, at }) => {
    const x = (i) => x0 + slot * (i + 0.5);
    const line = (from, to, key = "expected") => rows.slice(from, to).map((r, i) => `${x(from + i)},${y(r[key])}`);
    return <>
      {left > 0 && <polygon points={[...line(now, rows.length, "high"), ...line(now, rows.length, "low").reverse()].join(" ")} fill="var(--accent)" opacity="0.16" />}
      {limit && <line x1={x(0)} x2={x(rows.length - 1)} y1={y(limit.amount)} y2={y(limit.amount)} stroke="var(--soft)" strokeWidth="2" />}
      <polyline fill="none" stroke="var(--accent)" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" points={line(0, now + 1).join(" ")} />
      {left > 0 && <polyline fill="none" stroke="var(--accent)" strokeWidth="2" strokeLinejoin="round" strokeDasharray="2 5" strokeLinecap="round" points={line(now, rows.length).join(" ")} />}
      <circle cx={x(at ?? now)} cy={y(rows[at ?? now].expected)} r="5" fill="var(--accent)" stroke="var(--menu)" strokeWidth="2" />
    </>;
  }} />;
}
const arc = (from, to, inner, outer) => {
  const at = (r, turn) => `${(100 + r * Math.sin(turn)).toFixed(2)},${(100 - r * Math.cos(turn)).toFixed(2)}`;
  const far = to - from > Math.PI ? 1 : 0;
  return `M${at(outer, from)}A${outer},${outer} 0 ${far} 1 ${at(outer, to)}L${at(inner, to)}A${inner},${inner} 0 ${far} 0 ${at(inner, from)}z`;
};
/** Parts of a whole. Each part keeps its place in the list and so its colour. */
export function Ring({ rows, large }) {
  const t = useT();
  const all = rows.reduce((s, r) => s + r.amount, 0) || 1;
  const [inner, outer] = large ? [44, 97] : [55, 80];
  const gap = rows.length > 1 ? 0.06 : 0;
  let at = 0;
  return (
    <div className={`ring ${large ? "large" : ""}`}>
      <svg viewBox="0 0 200 200" role="img" aria-label={rows.map((r) => `${t(r.name)} ${Math.round((r.amount / all) * 100)}%`).join(t.comma)}>
        {rows.map((r, i) => {
          const part = (r.amount / all) * Math.PI * 2;
          const from = at + gap / 2;
          at += part;
          return <path key={r.name} fill={RING[i % RING.length]} d={arc(from, Math.max(at - gap / 2, from + 0.02) - (rows.length === 1 ? 0.0001 : 0), inner, outer)}><title>{`${t(r.name)}: ${rupees(r.amount)}`}</title></path>;
        })}
      </svg>
    </div>
  );
}
/** The names under a small ring, with their amounts and limits. */
export function RingNames({ rows, limits = {} }) {
  const t = useT();
  return <ul className="ring-names">{rows.map((r, i) => <li key={r.name}><i style={{ background: RING[i % RING.length] }} /><span>{t(r.name)}</span><strong className="num">{rupees(r.amount)}{limits[r.name] > 0 && <small className={r.amount > limits[r.name] ? "bad" : "soft"}>{t("of {amount}", { amount: rupees(limits[r.name]) })}</small>}</strong></li>)}</ul>;
}
/** One card per name with its share, and a bar where there is a limit. */
export function Bars({ rows, limits = {} }) {
  const t = useT();
  const list = useRef(null);
  useEffect(() => grow(list.current?.querySelectorAll(".meter > i")), []);
  return (
    <ul className="bars" ref={list}>
      {rows.map((r, i) => {
        const limit = limits[r.name];
        const part = limit ? (r.amount / limit) * 100 : 0;
        return (
          <li key={r.name} style={{ "--own": RING[i % RING.length] }}>
            <div className="row"><span className="tile" aria-hidden="true">{r.icon || emojiOf(r.name)}</span><div className="what"><strong>{t(r.name)}</strong><small>{t("{percent}% of the total", { percent: Math.round(r.share) })}</small></div><span className="amount num">{rupees(r.amount)}</span></div>
            {limit > 0 && <><div className={`meter ${part > 100 ? "over" : part >= 80 ? "near" : "full"}`} aria-hidden="true"><i style={{ width: `${Math.min(part, 100)}%` }} /></div><div className="ends-of"><span className={part > 100 ? "bad" : ""}>{t("{percent}% used", { percent: Math.round(part) })}</span><span className="num">{t("of {amount}", { amount: rupees(limit) })}</span></div></>}
          </li>
        );
      })}
    </ul>
  );
}

import { useMemo, useState } from "react";
import { useKept, useRows } from "../data/index.js";
import { addMonths, monthOf, showMonth, today } from "../lib/dates.js";
import { grows, plan } from "../lib/debts.js";
import { parseAmount, rupees, total } from "../lib/money.js";
import { m, useT } from "../i18n/index.js";
import { Emoji, Tile } from "../ui/emoji.jsx";
import { FormDialog } from "../ui/Form.jsx";
import { Empty, Figures, Hero, Page, Section, Segment, Tools } from "../ui/Page.jsx";
import { toast } from "../ui/toast.jsx";

m("Get out of debt");
const FIELDS = [
  { name: "name", label: m("Name"), type: "text", required: true, focus: true, max: 60 },
  { name: "left", label: m("Still to pay back"), type: "money", required: true },
  { name: "rate", label: m("Interest a year, in %"), type: "number", required: true, zero: true, hint: m("It is in the statement. A credit card often names it for a month: multiply that by 12."), check: (v) => (v > 100 ? m("Enter a rate from 0 to 100") : null) },
  { name: "pay", label: m("You pay each month"), type: "money", required: true },
];
const START = { list: [], extra: "", way: "rate" };

export default function Debts() {
  const t = useT();
  const cards = useRows("creditcards");
  const [own, setOwn] = useKept("debts", START);
  const [form, setForm] = useState(null); // { id, start }
  const { list, way } = own;
  const extra = own.extra === "" ? 0 : parseAmount(own.extra, { zero: true });
  const month = monthOf(today());
  const { now, other, slow } = useMemo(() => {
    const at = (options) => plan(list, { extra: extra ?? 0, ...options });
    return { now: at({ way }), other: at({ way: way === "rate" ? "small" : "rate" }), slow: plan(list, { move: false }) };
  }, [list, extra, way]);
  const when = (months) => showMonth(addMonths(month, months), t.locale);
  const open = cards.filter((c) => c.used > 0 && !list.some((d) => d.card === c.id));
  const rows = now ? [...list].sort((a, b) => now.ends[a.id] - now.ends[b.id]) : list;
  const save = (values) => setOwn({ ...own, list: form.id ? list.map((d) => (d.id === form.id ? { ...d, ...values } : d)) : [...list, { ...values, id: crypto.randomUUID(), card: form.card }] });
  const drop = (d) => { setOwn({ ...own, list: list.filter((x) => x.id !== d.id) }); toast(t("Deleted"), { undo: () => setOwn(own) }); };
  const dearer = now && other ? other.interest - now.interest : 0;
  return (
    <Page title={t("Get out of debt")} note={t("Cards and loans in one plan: what to pay first, and the month in which you are free.")}
      hero={now && <div aria-live="polite"><Hero label={t("Free of debt in")} value={when(now.months)}><p>{t("{amount} interest until then", { amount: rupees(Math.round(now.interest)) })}</p></Hero></div>}
      actions={<button type="button" className="button main-action" onClick={() => setForm({ start: {} })}><Emoji>➕</Emoji>{t("Add a debt")}</button>}>
      {list.length > 0 && !now && <p className="notice" role="status"><span><Emoji>⚠️</Emoji> {t("With these payments the debt does not end within 50 years. Pay more each month, or ask the bank for a lower rate.")}</span></p>}
      {open.length > 0 && <Section icon="💳" title={t("From your credit cards")}><ul className="lines">{open.map((c) => <li key={c.id} className="row"><span className="what"><strong>{c.card_name}</strong><small>{t("{amount} used", { amount: rupees(c.used) })}</small></span><button type="button" className="button small" onClick={() => setForm({ card: c.id, start: { name: c.card_name, left: String(c.used) } })} aria-label={t("Add {name}", { name: c.card_name })}>{t("Add")}</button></li>)}</ul></Section>}
      {!list.length ? <Empty icon="🧗" title={t("No debts in the plan")}>{t("Add what you owe, the interest and what you pay each month.")}</Empty> : <>
        <Section icon="💪" title={t("Your plan")}>
          <label className="field">{t("Extra each month")}<span className="with-unit"><span aria-hidden="true">₹</span><input className="input num" inputMode="decimal" autoComplete="off" maxLength={18} placeholder="0" aria-invalid={extra === null || undefined} value={own.extra} onChange={(e) => setOwn({ ...own, extra: e.target.value })} /></span></label>
          {extra === null && <p className="error">{t("Enter an amount, like 250 or 1,250.50")}</p>}
          <div style={{ marginTop: 14 }}><Segment label={t("What to pay first")} value={way} onChange={(v) => setOwn({ ...own, way: v })} options={[["rate", t("Highest interest")], ["small", t("Smallest debt")]]} /></div>
          <p className="soft small">{way === "rate" ? t("The extra money goes to the debt with the highest interest. This costs the least.") : t("The extra money goes to the smallest debt. You are done with the first one sooner.")}{Math.round(Math.abs(dearer)) > 0 && ` ${dearer > 0 ? t("The other way costs {amount} more interest.", { amount: rupees(Math.round(dearer)) }) : t("The other way saves {amount} interest.", { amount: rupees(Math.round(-dearer)) })}`}</p>
          {now && slow && slow.months > now.months && <Figures className="in-card" items={[[t("Months earlier"), String(slow.months - now.months), "purple"], [t("Interest saved"), rupees(Math.round(slow.interest - now.interest)), "green"]]} />}
        </Section>
        <Section icon="📋" title={t("In this order")} side={<strong className="num">{rupees(total(list, "left"))}</strong>}>
          <ul className="lines">{rows.map((d) => <li key={d.id} className="row"><Tile>{d.card ? "💳" : "🏠"}</Tile><span className="what"><strong>{d.name}</strong><small>{t("{amount} a month", { amount: rupees(d.pay) })} • {t("{percent}% a year", { percent: d.rate })}</small>{grows(d) ? <small className="bad">{t("The payment does not cover the interest.")}</small> : now && <small>{t("Done in {month}", { month: when(now.ends[d.id]) })}</small>}</span><span className="amount num">{rupees(d.left)}</span><Tools name={d.name} onEdit={() => setForm({ id: d.id, start: { ...d, left: String(d.left), rate: String(d.rate), pay: String(d.pay) } })} onDelete={() => drop(d)} /></li>)}</ul>
        </Section>
      </>}
      <p className="note">{t("Counted from next month, without new spending on the cards. What a finished debt no longer needs goes to the next one. This list stays on this device and is removed when you sign out.")}</p>
      {form && <FormDialog title={form.id ? t("Change {name}", { name: form.start.name }) : t("Add a debt")} submit={t("Save")} fields={FIELDS} start={form.start} onClose={() => setForm(null)} onSave={save} />}
    </Page>
  );
}

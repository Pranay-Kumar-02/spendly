import { useState } from "react";
import { actions, useRows } from "../data/index.js";
import { addMonths, monthOf, showMonth, today } from "../lib/dates.js";
import { KINDS, cameOn, pictureOf, sheet, together, unpaid, withDay } from "../lib/helpers.js";
import { number, rupees } from "../lib/money.js";
import { m, useT } from "../i18n/index.js";
import { Dialog } from "../ui/Dialog.jsx";
import { Emoji, Tile } from "../ui/emoji.jsx";
import { removeRow } from "../ui/EntryDialog.jsx";
import { FormDialog } from "../ui/Form.jsx";
import { PayDialog, TodayButton } from "../ui/Helpers.jsx";
import { MonthGrid, Step } from "../ui/Month.jsx";
import { Empty, Hero, Page, Tools } from "../ui/Page.jsx";
import { say } from "../ui/say.js";

m("Milk"); m("Water"); m("Newspaper"); m("Tiffin"); m("Ironing"); m("Other delivery"); m("Maid"); m("Cook"); m("Driver"); m("Tuition"); m("Other help");
const names = (monthly) => Object.keys(KINDS).filter((k) => Boolean(KINDS[k][2]) === monthly);
const NAME = { name: "name", label: m("Name"), type: "text", required: true, focus: true, max: 60 };
const START = { name: "start_date", label: m("Count from"), type: "date", required: true };
const DELIVERY = [
  { name: "kind", label: m("Kind"), type: "select", optional: false, options: names(false) }, NAME,
  { name: "amount", label: m("Price for one"), type: "money", required: true, hint: m("For one litre, can, paper or piece.") },
  { name: "usual", label: m("How many on a usual day"), type: "number", required: true, zero: true, hint: m("0 if every day is different, as with ironing.") }, START,
];
const PERSON = [
  { name: "kind", label: m("Kind"), type: "select", optional: false, options: names(true) }, NAME,
  { name: "amount", label: m("Pay for a month"), type: "money", required: true },
  { name: "free_days", label: m("Days off a month without a deduction"), type: "number", zero: true, check: (v) => (v > 31 ? m("Choose at most 31 days.") : null) }, START,
];

/** The days of one month. Only what was different has to be tapped. */
function Days({ h, onClose }) {
  const t = useT();
  const day = today();
  const [month, setMonth] = useState(monthOf(day));
  const [own, setOwn] = useState({ ...h, days: h.days || {} });
  const [picked, setPicked] = useState(h.start_date <= day ? day : h.start_date);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const x = sheet(own, month, day);
  const locked = x?.paid != null;
  const usual = h.monthly ? 1 : h.usual;
  const value = cameOn(own, picked);
  const set = (v) => setOwn({ ...own, days: withDay(own, picked, Math.min(Math.max(v, 0), 999)) });
  const step = h.kind === "Milk" ? 0.5 : 1;
  const save = async (event) => {
    event.preventDefault();
    setBusy(true);
    try { await actions.save("helpers", h.id, { days: own.days }); onClose(); } catch (error) { setProblem(say(error)); setBusy(false); }
  };
  const unpay = async () => {
    setBusy(true);
    try {
      const { [month]: _old, ...paid } = own.paid;
      await actions.save("helpers", h.id, { paid });
      setOwn({ ...own, paid });
    } catch (error) { setProblem(say(error)); }
    setBusy(false);
  };
  const go = (n) => { const next = addMonths(month, n); setMonth(next); setPicked(next === monthOf(day) ? day : next === monthOf(h.start_date) ? h.start_date : `${next}-01`); };
  const option = (v, text) => <button type="button" aria-pressed={value === v} onClick={() => set(v)}>{text}</button>;
  return (
    <Dialog title={h.name} onClose={onClose}>
      <form className="form" onSubmit={save}>
        <Step title={showMonth(month, t.locale)} back={month > monthOf(h.start_date) && (() => go(-1))} next={month < monthOf(day) && (() => go(1))} />
        <MonthGrid month={month} today={day} picked={picked} onPick={setPicked} cell={(d) => {
          const v = cameOn(own, d);
          const off = d < h.start_date;
          const text = h.monthly ? (v === 0 ? "✕" : v < 1 ? "½" : "✓") : v ? number(v, 2) : usual ? "✕" : "";
          return { off: off || locked, text: off || (d > day && v === usual) ? "" : text, says: off ? "" : h.monthly ? (v === 0 ? t("Did not come") : v < 1 ? t("Half a day") : t("Came")) : number(v, 2), tone: !off && v !== usual ? (v < usual ? "less" : "more") : "" };
        }} />
        {locked ? <><p className="notice"><span>{t("This month is paid: {amount}.", { amount: rupees(x.paid) })}</span><button type="button" className="button small" disabled={busy} onClick={unpay}>{t("Mark as not paid")}</button></p><p className="soft small">{t("The payment stays in your expenses until you delete it there.")}</p></>
          : h.monthly ? <div className="choices" role="group" aria-label={t("This day")}>{option(1, t("Came"))}{option(0.5, t("Half a day"))}{option(0, t("Did not come"))}</div>
          : <div className="choices" role="group" aria-label={t("This day")}><button type="button" onClick={() => set(value - step)} disabled={value <= 0} aria-label={t("Less")}>−</button><output className="num">{number(value, 2)}</output><button type="button" onClick={() => set(value + step)} aria-label={t("More")}>+</button>{usual > 0 && <>{option(0, t("None"))}{option(usual, t("As usual"))}</>}</div>}
        {x && <p className="soft small" aria-live="polite">{h.monthly ? t("Days off: {count}.", { count: number(x.full.off, 1) }) : t("All together: {count}.", { count: number((x.over ? x.full : x.now).came, 2) })} {x.over ? t("{amount} for the month.", { amount: rupees(x.full.amount) }) : t("{amount} so far.", { amount: rupees(x.now.amount) })}</p>}
        {problem && <p className="form-error" role="alert">{problem}</p>}
        <div className="ends"><button type="button" className="button quiet" onClick={onClose}>{t("Cancel")}</button><button type="submit" className="button main-action" disabled={busy}>{busy ? t("Saving…") : t("Save")}</button></div>
      </form>
    </Dialog>
  );
}

export default function Helpers() {
  const t = useT();
  const helpers = useRows("helpers");
  const [form, setForm] = useState(null);
  const [days, setDays] = useState(null);
  const [pay, setPay] = useState(null);
  const day = today();
  const month = monthOf(day);
  const list = [...helpers].sort((a, b) => (a.created_at < b.created_at ? -1 : 1));
  const sum = together(helpers, day);
  const add = (monthly) => setForm({ id: null, monthly, start: { kind: names(monthly)[0], usual: "1", free_days: "", start_date: `${month}-01` } });
  const title = form && (form.id ? t("Change {name}", { name: form.start.name }) : form.monthly ? t("Add a person") : t("Add a delivery"));
  return (
    <Page title={t("Milk, maid and more")} hero={helpers.length > 0 && <Hero label={t("This month so far")} value={rupees(sum.soFar)}><p>{sum.owed > 0 ? t("{amount} is still to be paid for earlier months.", { amount: rupees(sum.owed) }) : t("Probably {amount} for the whole month.", { amount: rupees(sum.whole) })}</p></Hero>}
      actions={<><button type="button" className="button main-action" onClick={() => add(false)}><Emoji>🥛</Emoji>{t("Add a delivery")}</button><button type="button" className="button" onClick={() => add(true)}><Emoji>🧹</Emoji>{t("Add a person")}</button></>}>
      {!list.length ? <Empty icon="🥛" title={t("Nobody is added yet")}>{t("For milk, water, the newspaper, a maid or a driver. Tap only the days that were different, and Spendly works out what to pay.")}</Empty> : <>
        <ul className="cards">{list.map((h) => {
          const x = sheet(h, month, day);
          const owed = unpaid(h, day);
          // Many are paid on the last days already.
          const early = x && x.paid === null && +day.slice(8) >= 25 && x.full.amount > 0;
          return (
            <li key={h.id} className={owed.length ? "urgent" : undefined}>
              <div className="row"><Tile>{pictureOf(h.kind)}</Tile><div className="what"><strong>{h.name}</strong><small>{h.monthly ? t("{amount} a month", { amount: rupees(h.amount) }) : h.usual > 0 ? t("{amount} each, {count} a day", { amount: rupees(h.amount), count: number(h.usual, 2) }) : t("{amount} each", { amount: rupees(h.amount) })}</small></div><span className="amount num">{rupees(x ? x.paid ?? x.now.amount : 0)}</span><Tools name={h.name} onEdit={() => setForm({ id: h.id, monthly: h.monthly, start: h })} onDelete={() => removeRow("helpers", h)} /></div>
              {x && <p className="soft small">{x.paid !== null ? t("This month is paid: {amount}.", { amount: rupees(x.paid) }) : h.monthly ? t("Days off: {count}.", { count: number(x.now.off, 1) }) : t("All together: {count}.", { count: number(x.now.came, 2) })}</p>}
              <div className="row-actions"><button type="button" className="button" onClick={() => setDays(h)}><Emoji>📅</Emoji> {t("Days")}</button>{x && x.paid === null && h.start_date <= day && (h.monthly || h.usual > 0) && <TodayButton h={h} />}
                {[...owed, ...(early ? [x] : [])].map((o) => <button key={o.month} type="button" className={`button ${o.over ? "main-action" : ""}`} onClick={() => setPay({ h, x: o })}>{t("Pay {month}: {amount}", { month: showMonth(o.month, t.locale, { month: "short" }), amount: rupees(o.full.amount) })}</button>)}</div>
            </li>
          );
        })}</ul>
        <p className="note">{t("What is not paid yet for an earlier month counts as a bill: Home sets the money aside, and you are reminded by the 5th.")}</p>
      </>}
      {form && <FormDialog title={title} submit={form.id ? t("Save changes") : title} fields={form.monthly ? PERSON : DELIVERY} intro={form.id ? t("A change counts for every month that is not paid yet.") : undefined} start={form.start} onClose={() => setForm(null)} onSave={(v) => actions.save("helpers", form.id, form.id ? v : { ...v, monthly: form.monthly })} />}
      {days && <Days h={days} onClose={() => setDays(null)} />}
      {pay && <PayDialog h={pay.h} x={pay.x} onClose={() => setPay(null)} />}
    </Page>
  );
}

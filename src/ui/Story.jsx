import { useEffect, useMemo, useRef, useState } from "react";
import { useData } from "../data/index.js";
import { showDay, showMonth } from "../lib/dates.js";
import { saveFile } from "../lib/files.js";
import { rupees } from "../lib/money.js";
import { story } from "../lib/story.js";
import { useT } from "../i18n/index.js";
import { Dialog } from "./Dialog.jsx";
import { Emoji, emojiOf } from "./emoji.jsx";
import { Section, Switch } from "./Page.jsx";
import { calm, count } from "./motion.js";
import { say } from "./say.js";
import { toast } from "./toast.jsx";

/** The words of each card. `amounts` false leaves out every sum and every name, for a picture that others see. */
function words(t, card, amounts = true, year = false) {
  const share = (n) => `${Math.round(n)}%`;
  switch (card.kind) {
    case "spent": return {
      icon: "💸", label: t("Spent"), money: amounts ? card.amount : undefined,
      big: card.change === undefined || card.change === 0 ? "" : `${card.change > 0 ? "▲" : "▼"} ${share(card.share)}`,
      text: card.change === undefined ? "" : card.change === 0 ? (year ? t("The same as the year before.") : t("The same as the month before.")) : year ? (card.change > 0 ? t("More than the year before") : t("Less than the year before")) + (amounts ? `: ${rupees(Math.abs(card.change))}` : "") : !amounts ? (card.change > 0 ? t("More than the month before") : t("Less than the month before")) : card.change > 0 ? t("{amount} more spent than the month before.", { amount: rupees(card.change) }) : t("{amount} less spent than the month before.", { amount: rupees(-card.change) }),
    };
    case "top": return { icon: emojiOf(card.category), label: t("Most went to"), big: t(card.category), text: amounts ? t("{amount}, {percent}% of your spending", { amount: rupees(card.amount), percent: Math.round(card.share) }) : t("{percent}% of the spending", { percent: Math.round(card.share) }) };
    case "month": return { icon: "📈", label: t("Most expensive month"), big: showMonth(card.month, t.locale, { month: "long" }), text: amounts ? t("{amount}, {percent}% of your spending", { amount: rupees(card.amount), percent: Math.round(card.share) }) : t("{percent}% of the spending", { percent: Math.round(card.share) }) };
    case "biggest": return { icon: "🏷️", label: t("Biggest payment"), money: card.amount, text: `${card.name || t(card.category)} • ${showDay(card.day, t.locale, { day: "numeric", month: "short" })}` };
    case "often": return { icon: "🔁", label: t("Most often"), big: amounts ? card.name : t(card.category), text: amounts ? t("{count} times, {amount} in total", { count: card.count, amount: rupees(card.amount) }) : t("{count} times", { count: card.count }) };
    case "free": return { icon: "🌿", label: t("Days without spending"), big: String(card.count), text: "" };
    default: return card.amount >= 0
      ? { icon: "🐷", label: t("You kept"), money: amounts ? card.amount : undefined, big: share(card.share), text: amounts ? t("{percent}% of your income", { percent: Math.round(card.share) }) : t("of the income") }
      : { icon: "⚠️", label: t("More went out than came in"), money: amounts ? -card.amount : undefined, big: "", text: "" };
  }
}

/** "2026" is a whole year, "2026-12" a month. */
const nameOf = (t, time) => (time.length === 4 ? time : showMonth(time, t.locale));

/** Draws the month or the year as a picture in the colours that are chosen. Without amounts there are only shares, days and categories. */
async function picture(t, told, amounts) {
  const [W, H, SIDE] = [1080, 1350, 90];
  const canvas = Object.assign(document.createElement("canvas"), { width: W, height: H });
  const pen = canvas.getContext("2d");
  const style = getComputedStyle(document.documentElement);
  const font = getComputedStyle(document.body).fontFamily;
  await document.fonts?.ready;
  const sheet = pen.createLinearGradient(0, 0, W, H);
  sheet.addColorStop(0, style.getPropertyValue("--from").trim() || "#7C3AED");
  sheet.addColorStop(1, style.getPropertyValue("--to").trim() || "#EC4899");
  pen.fillStyle = sheet;
  pen.fillRect(0, 0, W, H);
  const rtl = document.documentElement.dir === "rtl";
  pen.direction = rtl ? "rtl" : "ltr";
  pen.textAlign = "start";
  const [start, wide] = [rtl ? W - SIDE : SIDE, W - 2 * SIDE];
  const write = (text, x, y, size, weight, room, alpha = 1) => {
    pen.globalAlpha = alpha;
    pen.fillStyle = "#fff";
    for (let s = size; ; s -= 2) { pen.font = `${weight} ${s}px ${font}`; if (s <= 20 || pen.measureText(text).width <= room) break; }
    pen.fillText(text, x, y, room);
    pen.globalAlpha = 1;
  };
  write("Spendly", start, 130, 44, 700, wide, 0.9);
  write(nameOf(t, told.month), start, 220, 76, 700, wide);
  const list = told.cards.filter((c) => amounts || c.kind !== "biggest").map((c) => words(t, c, amounts, told.month.length === 4)).filter((w) => amounts || w.big || w.text || w.icon === "⚠️");
  const [top, gap] = [280, 20];
  const tall = Math.min((H - top - 80 - gap * (list.length - 1)) / list.length, 190);
  list.forEach((w, i) => {
    const y = top + i * (tall + gap);
    pen.fillStyle = "rgb(255 255 255 / 0.16)";
    pen.beginPath(); pen.roundRect(SIDE - 30, y, wide + 60, tall, 36); pen.fill();
    const inside = rtl ? start - 110 : start + 110;
    write(w.icon, start, y + tall / 2 + 22, 64, 400, 90);
    const low = w.text ? 0 : tall * 0.1; // two lines stand in the middle
    write(w.label, inside, y + low + tall * 0.3, 30, 500, wide - 110, 0.85);
    write(w.money === undefined ? w.big || "–" : rupees(w.money), inside, y + low + tall * 0.62, 50, 700, wide - 110);
    if (w.text) write(w.text, inside, y + tall * 0.87, 28, 400, wide - 110, 0.85);
  });
  return new Promise((done, fail) => canvas.toBlob((blob) => (blob ? done(blob) : fail(new Error("no picture"))), "image/png"));
}

function Money({ value, now }) {
  const [shown, setShown] = useState(value);
  useEffect(() => (now ? count(0, value, setShown) : undefined), [value, now]);
  return <><b className="num" aria-hidden="true">{rupees(shown)}</b><span className="sr">{rupees(value)}</span></>;
}

export function Story({ month, day, onClose }) {
  const t = useT();
  const rows = useData((s) => s.rows);
  const told = useMemo(() => story(rows, month, day), [rows, month, day]);
  const track = useRef(null);
  const [at, setAt] = useState(0);
  const [amounts, setAmounts] = useState(false);
  const [busy, setBusy] = useState(false);
  const year = month.length === 4;
  const cards = told?.cards ?? [];
  const last = cards.length; // the page for sharing comes after the cards
  const go = (n) => { const all = track.current?.children; if (all?.[n]) track.current.scrollTo({ left: all[n].offsetLeft - all[0].offsetLeft, behavior: calm() ? "auto" : "smooth" }); }; // only the cards move, not the window around them
  const look = () => { const { scrollLeft, clientWidth } = track.current; setAt(Math.round(Math.abs(scrollLeft) / clientWidth)); };
  const share = async () => {
    setBusy(true);
    try { await saveFile(`spendly-${month}.png`, await picture(t, told, amounts)); } catch (error) { toast(say(error)); }
    setBusy(false);
  };
  return (
    <Dialog title={nameOf(t, month)} onClose={onClose}>
      {!told ? <p className="soft">{t("Nothing is recorded for this month.")}</p> : <div className="story">
        <div className="story-track" ref={track} onScroll={look} role="group" aria-label={year ? t("Story of the year") : t("Story of the month")} tabIndex={0}
          onKeyDown={(e) => { const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!step) return; e.preventDefault(); go(Math.min(Math.max(at + (document.documentElement.dir === "rtl" ? -step : step), 0), last)); }}>
          {cards.map((card, i) => {
            const w = words(t, card, true, year);
            return <section key={card.kind} className={i === at ? "now" : undefined}><i aria-hidden="true">{w.icon}</i><h3>{w.label}</h3>{w.money === undefined ? <b>{w.big}</b> : <Money value={w.money} now={i === at} />}{w.text && <p>{w.text}</p>}</section>;
          })}
          <section className={at === last ? "now" : undefined}><i aria-hidden="true">🖼️</i><h3>{year ? t("Share your year") : t("Share your month")}</h3><p>{amounts ? t("The picture shows your amounts and names.") : t("The picture shows only shares, days and categories, no amounts.")}</p></section>
        </div>
        <div className="story-dots" aria-hidden="true">{Array.from({ length: last + 1 }, (_, i) => <span key={i} className={i === at ? "now" : undefined} />)}</div>
        {at === last && <Switch icon="🔢" label={t("Show amounts in the picture")} on={amounts} onChange={(e) => setAmounts(e.target.checked)} />}
        <div className="ends">
          <button type="button" className="button quiet" onClick={() => go(at - 1)} disabled={at === 0}>{t("Back")}</button>
          {at < last ? <button type="button" className="button main-action" onClick={() => go(at + 1)}>{t("Next")}</button> : <button type="button" className="button main-action" onClick={share} disabled={busy}>{busy ? t("One moment…") : t("Save or share the picture")}</button>}
        </div>
      </div>}
    </Dialog>
  );
}

/** The button that opens it. It is not there for a month without expenses. */
export function StoryButton({ month, day, className = "button" }) {
  const t = useT();
  const rows = useData((s) => s.rows);
  const [open, setOpen] = useState(false);
  const some = useMemo(() => Boolean(story(rows, month, day)), [rows, month, day]);
  if (!some) return null;
  return <><button type="button" className={className} onClick={() => setOpen(true)}><Emoji>✨</Emoji>{month.length === 4 ? t("Story of the year") : t("Story of the month")}</button>{open && <Story month={month} day={day} onClose={() => setOpen(false)} />}</>;
}
/** On Home, at the end of December and in the first two weeks of January. */
export function ThisYear({ day }) {
  const t = useT();
  const rows = useData((s) => s.rows);
  const [date, year] = [day.slice(5), day.slice(0, 4)];
  const which = date >= "12-20" ? year : date <= "01-14" ? String(year - 1) : "";
  const told = useMemo(() => which && story(rows, which, day), [rows, which, day]);
  if (!told) return null;
  return <Section icon="🎆" title={t("Your {year} in money", { year: which })}><p style={{ marginBottom: 12 }}>{t("Your most expensive month, what you kept and what you bought most often.")}</p><StoryButton month={which} day={day} className="button main-action" /></Section>;
}
/** On Home, in the first days of a new month. */
export function LastMonth({ month, day }) {
  const t = useT();
  const rows = useData((s) => s.rows);
  const told = useMemo(() => story(rows, month, day), [rows, month, day]);
  if (!told) return null;
  return <Section icon="✨" title={showMonth(month, t.locale)}><p style={{ marginBottom: 12 }}>{t("The month is over. See where your money went.")}</p><StoryButton month={month} day={day} className="button main-action" /></Section>;
}

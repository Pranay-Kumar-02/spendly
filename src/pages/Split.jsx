import { useState } from "react";
import { actions, useRows } from "../data/index.js";
import { isOurs } from "../lib/categories.js";
import { showDay, today } from "../lib/dates.js";
import { shareText } from "../lib/files.js";
import { rupees } from "../lib/money.js";
import { PART, REFUND, lateRefunds, standing } from "../lib/shares.js";
import { m, useT } from "../i18n/index.js";
import { removeRow } from "../ui/EntryDialog.jsx";
import { Emoji, Tile } from "../ui/emoji.jsx";
import { Empty, Hero, Page, Tools } from "../ui/Page.jsx";
import { say } from "../ui/say.js";
import { LendDialog, OweDialog, PartDialog, SplitDialog } from "../ui/Split.jsx";
import { toast } from "../ui/toast.jsx";
import { PayDialog, useUpi } from "../ui/Upi.jsx";

m("Refund"); // the note of money that a shop pays back
const SHORT = { day: "numeric", month: "short" };

export default function Split() {
  const t = useT();
  const shares = useRows("shares");
  const [form, setForm] = useState(null);
  const [asked, setAsked] = useState(null); // the person who pays with a code
  const [upi] = useUpi();
  const noteOf = (row) => ([PART, REFUND].includes(row.note) || isOurs(row.note) ? t(row.note) : row.note);
  const { list, owed, owe } = standing(shares);
  const late = new Map(lateRefunds(shares, today()).map((x) => [x.id, x.days]));
  const shop = (x) => x.rows.every((r) => r.note === REFUND);
  const settled = shares.filter((x) => x.settled).slice(0, 20);
  const settle = async ({ person, rows }) => {
    const ids = rows.map((x) => x.id);
    try {
      await actions.settle(ids);
      toast(t("Settled with {name}", { name: person }), { undo: () => actions.settle(ids, false).catch((e) => toast(say(e))) });
    } catch (error) { toast(say(error)); }
  };
  const openFor = (x) => [...new Set(x.rows.filter((r) => r.owed_to_me).map(noteOf).filter(Boolean))].join(", ");
  const remind = async (x) => {
    const { person, net } = x;
    const what = openFor(x);
    const words = what ? t("Hi {name}, {amount} is still open for: {note}", { name: person, amount: rupees(net), note: what }) : t("Hi {name}, {amount} is still open.", { name: person, amount: rupees(net) });
    const text = upi ? `${words}\n${t("Pay by UPI: {id}", { id: upi })}` : words;
    try { if ((await shareText(text)) === "copied") toast(t("Copied. Paste it into a chat.")); } catch { toast(text); }
  };
  return (
    <Page title={t("Split bills")} hero={list.length > 0 && <Hero label={t("You get back")} value={rupees(owed)}><p>{t("You owe")}: <span className="num">{rupees(owe)}</span></p></Hero>}
      actions={<><button type="button" className="button main-action" onClick={() => setForm("split")}><Emoji>➕</Emoji>{t("Split a bill")}</button><button type="button" className="button" onClick={() => setForm("owe")}>{t("Someone paid for you")}</button><button type="button" className="button" onClick={() => setForm("lend")}>{t("Lent or borrowed")}</button></>}>
      {!shares.length && <Empty icon="👥" title={t("No shared bills yet")}>{t("Split a dinner, a trip or the rent, and see who still has to pay.")}</Empty>}
      {list.length > 0 && <ul className="cards">{list.map((x) => (
        <li key={x.person}>
          <div className="row"><Tile>{shop(x) ? "📦" : "👤"}</Tile><div className="what"><strong>{x.person}</strong><small>{x.net < 0 ? t("You owe") : t("You get back")}</small></div><span className={`amount num ${x.net < 0 ? "out" : "in"}`}>{rupees(Math.abs(x.net))}</span></div>
          <ul className="lines" style={{ marginTop: 12 }}>{x.rows.map((r) => <li key={r.id} className="row"><span className="what"><strong>{noteOf(r) || t("Other")}</strong><small>{showDay(r.date, t.locale, SHORT)}{late.has(r.id) && <> • <span className="warn">{t("Not back after {count} days", { count: late.get(r.id) })}</span></>}</small></span><span className={`amount num ${r.owed_to_me ? "in" : "out"}`}>{r.owed_to_me ? "+" : "−"}{rupees(r.amount)}</span><Tools name={noteOf(r) || x.person} onDelete={() => removeRow("shares", r)} /></li>)}</ul>
          <div className="row-actions"><button type="button" className="button" onClick={() => settle(x)}>{shop(x) ? t("The money is back") : t("Mark as paid")}</button><button type="button" className="button" onClick={() => setForm(x)}>{t("Part payment")}</button>{x.net > 0 && !shop(x) && <button type="button" className="button" onClick={() => remind(x)}>{t("Send a reminder")}</button>}{x.net > 0 && !shop(x) && <button type="button" className="button" onClick={() => setAsked(x)}><Emoji>📲</Emoji>&nbsp;{t("QR code")}</button>}</div>
        </li>))}</ul>}
      {settled.length > 0 && <><h2 className="heading" style={{ marginTop: 20 }}>{t("Settled")}</h2><ul className="cards">{settled.map((r) => <li key={r.id} className="done"><div className="row"><Tile>✅</Tile><div className="what"><strong>{r.person}</strong><small>{[noteOf(r), showDay(r.date, t.locale)].filter(Boolean).join(" • ")}</small></div><span className="amount num">{rupees(r.amount)}</span><Tools name={r.person} onDelete={() => removeRow("shares", r)} /></div></li>)}</ul></>}
      {asked && <PayDialog who={asked.person} amount={asked.net} note={openFor(asked)} onClose={() => setAsked(null)} />}
      {form === "split" && <SplitDialog onClose={() => setForm(null)} />}
      {form === "owe" && <OweDialog onClose={() => setForm(null)} />}
      {form === "lend" && <LendDialog onClose={() => setForm(null)} />}
      {form?.person && <PartDialog who={form} onAll={() => settle(form)} onClose={() => setForm(null)} />}
    </Page>
  );
}

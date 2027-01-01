import { useMemo, useState } from "react";
import { actions, store, useKept, useRows } from "../data/index.js";
import { keepUsed } from "../lib/accounts.js";
import { today } from "../lib/dates.js";
import { shareText } from "../lib/files.js";
import { rupees, total } from "../lib/money.js";
import { afterBuying, lasting, namesOf, priceChange, readList, runningOut, same } from "../lib/shopping.js";
import { tripFor } from "../lib/trips.js";
import { m, useT } from "../i18n/index.js";
import { accountField } from "../ui/account.js";
import { categoryField, useCategories } from "../ui/category.js";
import { againText } from "../ui/Alerts.jsx";
import { removeRow } from "../ui/EntryDialog.jsx";
import { Emoji } from "../ui/emoji.jsx";
import { FormDialog } from "../ui/Form.jsx";
import { Packs } from "../ui/Packs.jsx";
import { Empty, Page, Section, Tools } from "../ui/Page.jsx";
import { say } from "../ui/say.js";
import { toast } from "../ui/toast.jsx";

const FIELDS = [
  { name: "name", label: m("Name"), type: "text", required: true, focus: true, max: 80 },
  { name: "quantity", label: m("How much"), type: "text", max: 40, hint: m("For example 2 or 5 kg") },
  { name: "price", label: m("Price"), type: "money", zero: true, hint: m("What it cost the last time. It is updated when you buy it.") },
];

const typed = (text) => text && `\u2068${text}\u2069`; // "5 kg" stays in this order between Arabic words too

/** What it cost. One expense is added, and every price is remembered for the next time. */
function Paid({ items, onClose, onDone }) {
  const t = useT();
  const accounts = useRows("accounts");
  const trips = useRows("trips");
  const priced = items.length > 1;
  const fields = [
    ...(priced ? items.map((x) => ({ name: `p-${x.id}`, label: x.quantity ? `${x.name}, ${x.quantity}` : x.name, type: "money", zero: true })) : []),
    { name: "amount", label: m("Paid in total"), type: "money", required: !priced, focus: !priced, ...(priced && { hint: m("Leave it empty to add up the prices above."), check: (v, all) => (v || items.some((x) => all[`p-${x.id}`] > 0) ? null : "money") }) },
    categoryField(useCategories()),
    { name: "date", label: m("Date"), type: "date", required: true },
    ...accountField(accounts, t),
  ];
  const start = { ...Object.fromEntries(items.map((x) => [`p-${x.id}`, x.price || ""])), amount: priced ? "" : items[0].price || "", category: "Groceries", date: today() };
  const save = async ({ amount, category, date, account_id, ...prices }) => {
    const priceOf = (x) => (priced ? prices[`p-${x.id}`] : amount) || 0;
    const sum = amount || total(items.map((x) => ({ amount: priceOf(x) })));
    // First the list: when it is refused nothing is spent yet, and the same button works again.
    await Promise.all(items.map((x) => actions.save("shopping", x.id, afterBuying(x, priceOf(x), date))));
    onDone();
    keepUsed("expenses", account_id);
    try {
      await actions.addEntry("expenses", { amount: sum, category, date, description: namesOf(items), ...(account_id && { account_id }), ...(trips.length && { trip_id: tripFor(trips, { date, category }) }) });
      toast(t("{amount} added to expenses", { amount: rupees(sum) }));
    } catch (error) { toast(say(error)); }
  };
  return <FormDialog title={t("Bought")} submit={t("Add to expenses")} fields={fields} start={start} onClose={onClose} onSave={save} />;
}

function AddLine({ onAdd }) {
  const t = useT();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const add = async (event) => {
    event.preventDefault();
    const list = readList(text);
    if (!list.length) { setProblem(t("Write what you need, like: milk 2, atta 5 kg")); return; }
    setBusy(true);
    setProblem("");
    try { await onAdd(list); setText(""); } catch (error) { setProblem(say(error)); }
    setBusy(false);
  };
  return (
    <form className="form" onSubmit={add}>
      <div className="field">
        <textarea aria-label={t("What do you need?")} className="input" rows={2} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !text.includes("\n")) add(e); }} aria-invalid={Boolean(problem) || undefined} aria-describedby="to-buy-hint" />
        <p className={problem ? "error" : "hint"} id="to-buy-hint" role={problem ? "alert" : undefined}>{problem || t("Commas between things: milk 2, atta 5 kg. You can also paste a list from a chat.")}</p></div>
      <button type="submit" className="button main-action" disabled={busy}><Emoji>🛒</Emoji>{busy ? t("Saving…") : t("Add to the list")}</button>
    </form>
  );
}

export default function Shopping() {
  const t = useT();
  const items = useRows("shopping");
  const expenses = useRows("expenses");
  const [form, setForm] = useState(null);
  const [paid, setPaid] = useState(null);
  const [basket, setBasket] = useKept("basket", []); // on this device, so ticking works without a connection
  const day = today();
  const list = items.filter((x) => x.wanted).sort((a, b) => (a.created_at < b.created_at ? -1 : 1));
  const ticked = list.filter((x) => basket.includes(x.id));
  const soon = useMemo(() => runningOut(items, expenses, day), [items, expenses, day]);
  const before = items.filter((x) => !x.wanted && !soon.some((s) => s.item.id === x.id)).sort((a, b) => a.name.localeCompare(b.name));
  const want = (item, quantity = item.quantity) => actions.save("shopping", item.id, { wanted: true, quantity });
  const put = (item) => want(item).catch((error) => toast(say(error)));
  const add = async (wanted) => {
    for (const x of wanted) {
      // The same thing is not listed twice. It keeps its price and its history.
      const known = store.get().rows.shopping.find((y) => same(y.name, x.name));
      if (known) await want(known, x.quantity || known.quantity); else await actions.save("shopping", null, x);
    }
  };
  const share = async () => {
    const text = [t("Shopping list"), ...list.map((x) => `• ${x.name}${x.quantity ? ` ${x.quantity}` : ""}`)].join("\n");
    try { if ((await shareText(text)) === "copied") toast(t("Copied. Paste it into a chat.")); } catch { toast(text); }
  };
  const hint = (x) => { const change = priceChange(x); return [typed(x.quantity), change > 0 && t("{amount} more than the time before", { amount: rupees(change) }), change < 0 && t("{amount} less than the time before", { amount: rupees(-change) })].filter(Boolean).join(" • "); };
  const turn = (id) => setBasket(basket.includes(id) ? basket.filter((x) => x !== id) : [...basket.filter((x) => list.some((y) => y.id === x)), id]);
  const sum = total(list, "price");
  return (
    <Page title={t("Shopping list")}>
      <Section icon="✏️" title={t("What do you need?")}><AddLine onAdd={add} /></Section>
      {!list.length && <Empty icon="🛒" title={t("Nothing to buy")}>{t("Spendly remembers what each thing cost, and after a few times it knows how long it lasts.")}</Empty>}
      {list.length > 0 && <Section icon="🛒" title={t("To buy")} side={sum > 0 && <span className="soft small">{t("About {amount}", { amount: rupees(sum) })}</span>}>
        <ul className="lines pick whole">{list.map((x) => (
          <li key={x.id} className="row"><label className="row what"><input type="checkbox" checked={basket.includes(x.id)} onChange={() => turn(x.id)} /><span className="what"><strong>{x.name}</strong>{hint(x) && <small>{hint(x)}</small>}</span></label>{x.price > 0 && <span className="amount num">{rupees(x.price)}</span>}<Tools name={x.name} onEdit={() => setForm(x)} onDelete={() => removeRow("shopping", x)} /></li>
        ))}</ul>
        <div className="row-actions"><button type="button" className="button main-action" disabled={!ticked.length} onClick={() => setPaid(ticked)}>{t("Bought: {count}", { count: ticked.length })}</button><button type="button" className="button" onClick={share}>{t("Send the list")}</button></div>
        {!ticked.length && <p className="soft small" style={{ marginTop: 8 }}>{t("Tick what is in your basket. That works without a connection too.")}</p>}
      </Section>}
      {soon.length > 0 && <Section icon="⏳" title={t("Buy again soon")}>
        <ul className="lines">{soon.map(({ item, left, every }) => <li key={item.id} className="row"><span className="what"><strong>{item.name}</strong><small><span className={left <= 0 ? "warn" : ""}>{againText(t, left)}</span> • {t("Usually lasts {count} days", { count: every })}</small></span><button type="button" className="button small" onClick={() => put(item)}>{t("Add")}</button></li>)}</ul>
      </Section>}
      {before.length > 0 && <Section title={t("Bought before")}>
        <ul className="lines pick">{before.map((x) => { const l = lasting(x, expenses, day); return <li key={x.id} className="row"><span className="what"><strong>{x.name}</strong><small>{[typed(x.quantity), x.price > 0 && rupees(x.price), l && t("Usually lasts {count} days", { count: l.every })].filter(Boolean).join(" • ")}</small></span><button type="button" className="button small" onClick={() => put(x)} aria-label={t("Add {name} to the list", { name: x.name })}>{t("Add")}</button><Tools name={x.name} onDelete={() => removeRow("shopping", x)} /></li>; })}</ul>
      </Section>}
      <Packs />
      {form && <FormDialog title={t("Change {name}", { name: form.name })} submit={t("Save changes")} fields={FIELDS} start={{ ...form, price: form.price || "" }} onClose={() => setForm(null)} onSave={(v) => actions.save("shopping", form.id, { ...v, price: v.price || 0 })} />}
      {paid && <Paid items={paid} onClose={() => setPaid(null)} onDone={() => setBasket(basket.filter((id) => !paid.some((x) => x.id === id)))} />}
    </Page>
  );
}

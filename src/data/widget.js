// Connects the widget on the home screen with the account: it gets the amounts, and gives the expenses typed there.
import { lastUsed } from "../lib/accounts.js";
import { tripFor } from "../lib/trips.js";
import { typedRow, widgetData } from "../lib/widget.js";

const USED = ["bills", "subscriptions", "expenses", "helpers"];

/** `day` says which day it is, `isHidden` whether the amount stays off the home screen, `words` gives the language. */
export function createWidget({ store, phone, day, words, pictureOf, isHidden, onAdded = () => {}, onFailed = () => {}, wait = 800 }) {
  let sent = null; // what the widget was made from
  let timer;
  let asked = 0; // changes that came while something was running
  let work = Promise.resolve();

  /** The id of each expense makes sure that it is stored once, also when the phone stops in the middle. */
  async function take() {
    const { user, status } = store.get();
    if (!user || status !== "ready") return;
    const { items } = await phone.list();
    const mine = items.filter((x) => x.user === user.id); // those of another account wait until it is signed in
    if (!mine.length) return;
    const { rows } = store.get();
    const account_id = rows.accounts?.length ? lastUsed("expenses", rows.accounts) : null;
    const result = await store.actions.addTogether(mine.map((x) => typedRow(x, { account_id, trip_id: rows.trips?.length ? tripFor(rows.trips, { date: x.date, category: x.category }) : null })));
    if (store.get().user?.id !== user.id) return;
    const failed = new Set(result.failed);
    const ids = mine.filter((_, i) => !failed.has(i)).map((x) => x.id);
    if (ids.length) { await phone.done({ ids }); onAdded(result); }
    if (failed.size) onFailed(result.problem);
  }
  async function show() {
    const { user, rows, budget, status } = store.get();
    if (status === "signedOut") { if (sent !== "nobody") { await phone.show({}); sent = "nobody"; } return; }
    if (!user || status !== "ready") return;
    const t = words();
    const today = day();
    const hidden = Boolean(await isHidden(user.id));
    const same = sent && sent !== "nobody" && sent.user === user.id && sent.today === today && sent.t === t && sent.hidden === hidden && sent.budget === budget.total && USED.every((k) => sent.rows[k] === rows[k]);
    if (same) return;
    await phone.show({ data: widgetData({ user, rows, budget: budget.total, today, t, pictureOf, hidden }) });
    sent = { user: user.id, today, t, hidden, budget: budget.total, rows };
  }
  const run = (job) => { work = work.then(job).catch((error) => console.warn("The widget is not available", error)); return work; };
  const soon = () => { asked++; const mine = asked; clearTimeout(timer); timer = setTimeout(() => { if (mine === asked) run(show); }, wait); };

  return {
    settled: () => work,
    /** At once, because the phone may stop the page as soon as it is hidden. */
    now: () => { clearTimeout(timer); return run(show); },
    take: () => run(take),
    start() {
      let status;
      const look = () => {
        const next = store.get().status;
        if (next !== status) { status = next; if (status === "ready") run(take); }
        soon();
      };
      look();
      const stop = store.listen(look);
      return () => { stop(); clearTimeout(timer); };
    },
  };
}

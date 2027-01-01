// The Android app: its back button, texts shared from other apps, and reminders that arrive while it is closed.
import { App } from "@capacitor/app";
import { SystemBars, SystemBarsStyle, registerPlugin } from "@capacitor/core";
import { LocalNotifications } from "@capacitor/local-notifications";
import { loadAi } from "./ai/load.js";
import { createCaught, putCaught } from "./data/caught.js";
import { keep, kept } from "./data/device.js";
import { client } from "./data/index.js";
import { createWidget } from "./data/widget.js";
import { t, words } from "./i18n/index.js";
import { RUNS_OUT } from "./lib/advice.js";
import { monthOf, showDay, today } from "./lib/dates.js";
import { shortage } from "./lib/forecast.js";
import { evenings } from "./lib/habits.js";
import { withHelpers } from "./lib/helpers.js";
import { hasPin } from "./lib/pin.js";
import { reminders } from "./lib/summary.js";
import { endText } from "./ui/Alerts.jsx";
import { authText } from "./ui/auth.js";
import { emojiOf } from "./ui/emoji.jsx";
import { openAdd } from "./ui/EntryDialog.jsx";
import { say } from "./ui/say.js";
import { toast } from "./ui/toast.jsx";

const Shared = registerPlugin("Shared");
const Notices = registerPlugin("Notices");
const Widget = registerPlugin("Widget");

const text = ({ before, trial, ends, wish }) => (wish ? t("The wait is over. Do you still want it?") : ends ? endText(t, before) : trial ? (before === 1 ? t("The free trial ends tomorrow. Cancel it today if you don't need it.") : t("The free trial ends in {count} days. Cancel it if you don't need it.", { count: before })) : before === 0 ? t("Due today") : t("Due in {count} days", { count: before }));

/** The next morning says once a month that the money is running out, also when nobody opens the app. */
async function warning({ user, rows, settings, budget }) {
  const day = today();
  const ahead = user && settings.budget_alerts !== false && shortage({ rows, budget: budget?.total, today: day });
  if (!ahead) return [];
  const told = await kept(`warned:${user.id}`);
  if (told?.month === monthOf(day) && told.at <= Date.now()) return [];
  const at = new Date();
  at.setDate(at.getDate() + 1);
  at.setHours(9, 0, 0, 0);
  await keep(`warned:${user.id}`, { month: monthOf(day), at: at.getTime() });
  return [{ title: "Spendly", body: t(RUNS_OUT[ahead.kind], { day: showDay(ahead.runsOut, words().locale, { day: "numeric", month: "short" }) }), at, to: "/advisor" }];
}

/** Whether the phone lets Spendly show notifications. It is asked when that is still open. */
export async function mayNotify() {
  let { display } = await LocalNotifications.checkPermissions();
  if (display.startsWith("prompt")) ({ display } = await LocalNotifications.requestPermissions());
  return display === "granted";
}

/** Replaces what was planned before. Amounts stay out, because reminders show on a locked screen. */
async function plan({ user, rows: stored, settings, budget }) {
  const rows = withHelpers(stored, today());
  const { notifications: old } = await LocalNotifications.getPending();
  if (old.length) await LocalNotifications.cancel({ notifications: old.map(({ id }) => ({ id })) });
  const due = user ? reminders({ bills: rows.bills, subscriptions: rows.subscriptions, cards: rows.creditcards, renewals: rows.renewals, wishes: rows.wishes }, settings, new Date()) : [];
  const list = [...(await warning({ user, rows, settings, budget })), ...due.map((x) => ({ ...x, title: x.name, body: text(x) }))];
  if (user && (await kept(`evening:${user.id}`))) for (const at of evenings(stored, new Date())) list.push({ title: "Spendly", body: t("Did you spend something today? Writing it down takes a few seconds."), at, to: "/", add: true });
  if (!list.length) return;
  if (!(await mayNotify())) return;
  await LocalNotifications.schedule({ notifications: list.map((x, i) => ({ id: i + 1, title: x.title, body: x.body, isExactNotification: false, schedule: { at: x.at }, extra: { to: x.to, ...(x.add && { add: true }) } })) });
}

export function start(store, go) {
  let timer;
  let seen;
  let work = Promise.resolve();
  const look = () => {
    const now = store.get();
    const same = seen && ["bills", "subscriptions", "creditcards", "expenses", "income", "helpers", "renewals", "wishes"].every((k) => seen.rows[k] === now.rows[k]) && seen.budget === now.budget && seen.settings === now.settings && seen.user === now.user;
    if (same) return;
    seen = now;
    clearTimeout(timer);
    timer = setTimeout(() => { work = work.then(() => plan(store.get())).catch((error) => console.warn("Reminders are not available", error)); }, 1500);
  };
  const stopLooking = store.listen(look);
  look();
  const undoable = (text, { stored }) => {
    const undo = async () => { for (const { table, id } of stored) await store.actions.remove(table, { id }); };
    toast(text, { undo: () => undo().catch((error) => toast(say(error))) });
  };
  const widget = createWidget({
    store, phone: Widget, day: today, words, pictureOf: emojiOf,
    isHidden: async (id) => !((await kept(`widgetamount:${id}`)) ?? !hasPin()),
    onAdded: (result) => undoable(t("Added from the widget: {count}", { count: result.stored.length }), result), onFailed: (error) => toast(say(error)),
  });
  const stopWidget = widget.start();
  const again = () => { seen = null; look(); widget.now(); }; // the evening reminder, the PIN or the amount on the widget was switched on or off
  addEventListener("planagain", again);
  // The clock and the battery sign have to be readable on both backgrounds.
  const root = document.documentElement;
  const bars = () => SystemBars.setStyle({ style: root.dataset.look === "light" ? SystemBarsStyle.Light : SystemBarsStyle.Dark }).catch(() => {});
  const watchLook = new MutationObserver(bars);
  watchLook.observe(root, { attributeFilter: ["data-look"] });
  bars();
  const caught = createCaught({ store, phone: Notices, loadAi, keep, kept, onAdded: (result) => undoable(t("Added from notifications: {count}", { count: result.stored.length }), result) });
  putCaught(caught);
  const stopCatching = caught.start();
  const back = () => { if (document.hidden) widget.now(); else { caught.look(); widget.take(); widget.now(); } };
  document.addEventListener("visibilitychange", back);
  const forget = () => Shared.forgetPhotos().catch(() => {}); // photos of bills are not kept
  addEventListener("picturedone", forget);
  // Back from Google. When the phone closed Spendly in the meantime, the address is what opened it.
  const returned = ({ url } = {}) => { if (url) client.google.finish(url).catch((error) => toast(authText(t, error))); };
  App.getLaunchUrl().then(returned).catch(() => {});
  const handles = [
    App.addListener("appUrlOpen", returned),
    Notices.addListener("caught", caught.look),
    Widget.addListener("added", widget.take),
    App.addListener("backButton", ({ canGoBack }) => {
      const dialog = [...document.querySelectorAll("dialog[open]")].at(-1);
      if (dialog) dialog.dispatchEvent(new Event("cancel", { cancelable: true }));
      else if (canGoBack && location.pathname !== "/") history.back();
      else App.exitApp();
    }),
    Shared.addListener("shared", ({ text }) => openAdd("talk", text)),
    LocalNotifications.addListener("localNotificationActionPerformed", ({ notification: { extra } }) => { if (extra?.to) go(extra.to); if (extra?.add) openAdd("expenses"); }),
  ];
  return () => { stopLooking(); stopCatching(); stopWidget(); document.removeEventListener("visibilitychange", back); removeEventListener("picturedone", forget); removeEventListener("planagain", again); clearTimeout(timer); watchLook.disconnect(); for (const h of handles) h.then((x) => x.remove()); };
}

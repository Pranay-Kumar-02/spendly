// A pretend Android phone for the browser checks: it runs in the page and answers like the app's own plugins.
// Usage: await page.addInitScript(phone, { notices: [...], allowed: true })
export function phone({ notices = [], allowed = true, notify = false, pin = true } = {}) {
  const load = () => JSON.parse(localStorage.getItem("pretend-phone")) || { on: false, notices };
  const change = (value) => localStorage.setItem("pretend-phone", JSON.stringify({ ...load(), ...value }));
  const listeners = {};
  const answers = {
    Notices: {
      state: () => ({ available: true, allowed: sessionStorage.getItem("allowed") ? true : allowed, on: load().on }),
      turn: ({ on }) => change({ on, ...(!on && { notices: [] }) }),
      open: () => sessionStorage.setItem("allowed", "1"),
      list: () => ({ items: load().on ? load().notices : [] }),
      done: ({ ids }) => change({ notices: load().notices.filter((x) => !ids.includes(x.id)) }),
    },
    Shared: { forgetPhotos: () => { window.photosForgotten = (window.photosForgotten || 0) + 1; } },
    Widget: {
      state: () => ({ placed: Boolean(load().placed), can: pin }),
      pin: () => { change({ placed: pin }); return { asked: pin }; },
      show: ({ data }) => change({ widget: data || null }),
      list: () => ({ items: load().typed || [] }),
      done: ({ ids }) => change({ typed: (load().typed || []).filter((x) => !ids.includes(x.id)) }),
    },
    Finger: { state: () => ({ ready: true }), ask: () => ({ ok: sessionStorage.getItem("finger") !== "no" }) },
    App: { getLaunchUrl: () => ({ url: sessionStorage.getItem("launched-by") || undefined }) },
    Share: { share: ({ text }) => { window.shared = text; } },
    LocalNotifications: { getPending: () => ({ notifications: [] }), checkPermissions: () => ({ display: notify ? "granted" : "denied" }), schedule: ({ notifications }) => { window.planned = notifications; } },
  };
  const names = { Notices: ["state", "turn", "open", "list", "done"], Widget: ["state", "pin", "show", "list", "done"], LocalNotifications: ["getPending", "checkPermissions", "schedule", "cancel"], App: ["exitApp", "getLaunchUrl"], Share: ["share"], Shared: ["forgetPhotos"], Finger: ["state", "ask"], SystemBars: ["setStyle"], Speech: ["listen"] };
  window.androidBridge = {};
  window.Capacitor = {
    PluginHeaders: Object.entries(names).map(([name, list]) => ({ name, methods: [...list.map((x) => ({ name: x, rtype: "promise" })), { name: "addListener", rtype: "callback" }, { name: "removeListener" }] })),
    nativePromise: async (plugin, method, options) => answers[plugin]?.[method]?.(options || {}) ?? {},
    nativeCallback: (plugin, _method, { eventName }, run) => { listeners[`${plugin}.${eventName}`] = run; return "1"; },
  };
  window.pretendWidget = (one) => { change({ typed: [...(load().typed || []), one] }); listeners["Widget.added"]?.({}); };
  window.onTheWidget = () => load().widget;
  window.pretendOpen = (url) => listeners["App.appUrlOpen"]?.({ url });
  window.pretendNotice = (one) => { change({ notices: [...load().notices, one] }); listeners["Notices.caught"]?.({}); };
}

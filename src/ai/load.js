// The model and the code around it are loaded once, when the person starts to type. Both are part of the
// app and kept for offline use, so nothing is sent anywhere.
let ready;
export const loadAi = () => (ready ??= Promise.all([import("./talk.js"), import("./model.json")]).then(
  ([{ understand, understandMessages, understandNotice, understandBill, understandLines, asks, reply, learn, makeSorter }, model]) => ({ understand, understandMessages, understandNotice, understandBill, understandLines, asks, reply, learn, sort: makeSorter(model.default) }),
  (error) => { ready = undefined; throw error; },
));

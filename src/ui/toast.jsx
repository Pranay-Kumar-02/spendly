import { useEffect, useRef, useSyncExternalStore } from "react";
import { useT } from "../i18n/index.js";
import { Icon } from "./icons.jsx";
import { rise } from "./motion.js";

let list = [];
let next = 1;
const listeners = new Set();
const set = (value) => { list = value; listeners.forEach((f) => f()); };
export const dismiss = (id) => set(list.filter((x) => x.id !== id));

/** A short message. With `undo`, it stays longer and has a button. */
export function toast(text, { undo } = {}) {
  const id = next++;
  set([...list.slice(-1), { id, text, undo }]);
  setTimeout(() => dismiss(id), undo ? 8000 : 4000);
}

function Toast({ item }) {
  const t = useT();
  const node = useRef(null);
  useEffect(() => rise(node.current), []);
  return (
    <div className="toast" ref={node}>
      <span>{item.text}</span>
      {item.undo && <button type="button" onClick={() => { dismiss(item.id); item.undo(); }}>{t("Undo")}</button>}
      <button type="button" className="icon-button" onClick={() => dismiss(item.id)} aria-label={t("Close")}><Icon name="close" /></button>
    </div>
  );
}
export function Toasts() {
  const items = useSyncExternalStore((f) => { listeners.add(f); return () => listeners.delete(f); }, () => list);
  return <div className="toasts" role="status" aria-live="polite">{items.map((item) => <Toast key={item.id} item={item} />)}</div>;
}

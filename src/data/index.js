import { useEffect, useState, useSyncExternalStore } from "react";
import { connect, storedUser } from "./client.js";
import { keep, kept } from "./device.js";
import { createStore } from "./store.js";

export const client = connect();
export const store = createStore(client, { storedUser });
export const actions = store.actions;

/** Reads one part of the data. The screen draws again only when that part changes. */
export const useData = (pick) => useSyncExternalStore(store.listen, () => pick(store.get()));
export const useRows = (table) => useData((s) => s.rows[table]);
/** Something small that stays on this device until the person signs out. The third value says whether the device was asked already. */
export function useKept(name, start) {
  const key = `${name}:${useData((s) => s.user?.id)}`;
  const [value, setValue] = useState(start);
  const [asked, setAsked] = useState(false);
  useEffect(() => { let here = true; kept(key).then((x) => { if (!here) return; if (x !== undefined) setValue(x); setAsked(true); }); return () => { here = false; }; }, [key]);
  return [value, (next) => { setValue(next); return keep(key, next); }, asked];
}

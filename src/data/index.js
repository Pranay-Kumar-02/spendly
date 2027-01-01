import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { connect, storedUser } from "./client.js";
import { keep, kept } from "./device.js";
import { createStore } from "./store.js";

export const client = connect();
export const store = createStore(client, { storedUser });
export const actions = store.actions;

/** Reads one part of the data. The screen draws again only when that part changes. */
export const useData = (pick) => useSyncExternalStore(store.listen, () => pick(store.get()));
/** What the person is called: the name from Settings, from the new account, or from Google. */
export const myName = ({ settings, user }) => settings.display_name || user?.user_metadata?.display_name || user?.user_metadata?.full_name || "";
export const useRows = (table) => useData((s) => s.rows[table]);
/** Something small that stays on this device until the person signs out. The third value says whether the device was asked already. */
const readers = new Map(); // key -> the places that show it, so all of them follow a change at once
export function useKept(name, start) {
  const key = `${name}:${useData((s) => s.user?.id)}`;
  const [value, setValue] = useState(start);
  const touched = useRef(false); // a tap counts more than what is still being read
  const [asked, setAsked] = useState(false);
  useEffect(() => { let here = true; touched.current = false; kept(key).then((x) => { if (!here) return; if (x !== undefined && !touched.current) setValue(x); setAsked(true); }); return () => { here = false; }; }, [key]);
  useEffect(() => {
    const take = (next) => { touched.current = true; setValue(next); };
    if (!readers.has(key)) readers.set(key, new Set());
    readers.get(key).add(take);
    return () => readers.get(key).delete(take);
  }, [key]);
  return [value, (next) => { touched.current = true; setValue(next); readers.get(key)?.forEach((take) => take(next)); return keep(key, next); }, asked];
}

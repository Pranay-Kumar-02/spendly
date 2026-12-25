import { useSyncExternalStore } from "react";
import { connect, storedUser } from "./client.js";
import { createStore } from "./store.js";

export const client = connect();
export const store = createStore(client, { storedUser });
export const actions = store.actions;

/** Reads one part of the data. The screen draws again only when that part changes. */
export const useData = (pick) => useSyncExternalStore(store.listen, () => pick(store.get()));
export const useRows = (table) => useData((s) => s.rows[table]);

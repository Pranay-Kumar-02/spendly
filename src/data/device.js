// A small key-value store in IndexedDB, for reading and adding entries without a connection.
const memory = new Map(); // used where the browser blocks IndexedDB, for example some private windows

let opening;
let ready; // the open database
const open = () =>
  (opening ??= new Promise((done) => {
    if (typeof indexedDB === "undefined") return done(null);
    const request = indexedDB.open("spendly", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("kept");
    request.onsuccess = () => done((ready = request.result));
    request.onerror = () => done(null);
  }));

async function run(mode, work) {
  const db = ready ?? (await open()); // once it is open, a change starts in the same moment
  if (!db) return undefined;
  return new Promise((done, fail) => {
    const change = db.transaction("kept", mode);
    const request = work(change.objectStore("kept"));
    change.commit?.(); // the browser finishes it by itself, also when the page is closed right after a tap
    change.oncomplete = () => done(request.result);
    change.onerror = change.onabort = () => fail(change.error);
  });
}

export async function keep(key, value) {
  // IndexedDB makes its own copy. A second one in the memory takes time, so there is one only while it may be needed.
  if (!ready) memory.set(key, structuredClone(value));
  const done = await run("readwrite", (store) => store.put(value, key)).catch(() => undefined);
  if (done === undefined) memory.set(key, structuredClone(value)); else memory.delete(key);
}
export async function kept(key) {
  return structuredClone(memory.get(key)) ?? run("readonly", (store) => store.get(key)).catch(() => undefined);
}
export async function forgetAll() {
  memory.clear();
  await run("readwrite", (store) => store.clear()).catch(() => {});
}

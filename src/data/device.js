// A small key-value store in IndexedDB, for reading and adding entries without a connection.
const memory = new Map(); // used where the browser blocks IndexedDB, for example some private windows

let opening;
const open = () =>
  (opening ??= new Promise((done) => {
    if (typeof indexedDB === "undefined") return done(null);
    const request = indexedDB.open("spendly", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("kept");
    request.onsuccess = () => done(request.result);
    request.onerror = () => done(null);
  }));

async function run(mode, work) {
  const db = await open();
  if (!db) return undefined;
  return new Promise((done, fail) => {
    const change = db.transaction("kept", mode);
    const request = work(change.objectStore("kept"));
    change.oncomplete = () => done(request.result);
    change.onerror = change.onabort = () => fail(change.error);
  });
}

export async function keep(key, value) {
  memory.set(key, structuredClone(value));
  await run("readwrite", (store) => store.put(value, key)).catch(() => {});
}
export async function kept(key) {
  return (await run("readonly", (store) => store.get(key)).catch(() => undefined)) ?? structuredClone(memory.get(key));
}
export async function forgetAll() {
  memory.clear();
  await run("readwrite", (store) => store.clear()).catch(() => {});
}

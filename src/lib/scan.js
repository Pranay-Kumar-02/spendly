// Asks the worker to read a picture. It is started for the first picture and put away when nobody scans for a while.
let worker;
let count = 0;
let idle;
const open = new Map();

function start() {
  worker = new Worker(new URL("../ai/eyes.worker.js", import.meta.url), { type: "module" });
  const fail = (reason) => { for (const { reject } of open.values()) reject(new Error(reason)); open.clear(); stop(); };
  worker.onmessage = ({ data: { id, rows, error, state } }) => {
    const wait = open.get(id);
    if (!wait) return;
    if (state) { wait.tell?.(state); return; }
    open.delete(id);
    if (error) wait.reject(new Error(error)); else wait.resolve(rows);
    if (!open.size) idle = setTimeout(stop, 60000); // the models take memory
  };
  worker.onerror = () => fail("worker");
}
function stop() { clearTimeout(idle); worker?.terminate(); worker = undefined; }

/** Gives the rows of writing in the picture, from top to bottom. */
export function readPicture(file, tell) {
  clearTimeout(idle);
  if (!worker) start();
  return new Promise((resolve, reject) => { const id = ++count; open.set(id, { resolve, reject, tell }); worker.postMessage({ id, file }); });
}

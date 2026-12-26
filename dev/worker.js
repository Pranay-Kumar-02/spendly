// The service worker: it opens Spendly without a connection. Only the app's own files are kept here,
// never answers from the database or the server.
const CACHE = `spendly-${__VERSION__}`;
const FILES = __FILES__;

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES.map((url) => new Request(url, { cache: "reload" })))));
});
self.addEventListener("activate", (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

/** The newest page when the network answers within three seconds, else the kept one. */
async function page(request) {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), 3000);
  try {
    const answer = await fetch(request.url, { signal: stop.signal });
    if (answer.ok) return answer;
  } catch { /* offline or slow */ } finally { clearTimeout(timer); }
  return (await caches.match("/")) || fetch(request);
}
async function file(request) {
  const kept = await caches.match(request);
  if (kept) return kept;
  const answer = await fetch(request);
  // A missing file is answered with the page itself; that must not be kept under the file's name.
  if (answer.ok && !(answer.headers.get("content-type") || "").includes("text/html")) (await caches.open(CACHE)).put(request, answer.clone());
  return answer;
}
/** A text shared from another app. It stays on the device: the part after # is never sent to a server. */
async function shared(request) {
  const form = await request.formData();
  const text = ["title", "text", "url"].map((name) => form.get(name)).filter((x) => typeof x === "string" && x.trim()).join("\n").slice(0, 4000);
  return Response.redirect(`/?add=talk#text=${encodeURIComponent(text)}`, 303);
}
self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method === "POST" && url.origin === location.origin && url.pathname === "/share") { event.respondWith(shared(request)); return; }
  if (request.method !== "GET" || url.origin !== location.origin || url.pathname.startsWith("/api/") || url.pathname === "/sw.js") return;
  event.respondWith(request.mode === "navigate" ? page(request) : file(request));
});

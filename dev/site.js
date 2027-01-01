// Serves the built site and the server functions as Vercel does, for checks on this computer.
import { createServer } from "node:http";
import { existsSync, readFileSync, statSync } from "node:fs";
import { extname, join } from "node:path";
import { Readable } from "node:stream";

const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".webmanifest": "application/manifest+json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".ico": "image/x-icon", ".woff2": "font/woff2" };

process.env.RELEASES_URL ??= "http://127.0.0.1:9/releases"; // the checks do not ask GitHub

export function serve(root, { headers = [] } = {}) {
  return createServer(async (req, res) => {
    const { pathname } = new URL(req.url, "http://localhost");
    const api = /^\/api\/([a-z]+)$/.exec(pathname);
    if (api && existsSync(join("api", `${api[1]}.js`))) {
      const handlers = await import(`../api/${api[1]}.js`);
      const reply = await handlers[req.method](new Request(`http://localhost${req.url}`, { method: req.method, headers: req.headers, ...(req.method === "POST" && { body: Readable.toWeb(req), duplex: "half" }) }));
      res.writeHead(reply.status, Object.fromEntries(reply.headers)).end(Buffer.from(await reply.arrayBuffer()));
      return;
    }
    let file = join(root, decodeURIComponent(pathname));
    if (!file.startsWith(join(root)) || !existsSync(file) || statSync(file).isDirectory()) file = join(root, "index.html");
    const own = Object.fromEntries(headers.filter((h) => new RegExp(`^${h.source}$`).test(pathname)).flatMap((h) => h.headers.map((x) => [x.key, x.value])));
    res.writeHead(200, { "content-type": TYPES[extname(file)] || "application/octet-stream", ...own }).end(readFileSync(file));
  });
}

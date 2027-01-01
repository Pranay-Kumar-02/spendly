// A stand-in for Supabase that runs on this computer, for development and tests.
// It is a real Postgres (PGlite) behind the parts of the Supabase API that Spendly uses,
// so row-level security and constraints behave as they do online. Nothing leaves the machine.
import { createServer } from "node:http";
import { createHash, createHmac, randomUUID, scryptSync, timingSafeEqual } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";

const SECRET = "stand-in-only-not-a-real-secret";
const MAX_ROWS = 1000; // Supabase's default limit for one request
const HOUR = 3600;
const MIGRATIONS = new URL("../../supabase/migrations/", import.meta.url);

const base64 = (value) => Buffer.from(value).toString("base64url");
const sign = (text) => createHmac("sha256", SECRET).update(text).digest("base64url");

const makeToken = (user) => {
  const now = Math.floor(Date.now() / 1000);
  const body = `${base64('{"alg":"HS256","typ":"JWT"}')}.${base64(
    JSON.stringify({ sub: user.id, email: user.email, role: "authenticated", aud: "authenticated", iat: now, exp: now + HOUR }),
  )}`;
  return `${body}.${sign(body)}`;
};

export const readToken = (header) => {
  const [head, body, mark] = (header || "").replace(/^Bearer /, "").split(".");
  if (!mark || sign(`${head}.${body}`) !== mark) return null;
  const claims = JSON.parse(Buffer.from(body, "base64url"));
  return claims.exp > Date.now() / 1000 ? claims : null;
};

const hash = (password, salt = randomUUID()) => `${salt}:${scryptSync(password, salt, 32).toString("hex")}`;
const matches = (password, stored) => {
  const [salt, value] = stored.split(":");
  return timingSafeEqual(Buffer.from(value, "hex"), scryptSync(password, salt, 32));
};

const AUTH = `
  create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
  create schema auth;
  create table auth.users (
    id uuid primary key default gen_random_uuid(), email text unique not null, password text, providers text[] not null default '{email}', confirmed boolean not null default true,
    data jsonb not null default '{}', created_at timestamptz not null default now()
  );
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claims', true)::jsonb ->> 'sub', '')::uuid $$;
  grant usage on schema auth, public to anon, authenticated, service_role;
  grant execute on function auth.uid() to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
`;

class ApiError extends Error {
  constructor(status, message, code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const name = (text) => {
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(text)) throw new ApiError(400, `bad name ${text}`);
  return `"${text}"`;
};

export async function createBackend({ schema, latency = 0 } = {}) {
  const db = new PGlite();
  await db.exec(AUTH);
  if (schema !== undefined) await db.exec(schema);
  else
    for (const file of (await readdir(MIGRATIONS)).filter((f) => f.endsWith(".sql")).sort())
      await db.exec(await readFile(new URL(file, MIGRATIONS), "utf8"));

  const refresh = new Map();
  const log = []; // every request, for tests that count them
  let down = false;

  const publicUser = (row) => ({
    id: row.id, aud: "authenticated", role: "authenticated", email: row.email,
    email_confirmed_at: row.created_at, confirmed_at: row.created_at, created_at: row.created_at,
    app_metadata: { provider: row.providers[0], providers: row.providers }, user_metadata: row.data, identities: [],
  });
  const session = (row) => {
    const token = randomUUID();
    refresh.set(token, row.id);
    return {
      access_token: makeToken(row), refresh_token: token, token_type: "bearer",
      expires_in: HOUR, expires_at: Math.floor(Date.now() / 1000) + HOUR, user: publicUser(row),
    };
  };
  const userBy = async (column, value) =>
    (await db.query(`select * from auth.users where ${column} = $1`, [value])).rows[0];

  // Like the live server with "Confirm email" switched on: no session before the code from the email was entered.
  // The made-up people of the checks skip that with the header x-confirmed.
  // In place of Google: a page with one button for each made-up person in `google`. Empty means that it is switched off.
  const google = [];
  const tickets = new Map(); // one-time code -> { email, challenge }
  const askGoogle = (url) => {
    const back = (said) => `${url.searchParams.get("redirect_to")}?${new URLSearchParams(said)}`;
    const link = (to, label) => `<p><a href="${to.replace(/&/g, "&amp;")}">${label}</a></p>`;
    return `<!doctype html><title>Stand-in for Google</title><h1>Choose an account</h1>${google.map(({ email }) => {
      const code = randomUUID();
      tickets.set(code, { email, challenge: url.searchParams.get("code_challenge") });
      return link(back({ code }), email);
    }).join("")}${link(back({ error: "access_denied", error_description: "The person said no" }), "Cancel")}`;
  };
  const codes = new Map(); // email -> { code, type }, in place of a mailbox
  const post = (email, type) => codes.set(email, { type, code: String(Math.floor(100000 + Math.random() * 900000)) });
  async function auth(path, url, body, claims, confirmed) {
    if (path === "signup") {
      const known = await userBy("email", body.email);
      if (known && (known.confirmed || confirmed)) { if (confirmed) throw new ApiError(422, "User already registered", "user_already_exists"); return { id: randomUUID(), email: body.email, identities: [] }; } // nobody learns who has an account
      const { rows } = known ? { rows: [known] } : await db.query("insert into auth.users (email, password, data, confirmed) values ($1, $2, $3, $4) returning *", [
        body.email, hash(body.password), JSON.stringify(body.data || {}), Boolean(confirmed),
      ]);
      if (confirmed) return session(rows[0]);
      post(body.email, "signup");
      return publicUser(rows[0]);
    }
    if (path === "verify") {
      const sent = codes.get(body.email);
      if (!sent || sent.code !== body.token || sent.type !== body.type) throw new ApiError(403, "Token has expired or is invalid", "otp_expired");
      codes.delete(body.email);
      const { rows } = await db.query("update auth.users set confirmed = true where email = $1 returning *", [body.email]);
      return session(rows[0]);
    }
    if (path === "recover") { if (await userBy("email", body.email)) post(body.email, "recovery"); return {}; }
    if (path === "resend") { const row = await userBy("email", body.email); if (row && !row.confirmed) post(body.email, "signup"); return {}; }
    if (path === "settings") return { external: { email: true, google: google.length > 0 }, mailer_autoconfirm: false };
    if (path === "token" && url.searchParams.get("grant_type") === "pkce") {
      const ticket = tickets.get(body.auth_code);
      tickets.delete(body.auth_code);
      if (!ticket || createHash("sha256").update(body.code_verifier).digest("base64url") !== ticket.challenge) throw new ApiError(400, "code challenge does not match previously saved code verifier", "bad_code_verifier");
      const known = await userBy("email", ticket.email);
      const { name: full } = google.find((x) => x.email === ticket.email);
      const data = JSON.stringify({ full_name: full, name: full, email: ticket.email, avatar_url: "https://example.test/picture" });
      // An account whose email was confirmed gets Google as a second way in. One that nobody confirmed loses its password.
      const { rows } = known
        ? await db.query("update auth.users set data = data || $1, password = case when confirmed then password end, providers = case when 'google' = any(providers) then providers when confirmed then providers || '{google}'::text[] else '{google}' end, confirmed = true where id = $2 returning *", [data, known.id])
        : await db.query("insert into auth.users (email, data, providers) values ($1, $2, '{google}') returning *", [ticket.email, data]);
      return session(rows[0]);
    }
    if (path === "token") {
      if (url.searchParams.get("grant_type") === "refresh_token") {
        const id = refresh.get(body.refresh_token);
        if (!id) throw new ApiError(400, "Invalid Refresh Token", "refresh_token_not_found");
        refresh.delete(body.refresh_token);
        const owner = await userBy("id", id);
        if (!owner) throw new ApiError(400, "Invalid Refresh Token", "refresh_token_not_found");
        return session(owner);
      }
      const row = await userBy("email", body.email);
      if (!row?.password || !matches(body.password, row.password))
        throw new ApiError(400, "Invalid login credentials", "invalid_credentials");
      if (!row.confirmed) throw new ApiError(400, "Email not confirmed", "email_not_confirmed");
      return session(row);
    }
    if (path === "logout") return undefined;
    if (path === "health") return { name: "stand-in" };
    if (path === "user") {
      if (!claims) throw new ApiError(401, "Not signed in", "no_authorization");
      if (!(await userBy("id", claims.sub))) throw new ApiError(403, "User from sub claim in JWT does not exist", "user_not_found");
      if (body?.password) await db.query("update auth.users set password = $1 where id = $2", [hash(body.password), claims.sub]);
      if (body?.data) await db.query("update auth.users set data = data || $1 where id = $2", [JSON.stringify(body.data), claims.sub]);
      return publicUser(await userBy("id", claims.sub));
    }
    throw new ApiError(404, "Not found");
  }

  const types = new Map();
  const typeOf = async (table, column) => {
    if (!types.has(table)) {
      const { rows } = await db.query(
        `select attname, format_type(atttypid, atttypmod) as type from pg_attribute
         where attrelid = to_regclass($1) and attnum > 0 and not attisdropped`, [`public.${name(table)}`]);
      types.set(table, new Map(rows.map((r) => [r.attname, r.type])));
    }
    const known = types.get(table);
    if (!known.size) throw new ApiError(404, `Could not find the table 'public.${table}' in the schema cache`, "PGRST205");
    if (!known.has(column))
      throw new ApiError(400, `Could not find the '${column}' column of '${table}' in the schema cache`, "PGRST204");
    return known.get(column);
  };

  async function rest(req, url, table, body, claims) {
    const asUser = (work) =>
      db.transaction(async (tx) => {
        await tx.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify(claims || {})]);
        await tx.exec(`set local role ${claims ? "authenticated" : "anon"}`);
        return work(tx);
      });
    const rows = (tx, sql, values) =>
      tx.query(`with r as (${sql}) select coalesce(json_agg(r), '[]')::text as body from r`, values).then((x) => JSON.parse(x.rows[0].body));

    if (table.startsWith("rpc/")) {
      const args = Object.keys(body || {});
      const known = await db.query("select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname = $1", [table.slice(4)]);
      if (!known.rows.length) throw new ApiError(404, `Could not find the function public.${table.slice(4)} in the schema cache`, "PGRST202");
      const call = `select public.${name(table.slice(4))}(${args.map((a, i) => `${name(a)} => $${i + 1}`)}) as value`;
      return { data: await asUser((tx) => tx.query(call, args.map((a) => body[a])).then((x) => x.rows[0].value)) };
    }

    const prefer = req.headers.prefer || "";
    const values = [];
    const where = [];
    for (const [key, text] of url.searchParams) {
      if (["select", "order", "limit", "offset", "on_conflict", "columns"].includes(key)) continue;
      const [, op, value] = /^(\w+)\.(.*)$/s.exec(text) || [];
      const type = await typeOf(table, key);
      const compare = { eq: "=", neq: "<>", gt: ">", gte: ">=", lt: "<", lte: "<=" }[op];
      if (op === "is" && value === "null") where.push(`${name(key)} is null`);
      else if (op === "in") {
        values.push(value.slice(1, -1).split(",").map((v) => v.replace(/^"|"$/g, "")));
        where.push(`${name(key)}::text = any($${values.length}::text[])`);
      } else if (compare) {
        values.push(value);
        where.push(`${name(key)} ${compare} $${values.length}::text::${type}`);
      } else throw new ApiError(400, `the stand-in does not know the filter ${text}`);
    }
    const filter = where.length ? ` where ${where.join(" and ")}` : "";
    const back = prefer.includes("return=representation");
    const target = `public.${name(table)}`;

    if (req.method === "GET" || req.method === "HEAD") {
      const wanted = (url.searchParams.get("select") || "*").split(",").map((c) => c.trim());
      for (const c of wanted) if (c !== "*") await typeOf(table, c);
      await typeOf(table, wanted[0] === "*" ? "id" : wanted[0]);
      const order = (url.searchParams.get("order") || "").split(",").filter(Boolean).map((o) => {
        const [column, ...rest] = o.split(".");
        return `${name(column)} ${rest.includes("desc") ? "desc" : "asc"}${rest.includes("nullslast") ? " nulls last" : ""}`;
      });
      for (const o of order) await typeOf(table, /"(\w+)"/.exec(o)[1]);
      const limit = Math.min(Number(url.searchParams.get("limit") || MAX_ROWS), MAX_ROWS);
      const offset = Number(url.searchParams.get("offset") || 0);
      const data = await asUser((tx) => rows(tx,
        `select ${wanted.map((c) => (c === "*" ? "*" : name(c)))} from ${target}${filter}${order.length ? ` order by ${order}` : ""} limit ${limit} offset ${offset}`, values));
      return { data };
    }
    if (req.method === "POST") {
      const list = Array.isArray(body) ? body : [body];
      const columns = [...new Set(list.flatMap(Object.keys))];
      for (const c of columns) await typeOf(table, c);
      const names = columns.map(name);
      const conflict = (url.searchParams.get("on_conflict") || "id").split(",").map(name);
      const change = prefer.includes("resolution=merge-duplicates")
        ? ` on conflict (${conflict}) do update set ${names.map((c) => `${c} = excluded.${c}`)}`
        : prefer.includes("resolution=ignore-duplicates") ? ` on conflict (${conflict}) do nothing` : "";
      const sql = `insert into ${target} (${names}) select ${names} from json_populate_recordset(null::${target}, $1::json)${change}`;
      const data = await asUser((tx) => (back ? rows(tx, `${sql} returning *`, [JSON.stringify(list)]) : tx.query(sql, [JSON.stringify(list)]).then(() => undefined)));
      return { status: 201, data };
    }
    if (req.method === "PATCH") {
      const columns = Object.keys(body);
      for (const c of columns) await typeOf(table, c);
      values.push(JSON.stringify(body));
      const from = `json_populate_record(null::${target}, $${values.length}::json)`;
      const sql = `update ${target} set ${columns.map((c) => `${name(c)} = (select ${name(c)} from ${from})`)}${filter}`;
      const data = await asUser((tx) => (back ? rows(tx, `${sql} returning *`, values) : tx.query(sql, values).then(() => undefined)));
      return { data };
    }
    if (req.method === "DELETE") {
      const sql = `delete from ${target}${filter}`;
      const data = await asUser((tx) => (back ? rows(tx, `${sql} returning *`, values) : tx.query(sql, values).then(() => undefined)));
      return { data };
    }
    throw new ApiError(405, "Method not allowed");
  }

  const server = createServer(async (req, res) => {
    const send = (status, data, extra = {}) => {
      res.writeHead(status, {
        "content-type": "application/json", "access-control-allow-origin": "*", "access-control-allow-headers": "*",
        "access-control-allow-methods": "*", "access-control-expose-headers": "*", ...extra,
      });
      res.end(data === undefined ? undefined : JSON.stringify(data));
    };
    if (req.method === "OPTIONS") return send(200, undefined, { "access-control-allow-headers": req.headers["access-control-request-headers"] || "*" });
    if (down) return req.socket.destroy();
    const url = new URL(req.url, "http://localhost");
    let text = "";
    for await (const part of req) text += part;
    log.push({ method: req.method, path: url.pathname + url.search, body: text });
    if (latency) await new Promise((done) => setTimeout(done, latency));
    try {
      const body = text ? JSON.parse(text) : undefined;
      const claims = readToken(req.headers.authorization);
      if (url.pathname === "/auth/v1/authorize") { res.writeHead(200, { "content-type": "text/html" }); return res.end(askGoogle(url)); }
      if (url.pathname.startsWith("/auth/v1/")) {
        const data = await auth(url.pathname.slice(9), url, body, claims, Boolean(req.headers["x-confirmed"]));
        return send(data === undefined ? 204 : 200, data);
      }
      if (url.pathname.startsWith("/rest/v1/")) {
        const { status = 200, data } = await rest(req, url, url.pathname.slice(9), body, claims);
        if ((req.headers.accept || "").includes("vnd.pgrst.object")) {
          if (data?.length !== 1) return send(406, { code: "PGRST116", message: "Cannot coerce the result to a single JSON object", details: `The result contains ${data?.length} rows` });
          return send(status, data[0]);
        }
        return send(data === undefined ? (req.method === "POST" ? 201 : 204) : status, data);
      }
      return send(404, { message: "Not found" });
    } catch (error) {
      const status = error.status || (error.code === "42501" ? 403 : error.code === "23505" ? 409 : 400);
      return send(status, { code: error.code || "error", error_code: error.code, message: error.message, msg: error.message, details: null, hint: null });
    }
  });

  return {
    db, log, server, google, createToken: makeToken, codeFor: (email) => codes.get(email)?.code,
    setDown: (value) => { down = value; },
    forget: () => types.clear(), // after a test has changed a table
    listen: (port = 0) => new Promise((done) => server.listen(port, "127.0.0.1", () => done(`http://127.0.0.1:${server.address().port}`))),
    close: async () => { server.closeAllConnections(); await new Promise((done) => server.close(done)); await db.close(); },
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const backend = await createBackend();
  console.log(`Stand-in backend on ${await backend.listen(Number(process.env.PORT) || 54321)}`);
}

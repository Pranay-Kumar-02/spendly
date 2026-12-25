// Says whether the parts behind the app answer. A daily call also keeps the free database from being
// paused for having no visitors.
import { DATABASE, PUBLIC_KEY, ai } from "./_shared.js";

export async function GET() {
  let database = false;
  try {
    // Visitors may read nothing, so a refusal here is the normal answer. It still comes from the database.
    const reply = await fetch(`${DATABASE}/rest/v1/settings?select=id&limit=1`, { headers: { apikey: PUBLIC_KEY }, signal: AbortSignal.timeout(8000) });
    database = reply.status < 500 && (reply.headers.get("content-type") || "").includes("json");
  } catch { /* it did not answer */ }
  return Response.json({ database, advisor: Boolean(ai().key) }, {
    headers: { "cache-control": "public, max-age=0, s-maxage=60", "access-control-allow-origin": "*" },
  });
}

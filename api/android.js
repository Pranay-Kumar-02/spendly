// The newest version of the Android app that is published on GitHub, or null when there is none.
// GitHub forwards "latest" to the page of the newest release, and that address ends with its version.
const RELEASES = process.env.RELEASES_URL || "https://github.com/Pranay-Kumar-02/spendly/releases";

export async function GET() {
  let version = null;
  let known = false;
  try {
    const reply = await fetch(`${RELEASES}/latest`, { redirect: "manual", signal: AbortSignal.timeout(8000) });
    version = /\/releases\/tag\/v(\d+\.\d+\.\d+)$/.exec(reply.headers.get("location") || "")?.[1] ?? null;
    known = reply.status < 400;
  } catch { /* GitHub did not answer */ }
  return Response.json({ version, file: version && `${RELEASES}/download/v${version}/spendly.apk` }, {
    headers: { "cache-control": `public, max-age=0, s-maxage=${known ? 3600 : 60}`, "access-control-allow-origin": "*" },
  });
}

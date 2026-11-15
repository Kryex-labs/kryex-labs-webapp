import { getStatus } from "@/lib/status";

/* Atom feed of Kryex incidents and maintenance (kryexlabs.com/status/feed.xml): every current and recent one,
   newest update first. Feed readers and Slack's RSS app can follow it. */
export const revalidate = 60;

const SITE = "https://www.kryexlabs.com";
const x = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export async function GET() {
  const s = await getStatus();
  const items = s ? [...s.active, ...s.maintenance, ...s.history] : [];
  const updated = items.reduce((m, i) => (i.updates[0]?.at && i.updates[0].at > m ? i.updates[0].at : m), s?.generated_at || new Date().toISOString());
  const entries = items.map((i) => {
    const last = i.updates[0];
    const body = i.updates.map((u) => `<p><strong>${x(u.status)}</strong> (${x(u.at)}): ${x(u.body)}</p>`).join("");
    return `  <entry>
    <id>${SITE}/status/incidents/${i.id}</id>
    <title>${x(i.title)}</title>
    <link rel="alternate" href="${SITE}/status/incidents/${i.id}"/>
    <published>${x(i.started_at)}</published>
    <updated>${x(last?.at || i.started_at)}</updated>
    <content type="html">${x(body)}</content>
  </entry>`;
  }).join("\n");
  const xml = `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <id>${SITE}/status</id>
  <title>Kryex status</title>
  <subtitle>Incidents and maintenance affecting Kryex Code, sign-in, the Kryex models, the website and Kryex Admin.</subtitle>
  <link rel="alternate" href="${SITE}/status"/>
  <link rel="self" href="${SITE}/status/feed.xml"/>
  <updated>${x(updated)}</updated>
${entries}
</feed>
`;
  return new Response(xml, { headers: { "Content-Type": "application/atom+xml; charset=utf-8", "Cache-Control": "public, max-age=60" } });
}

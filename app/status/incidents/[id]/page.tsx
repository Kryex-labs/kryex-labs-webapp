import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { pageMeta } from "@/lib/seo";
import "../../status.css";
import Nav from "@/components/Nav";
import Footer from "@/components/Footer";
import { getIncident, fmtWhen, duration, STATUS_LABEL, IMPACT_LABEL } from "@/lib/status";

/* One incident or maintenance with its full timeline: kryexlabs.com/status/incidents/<id>. */
export const revalidate = 30;

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const inc = await getIncident(id);
  if (!inc || inc === "missing") return { title: { absolute: "Incident — Kryex Status" }, robots: { index: false } };
  const what = inc.kind === "maintenance" ? "Maintenance" : "Incident";
  return pageMeta({
    title: `${inc.title} — Kryex Status`,
    description: `${what}, ${STATUS_LABEL[inc.status] || inc.status.toLowerCase()}: ${inc.updates[0]?.body?.slice(0, 150) || inc.title}`,
    path: `/status/incidents/${inc.id}`,
    card: inc.title,
    kicker: `Kryex status · ${what}`,
  });
}

export default async function IncidentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const inc = await getIncident(id);
  if (inc === "missing") notFound();
  const done = !!inc && (inc.status === "resolved" || inc.status === "completed");

  return (
    <>
      <Nav />
      <main id="page-content" className="sp sp-detail">
        <div className="wrap sp-wrap" style={{ paddingTop: 120, paddingBottom: 120 }}>
          <Link className="sp-back" href="/status">← Kryex status</Link>
          {!inc ? (
            <p className="sp-empty">This incident can&apos;t be loaded right now. Try again in a moment, or see <Link href="/status">the status page</Link>.</p>
          ) : (
            <>
              <span className="sp-eyebrow">{inc.kind === "maintenance" ? "Maintenance" : "Incident"} · {STATUS_LABEL[inc.status] || inc.status}</span>
              <h1 className="sp-detail-title">{inc.title}</h1>
              <ul className="sp-facts">
                <li>Affects <b>{(inc.component_names || inc.components).join(", ") || "—"}</b></li>
                {inc.kind === "incident" && <li>Impact <b>{IMPACT_LABEL[inc.impact]}</b></li>}
                <li>{inc.kind === "maintenance" && inc.scheduled_for ? "Scheduled" : "Started"} <b>{fmtWhen(inc.scheduled_for || inc.started_at)}</b></li>
                {done && inc.resolved_at && <li>{inc.kind === "maintenance" ? "Completed" : "Resolved"} <b>{fmtWhen(inc.resolved_at)}</b> (after {duration(inc.started_at, inc.resolved_at)})</li>}
              </ul>
              <article className={`sp-incident im-${inc.kind === "maintenance" ? "maint" : inc.impact}`}>
                <ol className="sp-timeline">
                  {inc.updates.map((u, i) => (
                    <li key={i}>
                      <div className="sp-tl-head">
                        <span className={`sp-pill st-${u.status}`}>{STATUS_LABEL[u.status] || u.status}</span>
                        <time dateTime={u.at}>{fmtWhen(u.at)}</time>
                      </div>
                      <p>{u.body}</p>
                    </li>
                  ))}
                </ol>
              </article>
              <p className="sp-feed" style={{ marginTop: 28 }}>
                Want these by email? <Link href="/status#subscribe">Subscribe to status updates</Link>. Still having trouble? Write to{" "}
                <a href="mailto:support@kryexlabs.com">support@kryexlabs.com</a>.
              </p>
            </>
          )}
        </div>
      </main>
      <Footer />
    </>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { pageMeta } from "@/lib/seo";
import "./status.css";
import Nav from "@/components/Nav";
import Footer from "@/components/Footer";
import StatusMatrix from "@/components/status/StatusMatrix";
import TimeAgo from "@/components/status/TimeAgo";
import StatusSubscribe, { StatusNotice } from "@/components/status/StatusSubscribe";
import { getStatus, fmtWhen, duration, STATUS_LABEL, IMPACT_LABEL, type Incident } from "@/lib/status";

/* kryexlabs.com/status: is Kryex working right now, what happened, and how to hear about it.
   Data: kryex-cloud app/status_page.py (probed every 5 min; incidents posted by staff in Kryex Admin -> Status page).
   Rebuilt at most every 30 s; if Kryex's server can't be reached, the page says so plainly and still offers
   support and subscriptions. */
export const revalidate = 30;

export const metadata: Metadata = pageMeta({
  title: "Kryex Status — Live Status of Kryex Code, Sign-in and Models | Kryex",
  description:
    "Live status of Kryex: the Kryex Code desktop app, sign-in and accounts, the Kryex models, the website and Kryex Admin. Current incidents, 90-day uptime, past incidents, and email updates.",
  path: "/status",
  card: "Kryex status",
  kicker: "Status",
});

function Timeline({ inc }: { inc: Incident }) {
  return (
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
  );
}

export default async function StatusPage() {
  const s = await getStatus();
  const names = Object.fromEntries((s?.components || []).map((c) => [c.id, c.name]));
  const affects = (inc: Incident) => inc.components.map((c) => names[c] || c).join(", ");

  return (
    <>
      <Nav />
      <main id="page-content" className="sp">
        <div className="wrap sp-wrap">
          <StatusNotice />

          {/* ── Now ── */}
          <header className="sp-head">
            <span className="sp-eyebrow">Kryex status</span>
            {s ? (
              <h1 className={`sp-overall lv-${s.overall.state}`}>
                <span className="sp-dot sp-dot-lg" aria-hidden="true" />
                {s.overall.label}
              </h1>
            ) : (
              <h1 className="sp-overall lv-none"><span className="sp-dot sp-dot-lg" aria-hidden="true" />Live status is unavailable right now</h1>
            )}
            <p className="sp-sub-line">
              {s ? <>Updated {fmtWhen(s.generated_at)} · checked every 5 minutes</> : <>We couldn&apos;t reach Kryex&apos;s status service. If something isn&apos;t working, contact us below.</>}
            </p>
            <div className="sp-actions">
              <a className="btn btn-primary" href="#subscribe">Subscribe to updates</a>
              <a className="btn btn-outline" href="#support">Report a problem</a>
            </div>
          </header>

          {s && s.active.length > 0 && (
            <section className="sp-sec" aria-labelledby="sp-active">
              <h2 id="sp-active" className="sp-h2">Current incidents</h2>
              {s.active.map((inc) => (
                <article key={inc.id} className={`sp-incident im-${inc.impact}`}>
                  <div className="sp-inc-head">
                    <Link href={`/status/incidents/${inc.id}`} className="sp-inc-title">{inc.title}</Link>
                    <span className="sp-inc-meta">{affects(inc)} · {IMPACT_LABEL[inc.impact]} impact · since {fmtWhen(inc.started_at)}</span>
                  </div>
                  <Timeline inc={inc} />
                </article>
              ))}
            </section>
          )}

          {s && s.maintenance.length > 0 && (
            <section className="sp-sec" aria-labelledby="sp-maint">
              <h2 id="sp-maint" className="sp-h2">Scheduled maintenance</h2>
              {s.maintenance.map((m) => (
                <article key={m.id} className="sp-incident im-maint">
                  <div className="sp-inc-head">
                    <Link href={`/status/incidents/${m.id}`} className="sp-inc-title">{m.title}</Link>
                    <span className="sp-inc-meta">
                      {affects(m)} · {m.scheduled_for ? fmtWhen(m.scheduled_for) : "Time to be announced"}
                      {m.scheduled_until ? ` → ${fmtWhen(m.scheduled_until)}` : ""}
                    </span>
                  </div>
                  <Timeline inc={m} />
                </article>
              ))}
            </section>
          )}

          {/* ── Right now: one tile per system ── */}
          {s && (
            <section className="sp-sec" aria-labelledby="sp-now">
              <h2 id="sp-now" className="sp-h2">Right now</h2>
              <div className="sp-tiles">
                {s.components.map((c) => (
                  <div key={c.id} className={`sp-tile lv-${c.state}`}>
                    <span className="sp-tile-state"><span className="sp-dot" aria-hidden="true" />{c.label}</span>
                    <h3>{c.name}</h3>
                    <p>{c.description}</p>
                    <span className="sp-tile-when"><TimeAgo iso={c.checked_at} prefix="Checked " /></span>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* ── The last 90 days, every system in one picture ── */}
          {s && (
            <section className="sp-sec" aria-labelledby="sp-90">
              <div className="sp-h2-row">
                <h2 id="sp-90" className="sp-h2">Last 90 days</h2>
                <span className="sp-legend" aria-hidden="true">
                  <i className="lv-operational" />No problems <i className="lv-degraded" />Degraded <i className="lv-partial_outage" />Partial
                  <i className="lv-major_outage" />Major <i className="lv-none" />No data
                </span>
              </div>
              <StatusMatrix components={s.components} />
            </section>
          )}

          {/* ── History: every incident and maintenance on one timeline, by month ── */}
          {s && (
            <section className="sp-sec" aria-labelledby="sp-past">
              <h2 id="sp-past" className="sp-h2">History</h2>
              {s.history.length === 0 ? (
                <p className="sp-empty">No incidents in the last 90 days.</p>
              ) : (
                <div className="sp-hist">
                  {Object.entries(
                    s.history.reduce<Record<string, Incident[]>>((acc, inc) => {
                      const k = new Date(inc.started_at).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
                      (acc[k] ||= []).push(inc);
                      return acc;
                    }, {}),
                  ).map(([month, list]) => (
                    <div key={month} className="sp-hist-month">
                      <h3>{month}</h3>
                      <ol>
                        {list.map((inc) => (
                          <li key={inc.id} className={`im-${inc.kind === "maintenance" ? "maint" : inc.impact}`}>
                            <span className="sp-hist-dot" aria-hidden="true" />
                            <time dateTime={inc.started_at}>{fmtWhen(inc.started_at, false)}</time>
                            <Link href={`/status/incidents/${inc.id}`} className="sp-past-title">{inc.title}</Link>
                            <span className="sp-past-meta">
                              {affects(inc)}
                              {inc.kind === "incident" ? ` · ${IMPACT_LABEL[inc.impact]}` : " · Maintenance"}
                              {inc.resolved_at ? ` · ${inc.kind === "incident" ? "resolved" : "completed"} after ${duration(inc.started_at, inc.resolved_at)}` : ""}
                            </span>
                            {inc.updates[0] && <p>{inc.updates[0].body}</p>}
                          </li>
                        ))}
                      </ol>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* ── Subscribe + support ── */}
          <section className="sp-sec sp-two" aria-label="Updates and support">
            <div id="subscribe" className="sp-box">
              <h2 className="sp-h2">Get status updates by email</h2>
              <p className="sp-box-sub">We&apos;ll email you when something affects Kryex, every update while we work on it, and when it&apos;s fixed.</p>
              <StatusSubscribe />
              <p className="sp-feed"><a href="/status/feed.xml">Atom feed</a> for feed readers and Slack.</p>
            </div>
            <div id="support" className="sp-box">
              <h2 className="sp-h2">Something not working?</h2>
              <p className="sp-box-sub">If you&apos;re seeing a problem that isn&apos;t listed here, tell us. A person reads every report.</p>
              <ul className="sp-support">
                <li>
                  <strong>Email support</strong>
                  <span>What happened, when, and which Kryex Code version you&apos;re on.</span>
                  <a href="mailto:support@kryexlabs.com?subject=Kryex%20problem%20report">support@kryexlabs.com</a>
                </li>
                <li>
                  <strong>From Kryex Code</strong>
                  <span>Use the feedback button next to your name, bottom left. It goes straight to the Kryex team.</span>
                </li>
                <li>
                  <strong>Security issue</strong>
                  <span>Please report vulnerabilities privately.</span>
                  <Link href="/security/disclosure">Security disclosure</Link>
                </li>
                <li>
                  <strong>Kryex Enterprise customers</strong>
                  <span>Contact your Kryex Labs contact directly, or use the form.</span>
                  <Link href="/demo">Contact form</Link>
                </li>
              </ul>
            </div>
          </section>
        </div>
      </main>
      <Footer />
    </>
  );
}

"use client";

import Link from "next/link";
import { track } from "@vercel/analytics";
import * as I from "./Icons";
import CopyField from "./CopyField";
import RevealText from "./RevealText";
import { useReducedMotion, useReveal } from "./useReveal";
import { RELEASES_REPO_URL, type ReleaseInfo } from "@/lib/release";

/* ═══════════════════════════════════════════════════════════════════════
   The Windows download page body. Every fact on it comes from the
   `release` prop (live from the GitHub API, or the static fallback in
   lib/release.ts) — nothing about the installer is hard-coded here.

   Deliberately says only what's verifiably true: not code-signed yet,
   Windows 10/11 64-bit only, hosted on GitHub Releases. No claims about
   certifications, encryption, or resistance to reverse engineering. ══ */

function formatDate(iso: string | null) {
  if (!iso) return null;
  return new Date(iso).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });
}

/* Fire-and-forget: tells the server a download was clicked so it can email
   a notification (see app/api/download-notify). keepalive lets it finish
   even as the browser starts the download; a failure is silently ignored
   and can never affect the download itself. Only the version, whether it
   came from the live API, and where the visitor arrived from are sent —
   location and browser details are read server-side from request headers. */
function onDownloadClick(release: ReleaseInfo) {
  track("download_click", { version: release.version });
  try {
    fetch("/api/download-notify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        version: release.version,
        source: release.live ? "live" : "fallback",
        referrer: document.referrer,
      }),
      keepalive: true,
    }).catch(() => {});
  } catch {
    /* never block the download */
  }
}

const STEPS = [
  { title: "Download the installer", body: "Use the button above. The file is served from GitHub Releases." },
  { title: "Run it and accept the license", body: "The installer shows the End User License Agreement — read it, then agree to continue." },
  {
    title: "If Windows says “unknown publisher”",
    body: "This early build isn't code-signed yet. Click More info, then Run anyway.",
  },
];

export default function DownloadPanel({ release }: { release: ReleaseInfo }) {
  const reduced = useReducedMotion();
  const heroReveal = useReveal<HTMLDivElement>(reduced);
  const bodyReveal = useReveal<HTMLDivElement>(reduced, 0.1);
  const released = formatDate(release.publishedAt);

  return (
    <>
      <header className="dl-hero">
        <div className="wrap">
          <div className={`dl-hero-inner ${heroReveal.shown ? "shown" : ""}`} ref={heroReveal.ref}>
            <span className="dl-eyebrow">Download</span>
            <RevealText as="h1" lines={["Kryex Code for Windows."]} />
            <p className="dl-hero-sub">
              Install the desktop app on your own machine. Bring your own model — Kryex doesn&apos;t
              charge for model usage.
            </p>
          </div>
        </div>
      </header>

      <section className="dl-body">
        <div className="wrap">
          <div className={`dl-stack ${bodyReveal.shown ? "shown" : ""}`} ref={bodyReveal.ref}>
            <div className="dl-card">
              <div className="dl-card-head">
                <span className="dl-app-ico">
                  <I.KryexMark className="dl-app-mark" />
                </span>
                <div>
                  <h2>Kryex Code</h2>
                  <span className="dl-card-sub">Desktop app · Windows installer</span>
                </div>
                <span className="dl-version">v{release.version}</span>
              </div>

              <dl className="dl-meta">
                <div>
                  <dt>Version</dt>
                  <dd>{release.version}</dd>
                </div>
                {released && (
                  <div>
                    <dt>Released</dt>
                    <dd>{released}</dd>
                  </div>
                )}
                <div>
                  <dt>Platform</dt>
                  <dd>
                    <span className="dl-nowrap">Windows 10 / 11</span>{" "}
                    <span className="dl-nowrap">(64-bit)</span>
                  </dd>
                </div>
                <div>
                  <dt>File size</dt>
                  <dd>{release.sizeMb} MB</dd>
                </div>
              </dl>

              <a
                className="btn btn-primary dl-cta"
                href={release.downloadUrl}
                rel="noopener"
                onClick={() => onDownloadClick(release)}
              >
                <I.Download className="ico" />
                Download for Windows
              </a>
              <span className="dl-cta-file">{release.fileName}</span>

              <div className="dl-warn">
                <I.Alert className="ico" />
                <p>
                  <strong>Not code-signed yet.</strong> If Windows says &apos;unknown publisher&apos;,
                  click More info, then Run anyway.
                </p>
              </div>

              <p className="dl-foot">
                Windows 10 / 11, 64-bit only — there is no macOS or Linux build. By installing
                Kryex Code you agree to the{" "}
                <Link href="/legal/eula">End User License Agreement</Link>.
              </p>
            </div>

            {release.notes && (
              <div className="dl-card dl-notes">
                <h3 className="dl-h3">What&apos;s new in v{release.version}</h3>
                <ul className="dl-notes-list">
                  {release.notes.bullets.map((b) => (
                    <li key={b}>
                      <span className="dl-notes-dot" aria-hidden="true" />
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
                {release.notes.note && <p className="dl-notes-foot">{release.notes.note}</p>}
              </div>
            )}

            <details className="dl-card dl-verify">
              <summary className="dl-verify-summary">
                <span className="dl-verify-title">
                  Verify your download <span className="dl-verify-opt">Optional</span>
                </span>
                <I.ChevronDown className="ico dl-verify-chev" />
              </summary>
              <div className="dl-verify-body">
                <p className="dl-card-copy">
                  Compare the installer&apos;s SHA-256 checksum with the value below before you run
                  it. Run the command from the folder you saved the file to, in Command Prompt or
                  PowerShell.
                </p>
                <CopyField label="SHA-256" value={release.sha256} />
                <CopyField
                  label="Windows command"
                  value={`certutil -hashfile ${release.fileName} SHA256`}
                />
              </div>
            </details>

            <div className="dl-steps">
              {STEPS.map((s, i) => (
                <div className="dl-step" key={s.title}>
                  <span className="dl-step-n">{i + 1}</span>
                  <h4>{s.title}</h4>
                  <p>{s.body}</p>
                </div>
              ))}
            </div>

            <p className="dl-help">
              Need help? Email{" "}
              <a href="mailto:deepak@kryexlabs.com">deepak@kryexlabs.com</a>
              <span className="dl-help-sep">·</span>
              <a href={`${RELEASES_REPO_URL}/releases`} target="_blank" rel="noopener noreferrer">
                All releases on GitHub
              </a>
              <span className="dl-help-sep">·</span>
              <Link href="/docs/en/getting-started">Getting started guide</Link>
            </p>
          </div>
        </div>
      </section>
    </>
  );
}

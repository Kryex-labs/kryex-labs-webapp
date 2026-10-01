"use client";

import { useState } from "react";
import Link from "next/link";
import { track } from "@vercel/analytics";
import * as I from "./Icons";
import * as BI from "./BrandIcons";
import CopyField from "./CopyField";
import RevealText from "./RevealText";
import { useReducedMotion, useReveal } from "./useReveal";
import { RELEASES_REPO_URL, type Platform, type ReleaseInfo } from "@/lib/release";

/* ═══════════════════════════════════════════════════════════════════════
   The download page body — Windows and Mac side by side as two chips,
   switching which ReleaseInfo (and which platform-specific copy) the
   rest of the card shows. Every fact on it comes from the `releases` prop
   (live from the GitHub API per platform, or that platform's own static
   fallback in lib/release.ts) — nothing about either installer is
   hard-coded here beyond the copy that's true regardless of version
   (not signed/notarized yet, where the file comes from, how to verify it).

   Deliberately says only what's verifiably true for each platform: no
   claims about certifications, encryption, or resistance to reverse
   engineering, and the two platforms never borrow each other's install
   instructions — Gatekeeper's "unidentified developer" flow is not the
   same as SmartScreen's "unknown publisher" one. ═══════════════════════ */

type PlatformCopy = {
  label: string;
  icon: (p: { className?: string }) => React.ReactElement;
  ctaLabel: string;
  metaValue: React.ReactNode;
  warnTitle: string;
  warnBody: string;
  footOther: string;
  verifyLabel: string;
  verifyCommand: (fileName: string) => string;
  steps: { title: string; body: string }[];
};

const PLATFORM_COPY: Record<Platform, PlatformCopy> = {
  windows: {
    label: "Windows",
    icon: BI.WindowsColor,
    ctaLabel: "Download for Windows",
    metaValue: (
      <>
        <span className="dl-nowrap">Windows 10 / 11</span> <span className="dl-nowrap">(64-bit)</span>
      </>
    ),
    warnTitle: "Not code-signed yet.",
    warnBody: "If Windows says ‘unknown publisher’, click More info, then Run anyway.",
    footOther: "macOS or Linux",
    verifyLabel: "Windows command",
    verifyCommand: (fileName) => `certutil -hashfile ${fileName} SHA256`,
    steps: [
      { title: "Download the installer", body: "Use the button above. The file is served from GitHub Releases." },
      { title: "Run it and accept the license", body: "The installer shows the End User License Agreement — read it, then agree to continue." },
      { title: "If Windows says “unknown publisher”", body: "This early build isn't code-signed yet. Click More info, then Run anyway." },
    ],
  },
  mac: {
    label: "Mac",
    icon: BI.Apple,
    ctaLabel: "Download for Mac",
    metaValue: (
      <>
        <span className="dl-nowrap">Apple Silicon &amp; Intel</span> <span className="dl-nowrap">(universal)</span>
      </>
    ),
    warnTitle: "Not notarized yet.",
    warnBody: "macOS will say Kryex Code is from an unidentified developer — right-click (or Control-click) the app, choose Open, then confirm Open in the dialog.",
    footOther: "Windows or Linux",
    verifyLabel: "macOS command (Terminal)",
    verifyCommand: (fileName) => `shasum -a 256 "${fileName}"`,
    steps: [
      { title: "Download the disk image", body: "Use the button above. The file is served from GitHub Releases." },
      { title: "Open it and drag to Applications", body: "Double-click the .dmg, then drag Kryex Code into the Applications folder." },
      { title: "If macOS blocks the first launch", body: "This early build isn't notarized yet. Right-click the app, choose Open, then confirm Open." },
    ],
  },
};

const PLATFORMS: Platform[] = ["windows", "mac"];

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
   and can never affect the download itself. Only the version, platform,
   whether it came from the live API, and where the visitor arrived from
   are sent — location and browser details are read server-side from
   request headers. */
function onDownloadClick(release: ReleaseInfo) {
  track("download_click", { version: release.version, platform: release.platform });
  try {
    fetch("/api/download-notify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        version: release.version,
        platform: release.platform,
        source: release.live ? "live" : "fallback",
        referrer: document.referrer,
      }),
      keepalive: true,
    }).catch(() => {});
  } catch {
    /* never block the download */
  }
}

export default function DownloadPanel({
  releases,
  initialPlatform,
}: {
  releases: Record<Platform, ReleaseInfo>;
  initialPlatform: Platform;
}) {
  const [platform, setPlatform] = useState<Platform>(initialPlatform);
  const reduced = useReducedMotion();
  const heroReveal = useReveal<HTMLDivElement>(reduced);
  const bodyReveal = useReveal<HTMLDivElement>(reduced, 0.1);

  const release = releases[platform];
  const copy = PLATFORM_COPY[platform];
  const released = formatDate(release.publishedAt);

  return (
    <>
      <header className="dl-hero">
        <div className="wrap">
          <div className={`dl-hero-inner ${heroReveal.shown ? "shown" : ""}`} ref={heroReveal.ref}>
            <span className="dl-eyebrow">Download</span>
            <RevealText as="h1" lines={[`Kryex Code for ${copy.label}.`]} />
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
            <div className="dl-platform-switch" role="tablist" aria-label="Choose your platform">
              {PLATFORMS.map((p) => {
                const c = PLATFORM_COPY[p];
                const PlatformIcon = c.icon;
                const active = p === platform;
                return (
                  <button
                    key={p}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    className={`dl-platform-chip${active ? " active" : ""}`}
                    onClick={() => setPlatform(p)}
                  >
                    <PlatformIcon className="dl-platform-chip-ico" />
                    {c.label}
                  </button>
                );
              })}
            </div>

            <div className="dl-card">
              <div className="dl-card-head">
                <span className="dl-app-ico">
                  <I.KryexMark className="dl-app-mark" />
                </span>
                <div>
                  <h2>Kryex Code</h2>
                  <span className="dl-card-sub">Desktop app · {copy.label} installer</span>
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
                  <dd>{copy.metaValue}</dd>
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
                {copy.ctaLabel}
              </a>
              <span className="dl-cta-file">{release.fileName}</span>

              <div className="dl-warn">
                <I.Alert className="ico" />
                <p>
                  <strong>{copy.warnTitle}</strong> {copy.warnBody}
                </p>
              </div>

              <p className="dl-foot">
                {copy.metaValue} only — there is no {copy.footOther} build. By installing Kryex Code
                you agree to the <Link href="/legal/eula">End User License Agreement</Link>.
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

            <details className="dl-card dl-verify" key={platform}>
              <summary className="dl-verify-summary">
                <span className="dl-verify-title">
                  Verify your download <span className="dl-verify-opt">Optional</span>
                </span>
                <I.ChevronDown className="ico dl-verify-chev" />
              </summary>
              <div className="dl-verify-body">
                <p className="dl-card-copy">
                  Compare the installer&apos;s SHA-256 checksum with the value below before you run
                  it. Run the command from the folder you saved the file to.
                </p>
                <CopyField label="SHA-256" value={release.sha256} />
                <CopyField label={copy.verifyLabel} value={copy.verifyCommand(release.fileName)} />
              </div>
            </details>

            <div className="dl-steps">
              {copy.steps.map((s, i) => (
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

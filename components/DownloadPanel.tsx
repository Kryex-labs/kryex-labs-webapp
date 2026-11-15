"use client";

import { WEB_APP_URL, TRY_LABEL } from "@/lib/web-app";
import Link from "next/link";
import { track } from "@vercel/analytics";
import * as I from "./Icons";
import * as BI from "./BrandIcons";
import CopyField from "./CopyField";
import RevealText from "./RevealText";
import { useReducedMotion, useReveal } from "./useReveal";
import { RELEASES_REPO_URL, type Platform, type ReleaseInfo } from "@/lib/release";

/* ═══════════════════════════════════════════════════════════════════════
   The download page body — Windows and Mac as two full, self-contained
   cards side by side, both always visible (same shape as the Pricing
   page's Free/Enterprise cards: no toggle, no menu, nothing hidden behind
   a click). Every fact comes from the `releases` prop (live from the
   GitHub API per platform, or that platform's own static fallback in
   lib/release.ts) — nothing about either installer is hard-coded here
   beyond copy that's true regardless of version.

   `detected` (the server's own User-Agent guess, see lib/platform.ts)
   only decides which card is marked "Recommended for your device" and
   comes first — it never hides the other one. Deliberately says only
   what's verifiably true for each platform: no claims about
   certifications, encryption, or resistance to reverse engineering, and
   the two platforms never borrow each other's install instructions —
   Gatekeeper's "unidentified developer" flow is not the same as
   SmartScreen's "unknown publisher" one. ═══════════════════════════════ */

type PlatformCopy = {
  label: string;
  icon: (p: { className?: string }) => React.ReactElement;
  ctaLabel: string;
  metaValue: React.ReactNode;
  warnTitle: string;
  warnBody: string;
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
    verifyLabel: "Windows command",
    verifyCommand: (fileName) => `certutil -hashfile ${fileName} SHA256`,
    steps: [
      { title: "Download the installer", body: "Use the button above. The file is served from GitHub Releases." },
      { title: "Run it and accept the license", body: "The installer shows the End User License Agreement — read it, then agree to continue." },
      { title: "If Windows says “unknown publisher”", body: "The installer isn't code-signed yet. Click More info, then Run anyway." },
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
    // macOS 15 (Sequoia) removed the right-click → Open shortcut for apps that aren't notarized: the only way in is
    // System Settings → Privacy & Security → Open Anyway (or clearing the download flag in Terminal).
    warnBody: "The first time you open it, macOS says it couldn't verify Kryex Code. Click Done, then open System Settings › Privacy & Security, scroll down to “Kryex Code was blocked”, click Open Anyway and confirm. You do this once per new version.",
    verifyLabel: "macOS command (Terminal)",
    verifyCommand: (fileName) => `shasum -a 256 "${fileName}"`,
    steps: [
      { title: "Download the disk image", body: "Use the button above. The file is served from GitHub Releases." },
      { title: "Open it and drag to Applications", body: "Double-click the .dmg, then drag Kryex Code into the Applications folder." },
      { title: "If macOS blocks the first launch", body: "The app isn't notarized yet. Open it once, click Done, then go to System Settings › Privacy & Security and click Open Anyway next to “Kryex Code was blocked”. Or run in Terminal: xattr -dr com.apple.quarantine \"/Applications/Kryex Code.app\"" },
    ],
  },
};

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

function PlatformCard({
  release,
  recommended,
  index,
}: {
  release: ReleaseInfo;
  recommended: boolean;
  index: number;
}) {
  const copy = PLATFORM_COPY[release.platform];
  const released = formatDate(release.publishedAt);

  return (
    <div
      id={release.platform}
      className={`dl-card${recommended ? " recommended" : ""}`}
      style={{ ["--i" as string]: index }}
    >
      {recommended && <span className="dl-recommended">Recommended for your device</span>}

      <div className="dl-card-head">
        <span className="dl-app-ico">
          <copy.icon className="dl-platform-badge-ico" />
        </span>
        <div>
          <h2>{copy.label}</h2>
          <span className="dl-card-sub">Kryex Code · Desktop app</span>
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
        className={`btn dl-cta ${recommended ? "btn-primary" : "btn-outline"}`}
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
        {copy.metaValue} only — there is no Linux build yet. By installing Kryex Code you agree
        to the <Link href="/legal/eula">End User License Agreement</Link>.
      </p>

      <details className="dl-verify">
        <summary className="dl-verify-summary">
          <span className="dl-verify-title">
            Verify your download <span className="dl-verify-opt">Optional</span>
          </span>
          <I.ChevronDown className="ico dl-verify-chev" />
        </summary>
        <div className="dl-verify-body">
          <CopyField label="SHA-256" value={release.sha256} />
          <CopyField label={copy.verifyLabel} value={copy.verifyCommand(release.fileName)} />
        </div>
      </details>

      <ol className="dl-steps">
        {copy.steps.map((s, i) => (
          <li className="dl-step" key={s.title}>
            <span className="dl-step-n">{i + 1}</span>
            <div>
              <h4>{s.title}</h4>
              <p>{s.body}</p>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

export default function DownloadPanel({
  releases,
  detected,
}: {
  releases: Record<Platform, ReleaseInfo>;
  detected: Platform;
}) {
  const other: Platform = detected === "mac" ? "windows" : "mac";
  const reduced = useReducedMotion();
  const heroReveal = useReveal<HTMLDivElement>(reduced);
  const bodyReveal = useReveal<HTMLDivElement>(reduced, 0.1);

  return (
    <>
      <header className="dl-hero">
        <div className="wrap">
          <div className={`dl-hero-inner ${heroReveal.shown ? "shown" : ""}`} ref={heroReveal.ref}>
            <span className="dl-eyebrow">Download</span>
            <RevealText as="h1" lines={["Kryex Code for Windows or Mac."]} />
            <p className="dl-hero-sub">
              Install the desktop app on your own machine. Claude Opus 5.5, Sonnet 5.5 and Haiku 5.5
              are included free. Bring your own model and you pay your provider directly — Kryex
              adds no markup.
            </p>
          </div>
        </div>
      </header>

      <section className="dl-body">
        <div className="wrap">
          <div className={`dl-stack ${bodyReveal.shown ? "shown" : ""}`} ref={bodyReveal.ref}>
            <div className="dl-cards">
              <PlatformCard release={releases[detected]} recommended index={0} />
              <PlatformCard release={releases[other]} recommended={false} index={1} />
            </div>

            {/* Can't or don't want to install (a work laptop, a Chromebook, a phone)? The same Kryex Code in the browser. */}
            <a className="dl-web" href={WEB_APP_URL}>
              <span className="dl-web-text">
                <strong>No install needed.</strong> The same Kryex Code runs in your browser — sign in and start.
              </span>
              <span className="dl-web-go">{TRY_LABEL} →</span>
            </a>

            {releases[detected].notes && (
              <div className="dl-notes">
                <h3 className="dl-h3">What&apos;s new in v{releases[detected].version}</h3>
                <ul className="dl-notes-list">
                  {releases[detected].notes!.bullets.map((b) => (
                    <li key={b}>
                      <span className="dl-notes-dot" aria-hidden="true" />
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
                {releases[detected].notes!.note && <p className="dl-notes-foot">{releases[detected].notes!.note}</p>}
              </div>
            )}

            {/* Plain-language privacy note for people unsure about an unsigned,
                free app. Every line is verified against the desktop and cloud
                code: no analytics, no project upload, gateway prompts not stored,
                own key / local models go direct. Don't widen it without checking. */}
            <div className="dl-notes dl-privacy">
              <h3 className="dl-h3">Your code stays yours.</h3>
              <ul className="dl-notes-list">
                <li>
                  <span className="dl-notes-dot" aria-hidden="true" />
                  <span>Kryex Code runs on your machine. It doesn&apos;t upload your projects, and there&apos;s no tracking or analytics in the app.</span>
                </li>
                <li>
                  <span className="dl-notes-dot" aria-hidden="true" />
                  <span>On the included models, your prompt passes through Kryex to the model provider to get an answer. We don&apos;t store it, only usage counts.</span>
                </li>
                <li>
                  <span className="dl-notes-dot" aria-hidden="true" />
                  <span>With your own API key, Ollama or LM Studio, requests go straight from your machine to the provider.</span>
                </li>
              </ul>
            </div>

            <p className="dl-help">
              Need help? Email{" "}
              <a href="mailto:support@kryexlabs.com">support@kryexlabs.com</a>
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

/* ═══════════════════════════════════════════════════════════════════════
   Latest Kryex Code Windows release — read from the public GitHub API so
   the download page tracks new versions without a redeploy. The installer
   itself is never copied into this repo; the button always points at the
   public releases repo.

   Anything that comes back from the API is treated as untrusted input
   before it reaches the page: the tag must look like a version, the
   download URL must live under the releases repo, the size must be a
   plausible number, and the SHA-256 must be exactly 64 hex characters.
   If ANY of that fails — or the request fails, or GitHub rate-limits —
   the page falls back to the static facts below and the always-current
   /releases/latest link, never a half-filled card. ═══════════════════ */

export const RELEASES_REPO_URL = "https://github.com/Kryex-labs/kryex-code-releases";
export const RELEASES_LATEST_URL = `${RELEASES_REPO_URL}/releases/latest`;
const API_URL = "https://api.github.com/repos/Kryex-labs/kryex-code-releases/releases/latest";

export type ReleaseNotes = { bullets: string[]; note: string | null };

export type ReleaseInfo = {
  version: string;
  publishedAt: string | null;
  sizeMb: number;
  sha256: string;
  fileName: string;
  downloadUrl: string;
  /** the release's own "What's new" list, when it has one */
  notes: ReleaseNotes | null;
  /** true when read from the GitHub API, false when using the static fallback */
  live: boolean;
};

/* Used only when the GitHub API can't be reached or returns something that
   fails validation. Keep in sync with the newest release when publishing
   one (version, date, size, SHA-256 from the release's .sha256.txt, and the
   notes from the release text) — otherwise this shows an old hash next to
   a link to the newest file. */
const FALLBACK: ReleaseInfo = {
  version: "0.2.7",
  publishedAt: "2026-09-26T21:44:49Z",
  sizeMb: 140,
  sha256: "1a519f346a216733bb9cd0037858e344c3c0000b89420882918a9c8c7c74338e",
  fileName: "Kryex-Code-Setup-0.2.7.exe",
  downloadUrl: RELEASES_LATEST_URL,
  notes: {
    bullets: [
      "The agent no longer gets stuck re-reading the same file over and over. Repeated reads of the same part of a file are recognised, and the agent is nudged, then stopped, instead of looping.",
      "After a code change, the agent re-runs the tests and is warned if something that passed before now fails, and it will not commit while tests are failing.",
      "Skills search box: one focus border instead of two, and it keeps the cursor while you type (no need to click again after every letter).",
      "Claude Opus 4.5 now uses prompt caching on the Kryex gateway, so long coding sessions are faster and cheaper (server-side, no action needed).",
    ],
    note: "This update also includes everything from 0.2.6 (instant Send with background retry for reports) and 0.2.5.",
  },
  live: false,
};

/* Pulls the bullet list under the release text's "What's new" heading (up
   to the SHA-256 line) plus the first plain sentence after it. Returns null
   for a release without that section, and the page then simply shows no
   notes card. Rendered as plain text, so nothing here can inject markup. */
function parseNotes(body: string): ReleaseNotes | null {
  const lines = body.replace(/\r\n/g, "\n").split("\n");
  const start = lines.findIndex((l) => /^what.?s new\s*$/i.test(l.trim()));
  if (start < 0) return null;

  const bullets: string[] = [];
  let note: string | null = null;
  for (const raw of lines.slice(start + 1)) {
    const line = raw.trim();
    if (/^SHA-256:/i.test(line)) break;
    if (!line) continue;
    const bullet = line.match(/^[-*]\s+(.*)$/);
    if (bullet) {
      if (bullets.length < 8) bullets.push(bullet[1].slice(0, 300));
    } else if (bullets.length && !note) {
      note = line.slice(0, 300);
    }
  }
  return bullets.length ? { bullets, note } : null;
}

type GhAsset = { name?: unknown; size?: unknown; browser_download_url?: unknown };
type GhRelease = {
  tag_name?: unknown;
  published_at?: unknown;
  body?: unknown;
  draft?: unknown;
  prerelease?: unknown;
  assets?: unknown;
};

export async function getLatestRelease(): Promise<ReleaseInfo> {
  try {
    const res = await fetch(API_URL, {
      headers: { Accept: "application/vnd.github+json" },
      next: { revalidate: 300 },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return FALLBACK;

    const rel = (await res.json()) as GhRelease;
    if (rel.draft === true || rel.prerelease === true) return FALLBACK;

    const tag = typeof rel.tag_name === "string" ? rel.tag_name : "";
    const version = tag.replace(/^v/, "");
    if (!/^\d+\.\d+\.\d+$/.test(version)) return FALLBACK;

    const assets = Array.isArray(rel.assets) ? (rel.assets as GhAsset[]) : [];
    const exe = assets.find(
      (a) => typeof a.name === "string" && /^Kryex-Code-Setup-.*\.exe$/.test(a.name),
    );
    if (!exe) return FALLBACK;

    const fileName = exe.name as string;
    const downloadUrl = exe.browser_download_url;
    if (
      typeof downloadUrl !== "string" ||
      !downloadUrl.startsWith(`${RELEASES_REPO_URL}/releases/download/`)
    ) {
      return FALLBACK;
    }

    const bytes = typeof exe.size === "number" ? exe.size : 0;
    if (bytes < 1_000_000) return FALLBACK;

    const body = typeof rel.body === "string" ? rel.body : "";
    const sha = body.match(/SHA-256:\s*([a-fA-F0-9]{64})\b/)?.[1]?.toLowerCase();
    if (!sha) return FALLBACK;

    const published = typeof rel.published_at === "string" ? rel.published_at : null;

    return {
      version,
      publishedAt: published && !Number.isNaN(Date.parse(published)) ? published : null,
      sizeMb: Math.round(bytes / (1024 * 1024)),
      sha256: sha,
      fileName,
      downloadUrl,
      notes: parseNotes(body),
      live: true,
    };
  } catch {
    return FALLBACK;
  }
}

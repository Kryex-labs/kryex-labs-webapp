/* ═══════════════════════════════════════════════════════════════════════
   Latest Kryex Code release, for both platforms — read from the public
   GitHub API so the download page tracks new versions without a
   redeploy. The installers are never copied into this repo; every button
   always points at the public releases repo.

   Anything that comes back from GitHub is treated as untrusted input
   before it reaches the page: the tag must look like a version, each
   download URL must live under the releases repo, the size must be a
   plausible number, and the SHA-256 must be exactly 64 hex characters —
   read from that asset's OWN published `<file>.sha256.txt`, never parsed
   out of the release's free-text body (some releases, like the automated
   v0.2.10 build, don't put it there at all). If any of that fails for a
   given platform — or the request fails, or GitHub rate-limits — that
   platform falls back to its own static facts below and the
   always-current /releases/latest link, never a half-filled card. The
   two platforms are resolved independently, so Windows can be live while
   mac is on its fallback, or vice versa. ═══════════════════════════════ */

export const RELEASES_REPO_URL = "https://github.com/Kryex-labs/kryex-code-releases";
export const RELEASES_LATEST_URL = `${RELEASES_REPO_URL}/releases/latest`;
const API_URL = "https://api.github.com/repos/Kryex-labs/kryex-code-releases/releases/latest";

export type Platform = "windows" | "mac";

export type ReleaseNotes = { bullets: string[]; note: string | null };

export type ReleaseInfo = {
  platform: Platform;
  version: string;
  publishedAt: string | null;
  sizeMb: number;
  sha256: string;
  fileName: string;
  downloadUrl: string;
  /** the release's own "What's new" list, when it has one */
  notes: ReleaseNotes | null;
  /** true when read from the GitHub API, false when using this platform's static fallback */
  live: boolean;
};

/* Used only when the GitHub API can't be reached, or returns something
   that fails validation FOR THIS PLATFORM specifically. Keep each in sync
   with the newest release that actually shipped that platform's installer
   (version, date, size, SHA-256 from that file's own .sha256.txt) —
   otherwise this shows an old hash next to a link to the newest file. */
const FALLBACKS: Record<Platform, ReleaseInfo> = {
  windows: {
    platform: "windows",
    version: "0.2.10",
    publishedAt: "2026-10-01T15:20:15Z",
    sizeMb: 159,
    sha256: "698bed790ed43077d9e0ef1c15f868302a9770502b66f59509e54615a8d334d6",
    fileName: "Kryex-Code-Setup-0.2.10.exe",
    downloadUrl: RELEASES_LATEST_URL,
    notes: null,
    live: false,
  },
  mac: {
    platform: "mac",
    version: "0.2.10",
    publishedAt: "2026-10-01T15:20:15Z",
    sizeMb: 336,
    sha256: "c088d7d79f5080f066b603d513090293a5f6454a3fe49b4a4618fb9b0ba70fab",
    fileName: "Kryex.Code-0.2.10-universal.dmg",
    downloadUrl: RELEASES_LATEST_URL,
    notes: null,
    live: false,
  },
};

const ASSET_PATTERN: Record<Platform, RegExp> = {
  windows: /^Kryex-Code-Setup-.*\.exe$/,
  mac: /^Kryex\.Code-.*\.dmg$/,
};

/* Pulls the bullet list under the release text's "What's new" heading (up
   to a trailing "SHA-256:" line some manually-written releases include)
   plus the first plain sentence after it. Returns null for a release
   without that section — true for every automated build so far, so no
   notes card is the common case, not a bug. Rendered as plain text, so
   nothing here can inject markup. */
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

const SHA256_RE = /^([a-fA-F0-9]{64})\b/;

/* Reads a checksum straight from that asset's own published .sha256.txt —
   the one artifact actually produced alongside the installer — rather
   than trusting anything in the release's free-text body. `url` has
   already been checked to start with the releases-repo download path. */
async function fetchPublishedSha256(url: string): Promise<string | null> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(8000), cache: "no-store" });
    if (!res.ok) return null;
    const text = await res.text();
    if (text.length > 1000) return null; // this file is a few dozen bytes; anything huge is wrong
    return SHA256_RE.exec(text.trim())?.[1]?.toLowerCase() ?? null;
  } catch {
    return null;
  }
}

type ResolvedAsset = { fileName: string; downloadUrl: string; sizeMb: number; checksumUrl: string; notes: ReleaseNotes | null };

function resolveAsset(platform: Platform, rel: GhRelease, body: string): ResolvedAsset | null {
  const assets = Array.isArray(rel.assets) ? (rel.assets as GhAsset[]) : [];
  const installer = assets.find((a) => typeof a.name === "string" && ASSET_PATTERN[platform].test(a.name));
  if (!installer) return null;

  const fileName = installer.name as string;
  const downloadUrl = installer.browser_download_url;
  if (typeof downloadUrl !== "string" || !downloadUrl.startsWith(`${RELEASES_REPO_URL}/releases/download/`)) {
    return null;
  }

  const bytes = typeof installer.size === "number" ? installer.size : 0;
  if (bytes < 1_000_000) return null;

  const checksumAsset = assets.find((a) => a.name === `${fileName}.sha256.txt`);
  const checksumUrl = typeof checksumAsset?.browser_download_url === "string" ? checksumAsset.browser_download_url : null;
  if (!checksumUrl || !checksumUrl.startsWith(`${RELEASES_REPO_URL}/releases/download/`)) return null;

  return { fileName, downloadUrl, sizeMb: Math.round(bytes / (1024 * 1024)), checksumUrl, notes: parseNotes(body) };
}

export async function getLatestReleases(): Promise<Record<Platform, ReleaseInfo>> {
  try {
    const res = await fetch(API_URL, {
      headers: { Accept: "application/vnd.github+json" },
      next: { revalidate: 300 },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return { ...FALLBACKS };

    const rel = (await res.json()) as GhRelease;
    if (rel.draft === true || rel.prerelease === true) return { ...FALLBACKS };

    const tag = typeof rel.tag_name === "string" ? rel.tag_name : "";
    const version = tag.replace(/^v/, "");
    if (!/^\d+\.\d+\.\d+$/.test(version)) return { ...FALLBACKS };

    const published = typeof rel.published_at === "string" ? rel.published_at : null;
    const publishedAt = published && !Number.isNaN(Date.parse(published)) ? published : null;
    const body = typeof rel.body === "string" ? rel.body : "";

    const windowsAsset = resolveAsset("windows", rel, body);
    const macAsset = resolveAsset("mac", rel, body);

    const [windowsSha, macSha] = await Promise.all([
      windowsAsset ? fetchPublishedSha256(windowsAsset.checksumUrl) : Promise.resolve(null),
      macAsset ? fetchPublishedSha256(macAsset.checksumUrl) : Promise.resolve(null),
    ]);

    const finalize = (platform: Platform, asset: ResolvedAsset | null, sha: string | null): ReleaseInfo => {
      if (!asset || !sha) return FALLBACKS[platform];
      return {
        platform,
        version,
        publishedAt,
        sizeMb: asset.sizeMb,
        sha256: sha,
        fileName: asset.fileName,
        downloadUrl: asset.downloadUrl,
        notes: asset.notes,
        live: true,
      };
    };

    return {
      windows: finalize("windows", windowsAsset, windowsSha),
      mac: finalize("mac", macAsset, macSha),
    };
  } catch {
    return { ...FALLBACKS };
  }
}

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

export type ReleaseInfo = {
  version: string;
  publishedAt: string | null;
  sizeMb: number;
  sha256: string;
  fileName: string;
  downloadUrl: string;
  /** true when read from the GitHub API, false when using the static fallback */
  live: boolean;
};

const FALLBACK: ReleaseInfo = {
  version: "0.2.1",
  publishedAt: "2026-09-19T17:23:36Z",
  sizeMb: 140,
  sha256: "c1cab4b3156c1dae73a065029070d6593ff06ff65c2f06b5f6ad84deeafebf75",
  fileName: "Kryex-Code-Setup-0.2.1.exe",
  downloadUrl: RELEASES_LATEST_URL,
  live: false,
};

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
      next: { revalidate: 3600 },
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
      live: true,
    };
  } catch {
    return FALLBACK;
  }
}

import type { Metadata } from "next";
import { headers } from "next/headers";
import "../download.css";
import Nav from "@/components/Nav";
import Footer from "@/components/Footer";
import DownloadPanel from "@/components/DownloadPanel";
import AskAssistant from "@/components/AskAssistant";
import { getLatestReleases, type Platform } from "@/lib/release";

export const metadata: Metadata = {
  title: "Download Kryex Code for Windows or Mac — Kryex Labs",
  description: "Download the Kryex Code desktop app for Windows 10 / 11 (64-bit) or macOS (Apple Silicon & Intel). Includes the SHA-256 checksum and how to verify it.",
  alternates: { canonical: "https://www.kryexlabs.com/download" },
  openGraph: { type: "website", url: "https://www.kryexlabs.com/download" },
};

/* Picks which chip is pre-selected, purely a starting point the visitor
   can change with one click — never used to decide what's actually
   offered, since both platforms are always both one click away. Reading
   the request's User-Agent here (rather than in client JS) means the
   right chip is already selected in the first HTML the browser paints,
   no flash of the wrong platform. Defaults to Windows for anything that
   isn't recognizably a Mac, including mobile devices, which can't run
   either desktop build anyway. */
async function detectPlatform(): Promise<Platform> {
  const ua = (await headers()).get("user-agent") ?? "";
  const isMac = /Macintosh|Mac OS X/.test(ua) && !/iPhone|iPad|iPod/.test(ua);
  return isMac ? "mac" : "windows";
}

function isPlatform(value: string | undefined): value is Platform {
  return value === "windows" || value === "mac";
}

export default async function DownloadPage({
  searchParams,
}: {
  searchParams: Promise<{ platform?: string }>;
}) {
  const [releases, detected, params] = await Promise.all([getLatestReleases(), detectPlatform(), searchParams]);
  /* An explicit ?platform=mac|windows (from the hero's split-button menu,
     or any other link elsewhere) wins over the User-Agent guess — a
     visitor who deliberately picked a platform shouldn't land back on
     the one their browser happens to imply. */
  const initialPlatform = isPlatform(params.platform) ? params.platform : detected;

  return (
    <>
      <Nav />
      <main id="page-content">
        <DownloadPanel releases={releases} initialPlatform={initialPlatform} />
      </main>
      <Footer />
      <AskAssistant pageLabel="Download" />
    </>
  );
}

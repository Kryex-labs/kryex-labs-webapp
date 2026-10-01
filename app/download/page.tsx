import type { Metadata } from "next";
import "../download.css";
import Nav from "@/components/Nav";
import Footer from "@/components/Footer";
import DownloadPanel from "@/components/DownloadPanel";
import AskAssistant from "@/components/AskAssistant";
import { getLatestReleases } from "@/lib/release";
import { detectPlatform } from "@/lib/platform";

export const metadata: Metadata = {
  title: "Download Kryex Code for Windows or Mac — Kryex Labs",
  description: "Download the Kryex Code desktop app for Windows 10 / 11 (64-bit) or macOS (Apple Silicon & Intel). Includes the SHA-256 checksum and how to verify it.",
  alternates: { canonical: "https://www.kryexlabs.com/download" },
  openGraph: { type: "website", url: "https://www.kryexlabs.com/download" },
};

export default async function DownloadPage() {
  const [releases, detected] = await Promise.all([getLatestReleases(), detectPlatform()]);

  return (
    <>
      <Nav />
      <main id="page-content">
        <DownloadPanel releases={releases} detected={detected} />
      </main>
      <Footer />
      <AskAssistant pageLabel="Download" />
    </>
  );
}

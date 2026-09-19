import type { Metadata } from "next";
import "../download.css";
import Nav from "@/components/Nav";
import Footer from "@/components/Footer";
import DownloadPanel from "@/components/DownloadPanel";
import AskAssistant from "@/components/AskAssistant";
import { getLatestRelease } from "@/lib/release";

export const revalidate = 3600;

export const metadata: Metadata = {
  title: "Download Kryex Code for Windows — Kryex Labs",
  description: "Download the Kryex Code desktop app for Windows 10 / 11 (64-bit). Includes the SHA-256 checksum and how to verify it.",
  alternates: { canonical: "https://www.kryexlabs.com/download" },
  openGraph: { type: "website", url: "https://www.kryexlabs.com/download" },
};

export default async function DownloadPage() {
  const release = await getLatestRelease();

  return (
    <>
      <Nav />
      <main id="page-content">
        <DownloadPanel release={release} />
      </main>
      <Footer />
      <AskAssistant pageLabel="Download" />
    </>
  );
}

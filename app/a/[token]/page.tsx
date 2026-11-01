import type { Metadata } from "next";
import ArtifactViewer from "@/components/ArtifactViewer";
import "../viewer.css";

/* A shared Kryex Artifact (a live report or dashboard someone built in Kryex
   Code and shared). Never indexed: links are private by nature, even public
   ones. The artifact itself is fetched in the browser from Kryex Server, which
   decides who may see it (kryex-cloud app/artifacts.py). */
export const metadata: Metadata = {
  title: "Shared artifact · Kryex",
  description: "A live artifact made in Kryex Code.",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function SharedArtifactPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <ArtifactViewer token={token} />;
}

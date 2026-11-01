import type { Metadata } from "next";
import ArtifactViewer from "@/components/ArtifactViewer";
import "../../a/viewer.css";

/* A shared Kryex Artifact: www.kryexlabs.com/artifact/<token> (links made before 1 Nov 2026 use /a/<token>, which
   keeps working). Never indexed: links are private by nature, even public ones. The artifact is fetched in the
   browser from Kryex Server, which decides who may see it (kryex-cloud app/artifacts.py). */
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

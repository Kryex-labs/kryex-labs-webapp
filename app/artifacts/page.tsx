import type { Metadata } from "next";
import ArtifactsList from "@/components/ArtifactsList";
import "../a/viewer.css";

/* The Artifacts list: what a signed-in person may open (components/ArtifactsList.tsx). Never indexed. */
export const metadata: Metadata = {
  title: "Artifacts · Kryex",
  description: "Artifacts shared with you in Kryex.",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function ArtifactsPage() {
  return <ArtifactsList />;
}

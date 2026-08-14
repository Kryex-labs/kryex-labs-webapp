import type { Metadata } from "next";
import "../../docs.css";
import Nav from "@/components/Nav";
import Footer from "@/components/Footer";
import AskAssistant from "@/components/AskAssistant";
import DocsHeader from "@/components/DocsHeader";
import DocsSidebar from "@/components/DocsSidebar";
import DocsTOC from "@/components/DocsTOC";
import { ALL_DOC_PAGES } from "@/lib/docs-nav";

export const metadata: Metadata = {
  title: "Docs — Kryex",
  description:
    "How Kryex governs autonomous AI engineering: architecture, deployment modes, grants, and identity — sourced from the real product spec, not the pitch.",
};

export default function DocsEnLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Nav />
      <DocsHeader />
      <div className="docs-shell wrap">
        <DocsSidebar />
        <div className="docs-main">
          {/* #page-content is what AskAssistant's read_current_page tool
             extracts — scoped to the guide content only, not the sidebar
             nav links, top tabs, or Nav/Footer chrome. */}
          <main id="page-content" className="docs-content">
            {children}
          </main>
          <DocsTOC />
        </div>
      </div>
      <Footer />
      <AskAssistant pageLabel="Docs" docsPages={ALL_DOC_PAGES.map((p) => ({ slug: p.slug, title: p.title }))} />
    </>
  );
}

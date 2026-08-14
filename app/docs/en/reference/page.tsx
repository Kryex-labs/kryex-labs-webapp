import type { Metadata } from "next";
import * as I from "@/components/Icons";
import DocsPageHead from "@/components/DocsPageHead";

export const metadata: Metadata = {
  title: "Reference — Kryex Docs",
  description: "API reference, audit export, and FAQ — not built yet, listed honestly.",
};

const ITEMS = [
  { title: "API Reference", body: "Tool Proxy and Model Gateway endpoints, request/response shapes." },
  { title: "Audit & Compliance", body: "Exporting the hash-chained evidence trail to your own S3 or SIEM." },
  { title: "FAQ", body: "Common questions that come up in a security review." },
];

export default function Reference() {
  return (
    <>
      <DocsPageHead
        icon={I.List}
        kicker="Reference"
        title="Not built yet — listed honestly."
        lede="Rather than stub these out with placeholder content, they're named here so you know what's coming and can ask the assistant or the team directly in the meantime."
      />

      <div className="docs-soon-grid" style={{ gridTemplateColumns: "1fr" }}>
        {ITEMS.map((it) => (
          <div className="docs-soon-card" key={it.title}>
            <h3>{it.title}</h3>
            <p>{it.body}</p>
          </div>
        ))}
      </div>
    </>
  );
}

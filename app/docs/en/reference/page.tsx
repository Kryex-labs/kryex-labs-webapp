import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import Link from "next/link";
import * as I from "@/components/Icons";
import DocsPageHead from "@/components/DocsPageHead";

export const metadata: Metadata = pageMeta({
  title: "Reference — Kryex Docs",
  description:
    "API reference, audit export guide and security-review FAQ, shared with customers during evaluation.",
  path: "/docs/en/reference",
  kicker: "Docs",
});

const ITEMS = [
  { title: "API Reference", body: "Tool Proxy and Model Gateway endpoints, with request and response shapes." },
  { title: "Audit & Compliance", body: "Exporting the hash-chained evidence trail to your own S3 bucket or SIEM." },
  { title: "Security review FAQ", body: "Answers to the questions that come up in a vendor security review." },
];

export default function Reference() {
  return (
    <>
      <DocsPageHead
        icon={I.List}
        kicker="Reference"
        title="Shared with your team during evaluation."
        lede="The API reference, audit export guide and security-review FAQ go directly to your engineering and security teams, so they always get the version that matches your deployment."
      />

      <div className="docs-soon-grid" style={{ gridTemplateColumns: "1fr" }}>
        {ITEMS.map((it) => (
          <div className="docs-soon-card" key={it.title}>
            <h3>{it.title}</h3>
            <p>{it.body}</p>
          </div>
        ))}
      </div>

      <p>
        <Link href="/demo">Request the reference pack</Link> or write to{" "}
        <a href="mailto:support@kryexlabs.com">support@kryexlabs.com</a>.
      </p>
    </>
  );
}

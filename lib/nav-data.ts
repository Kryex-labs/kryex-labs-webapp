import { DOC_CATEGORIES } from "./docs-nav";

/* Mega-menu content for the three nav items with enough real content to
   warrant a dropdown (Product, Security, Docs) — every href below points
   at a real page or a real in-page section id, never an invented one.
   Docs columns are generated straight from DOC_CATEGORIES (lib/docs-nav.ts)
   so this can never drift out of sync with the actual docs IA. */

export type NavMegaItem = { label: string; href: string };
export type NavMegaColumn = { heading: string; items: NavMegaItem[] };
export type NavMegaMenu = { columns: NavMegaColumn[]; footer: NavMegaItem[] };

export const PRODUCT_MENU: NavMegaMenu = {
  columns: [
    {
      heading: "Overview",
      items: [
        { label: "Overview", href: "/#product" },
        { label: "Capabilities", href: "/#capabilities" },
        { label: "System architecture", href: "/#system-architecture" },
      ],
    },
    {
      heading: "How it works",
      items: [
        { label: "Governance walkthrough", href: "/#architecture" },
        { label: "Deployment modes", href: "/#deployment" },
      ],
    },
    {
      heading: "Compare & buy",
      items: [
        { label: "Comparison", href: "/#comparison" },
        { label: "Pricing", href: "/pricing" },
      ],
    },
  ],
  footer: [
    { label: "Download Kryex Code", href: "/download" },
    { label: "Request a demo", href: "/demo" },
  ],
};

export const SECURITY_MENU: NavMegaMenu = {
  columns: [
    {
      heading: "Architecture & access",
      items: [
        { label: "How it's put together", href: "/security#architecture" },
        { label: "Authorization", href: "/security#authorization" },
        { label: "Filesystem sandboxing", href: "/security#sandbox" },
        { label: "Network & transport", href: "/security#network" },
      ],
    },
    {
      heading: "Assurance & monitoring",
      items: [
        { label: "The evidence trail", href: "/security#audit" },
        { label: "Live, not cached", href: "/security#live" },
        { label: "Anomaly detection", href: "/security#anomaly" },
        { label: "Enterprise identity", href: "/security#identity" },
      ],
    },
  ],
  footer: [
    { label: "Security Disclosure", href: "/security/disclosure" },
    { label: "Request a security review", href: "/demo" },
  ],
};

export const DOCS_MENU: NavMegaMenu = {
  columns: DOC_CATEGORIES.map((c) => ({
    heading: c.label,
    items: c.pages.map((p) => ({ label: p.short, href: `/docs/en/${p.slug}` })),
  })),
  footer: [
    { label: "All documentation", href: "/docs" },
    { label: "Getting started", href: "/docs/en/getting-started" },
  ],
};

import { DOC_CATEGORIES } from "./docs-nav";

/* Mega-menu content for the three nav items with enough real content to
   warrant a dropdown (Product, Security, Docs) — every href below points
   at a real page or a real in-page section id, never an invented one.

   A column can hold more than one heading group (Docs packs several
   doc categories into each of its 3 columns, divider-separated, matching
   a standard multi-group mega-menu layout) — Product and Security just
   use one group per column, which is the same shape with nothing extra
   going on. */

export type NavMegaItem = { label: string; href: string };
export type NavMegaGroup = { heading: string; items: NavMegaItem[] };
export type NavMegaColumn = { groups: NavMegaGroup[] };
export type NavMegaMenu = { columns: NavMegaColumn[]; footer: NavMegaItem[] };

export const PRODUCT_MENU: NavMegaMenu = {
  columns: [
    {
      groups: [
        {
          heading: "Products",
          items: [
            { label: "Kryex Code", href: "/kryex-code" },
            { label: "Kryex Admin", href: "/kryex-admin" },
          ],
        },
      ],
    },
    {
      groups: [
        {
          heading: "How it works",
          items: [
            { label: "System architecture", href: "/#system-architecture" },
            { label: "Governance walkthrough", href: "/#architecture" },
            { label: "Deployment modes", href: "/#deployment" },
          ],
        },
      ],
    },
    {
      groups: [
        {
          heading: "Compare & buy",
          items: [
            { label: "Comparison", href: "/#comparison" },
            { label: "Pricing", href: "/pricing" },
          ],
        },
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
      groups: [
        {
          heading: "Architecture & access",
          items: [
            { label: "How it's put together", href: "/security#architecture" },
            { label: "Authorization", href: "/security#authorization" },
            { label: "MCP connectors", href: "/security#connectors" },
            { label: "Filesystem sandboxing", href: "/security#sandbox" },
            { label: "Network & transport", href: "/security#network" },
          ],
        },
      ],
    },
    {
      groups: [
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
    },
  ],
  footer: [
    { label: "Security Disclosure", href: "/security/disclosure" },
    { label: "Request a security review", href: "/demo" },
  ],
};

/* One group per real doc category (lib/docs-nav.ts) — never hand-duplicated
   labels/hrefs, so this can't drift out of sync with the actual docs IA. */
function catGroup(id: string): NavMegaGroup {
  const c = DOC_CATEGORIES.find((cat) => cat.id === id);
  if (!c) throw new Error(`nav-data: unknown doc category id "${id}"`);
  return { heading: c.label, items: c.pages.map((p) => ({ label: p.short, href: `/docs/en/${p.slug}` })) };
}

export const DOCS_MENU: NavMegaMenu = {
  /* Three balanced columns (~5–6 links each) so the panel stays short. */
  columns: [
    { groups: [catGroup("getting-started"), catGroup("agent-intelligence"), catGroup("whats-new")] },
    { groups: [catGroup("architecture"), catGroup("models"), catGroup("reference")] },
    { groups: [catGroup("deployment-modes"), catGroup("grants-identity"), catGroup("connectors")] },
  ],
  footer: [
    { label: "All documentation", href: "/docs" },
    { label: "Getting started", href: "/docs/en/getting-started" },
  ],
};

/* Reading material — the answer guides, the blog and the FAQ — kept out of
   Docs so each menu stays short and means one thing. */
export const RESOURCES_MENU: NavMegaMenu = {
  columns: [
    {
      groups: [
        {
          heading: "Guides",
          items: [
            { label: "Coding agent governance", href: "/ai-coding-agent-governance" },
            { label: "Policy enforcement", href: "/ai-agent-policy-enforcement" },
            { label: "MCP server security", href: "/mcp-server-security" },
          ],
        },
      ],
    },
    {
      groups: [
        {
          heading: "Deploying",
          items: [
            { label: "Air-gapped agents", href: "/air-gapped-ai-coding-agent" },
            { label: "On-premise checklist", href: "/on-premise-ai-coding-assistant" },
            { label: "Shadow AI agents", href: "/shadow-ai-coding-agents" },
          ],
        },
      ],
    },
    {
      groups: [
        {
          heading: "Learn",
          items: [
            { label: "Blog", href: "/blog" },
            { label: "FAQ", href: "/faq" },
          ],
        },
      ],
    },
  ],
  footer: [
    { label: "Read the blog", href: "/blog" },
    { label: "Questions about Kryex", href: "/faq" },
  ],
};

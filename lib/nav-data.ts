/* ═══════════════════════════════════════════════════════════════════════
   Mega-menu content for the four nav items with a dropdown (Product,
   Security, Docs, Resources). Every href points at a real page or a real
   in-page section id, never an invented one.

   One shape for every menu, so they all read the same:
   - `featured` — 3–4 "start here" entries, each with an icon and a
     one-line description (the left panel).
   - `columns` — short plain link lists (the right panel), one group per
     column, kept to similar lengths so columns end level.
   - `footer` — a row of arrow links for everything else.
   Labels are sentence case throughout.
   ═══════════════════════════════════════════════════════════════════════ */

export type NavIcon =
  | "Terminal" | "BarChart" | "Layers" | "Shield" | "Lock" | "List" | "Play"
  | "Code" | "Server" | "Check" | "Database" | "Globe" | "Brain";
export type NavMegaItem = { label: string; href: string };
export type NavFeatured = { label: string; href: string; desc: string; icon: NavIcon };
export type NavMegaGroup = { heading: string; items: NavMegaItem[] };
export type NavMegaColumn = { groups: NavMegaGroup[] };
export type NavMegaMenu = {
  featuredHeading: string;
  featured: NavFeatured[];
  columns: NavMegaColumn[];
  footer: NavMegaItem[];
};

export const PRODUCT_MENU: NavMegaMenu = {
  featuredHeading: "Products",
  featured: [
    { label: "Kryex Code", href: "/kryex-code", desc: "The governed coding agent", icon: "Terminal" },
    { label: "Kryex Admin", href: "/kryex-admin", desc: "Admin console for Kryex Code", icon: "BarChart" },
    { label: "Pricing", href: "/pricing", desc: "Free and Enterprise plans", icon: "Layers" },
  ],
  columns: [
    {
      groups: [
        {
          heading: "How it works",
          items: [
            { label: "System architecture", href: "/enterprise#system-architecture" },
            { label: "Governance walkthrough", href: "/enterprise#architecture" },
            { label: "Deployment modes", href: "/enterprise#deployment" },
            { label: "Comparison", href: "/enterprise#comparison" },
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
  featuredHeading: "Security",
  featured: [
    { label: "Security overview", href: "/security", desc: "Self-hosted and air-gap-capable", icon: "Shield" },
    { label: "Authorization", href: "/security#authorization", desc: "Checked before anything runs", icon: "Lock" },
    { label: "The evidence trail", href: "/security#audit", desc: "A hash-chained audit log", icon: "List" },
  ],
  columns: [
    {
      groups: [
        {
          heading: "Architecture",
          items: [
            { label: "How it's put together", href: "/security#architecture" },
            { label: "MCP connectors", href: "/security#connectors" },
            { label: "Filesystem sandboxing", href: "/security#sandbox" },
            { label: "Network and transport", href: "/security#network" },
          ],
        },
      ],
    },
    {
      groups: [
        {
          heading: "Assurance",
          items: [
            { label: "Live, not cached", href: "/security#live" },
            { label: "Anomaly detection", href: "/security#anomaly" },
            { label: "Enterprise identity", href: "/security#identity" },
          ],
        },
      ],
    },
  ],
  footer: [
    { label: "Security disclosure", href: "/security/disclosure" },
    { label: "Request a security review", href: "/demo" },
  ],
};

export const DOCS_MENU: NavMegaMenu = {
  featuredHeading: "Start here",
  featured: [
    { label: "Getting started", href: "/docs/en/getting-started", desc: "Your first governed session", icon: "Play" },
    { label: "How Kryex works", href: "/docs/en/how-kryex-works", desc: "Code, Server and Admin", icon: "Layers" },
    { label: "MCP connectors", href: "/docs/en/mcp-connectors", desc: "How every tool is governed", icon: "Code" },
    { label: "Deployment", href: "/docs/en/deployment-modes", desc: "Self-hosted and air-gapped", icon: "Server" },
  ],
  columns: [
    {
      groups: [
        {
          heading: "The agent",
          items: [
            { label: "Skills", href: "/docs/en/skills" },
            { label: "Memory", href: "/docs/en/memory" },
            { label: "Subagents", href: "/docs/en/subagents" },
            { label: "Web research", href: "/docs/en/governed-web-research" },
            { label: "Context intelligence", href: "/docs/en/context-intelligence" },
          ],
        },
      ],
    },
    {
      groups: [
        {
          heading: "Governance",
          items: [
            { label: "Tool calling", href: "/docs/en/tool-calling" },
            { label: "Grants and identity", href: "/docs/en/grants-identity" },
            { label: "Model gateway", href: "/docs/en/model-gateway" },
            { label: "Bring your own model", href: "/docs/en/bring-your-own-model" },
            { label: "API management", href: "/docs/en/api-management" },
          ],
        },
      ],
    },
  ],
  footer: [
    { label: "All documentation", href: "/docs" },
    { label: "Connect an MCP server", href: "/docs/en/connect-mcp" },
    { label: "Reference", href: "/docs/en/reference" },
  ],
};

export const RESOURCES_MENU: NavMegaMenu = {
  featuredHeading: "Guides",
  featured: [
    { label: "Coding agent governance", href: "/ai-coding-agent-governance", desc: "Eight controls to put in place", icon: "Check" },
    { label: "Policy enforcement", href: "/ai-agent-policy-enforcement", desc: "Server-side vs client-side", icon: "Lock" },
    { label: "MCP server security", href: "/mcp-server-security", desc: "Securing every tool", icon: "Shield" },
  ],
  columns: [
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

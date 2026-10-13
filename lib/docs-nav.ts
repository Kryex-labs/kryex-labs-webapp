import type React from "react";
import * as I from "@/components/Icons";

/* Single source of truth for the docs IA — DocsHeader (top category tabs)
   and DocsSidebar (category-scoped sub-nav) both read from this so the
   two levels of navigation can never drift out of sync with each other
   or with what pages actually exist. One page per category today,
   deliberately — no fabricated subsections just to fill out a sidebar
   (see docs/en/reference for the one category that's honestly "coming
   soon" rather than pretending to have three finished guides). */

export type DocPage = {
  slug: string; // path segment under /docs/en/
  title: string;
  short: string; // sidebar label, can be shorter than the tab label
};

export type DocCategory = {
  id: string;
  label: string; // top tab label
  icon: (p: { className?: string }) => React.ReactElement;
  pages: DocPage[];
};

export const DOC_CATEGORIES: DocCategory[] = [
  {
    id: "getting-started",
    label: "Getting Started",
    icon: I.Spark,
    pages: [{ slug: "getting-started", title: "Getting Started", short: "Overview" }],
  },
  {
    id: "architecture",
    label: "Architecture",
    icon: I.Layers,
    pages: [
      { slug: "how-kryex-works", title: "How Kryex Works", short: "How Kryex Works" },
      { slug: "tool-calling", title: "Tool Calling & Governed Actions", short: "Tool Calling" },
    ],
  },
  {
    id: "agent-intelligence",
    label: "Agent Intelligence",
    icon: I.Brain,
    pages: [
      { slug: "skills", title: "Skills", short: "Skills" },
      { slug: "memory", title: "Memory & Project Instructions", short: "Memory" },
      { slug: "governed-web-research", title: "Governed Web Research", short: "Web Research" },
      { slug: "subagents", title: "Subagents & Parallel Delegation", short: "Subagents" },
    ],
  },
  {
    id: "models",
    label: "Models",
    icon: I.Brain,
    pages: [
      { slug: "bring-your-own-model", title: "Bring Your Own Model", short: "Bring Your Own Model" },
      { slug: "model-gateway", title: "Model Gateway", short: "Model Gateway" },
      { slug: "api-management", title: "Kryex & API Management (APIM)", short: "API Management (APIM)" },
    ],
  },
  {
    id: "deployment-modes",
    label: "Deployment",
    icon: I.Cpu,
    pages: [{ slug: "deployment-modes", title: "How It Deploys", short: "How It Deploys" }],
  },
  {
    id: "grants-identity",
    label: "Governance",
    icon: I.Lock,
    pages: [{ slug: "grants-identity", title: "Grants & Identity", short: "Grants & Identity" }],
  },
  {
    id: "connectors",
    label: "Connectors",
    icon: I.Server,
    pages: [
      { slug: "mcp-connectors", title: "MCP Connectors: Architecture, Security & Governance", short: "How MCP Is Secured" },
      { slug: "connect-mcp", title: "How to Connect an MCP Server", short: "Connect an MCP Server" },
    ],
  },
  {
    id: "whats-new",
    label: "What's New",
    icon: I.Bell,
    pages: [{ slug: "context-intelligence", title: "Context Intelligence", short: "Context Intelligence" }],
  },
  {
    id: "reference",
    label: "Reference",
    icon: I.List,
    pages: [{ slug: "reference", title: "Reference", short: "Overview" }],
  },
];

export const ALL_DOC_PAGES: DocPage[] = DOC_CATEGORIES.flatMap((c) => c.pages);

export function categoryForSlug(slug: string | undefined): DocCategory | undefined {
  if (!slug) return undefined;
  return DOC_CATEGORIES.find((c) => c.pages.some((p) => p.slug === slug));
}

export const DOC_LANGS = [
  { code: "en", label: "English", available: true },
  { code: "es", label: "Español", available: false },
  { code: "hi", label: "हिन्दी", available: false },
  { code: "ja", label: "日本語", available: false },
  { code: "de", label: "Deutsch", available: false },
];

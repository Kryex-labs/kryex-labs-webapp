/* ═══════════════════════════════════════════════════════════════════════
   Kryex blog — authors and post index.

   Authors are real people only (the two founders) plus the company itself
   for product updates. No invented personas: every byline must be someone
   who read and approved the post. A post marked `draft: true` is shown in
   local development (with a Draft banner) and is hidden everywhere in
   production — not listed, not in the sitemap, RSS or llms.txt, and its
   URL returns 404 — until a founder approves it and the flag is removed.

   Post bodies live in content/blog/<slug>.tsx; this file is the index.
   ═══════════════════════════════════════════════════════════════════════ */

export type AuthorId = "deepak" | "pranav" | "team";

export type Author = {
  id: AuthorId;
  name: string;
  role: string;
  bio: string;
  photo?: string;
  initials: string;
  linkedin?: string;
};

export const AUTHORS: Record<AuthorId, Author> = {
  deepak: {
    id: "deepak",
    name: "Deepak Khimavath",
    role: "Co-founder, Kryex Labs",
    bio: "Built Kryex end-to-end — the governance engine, the policy model and the infrastructure it runs on. Before Kryex, he built and shipped production AI agents for code review and debugging.",
    photo: "/deepak-khimavath.jpg",
    initials: "DK",
    linkedin: "https://www.linkedin.com/in/deepak-khimavath-338074219/",
  },
  pranav: {
    id: "pranav",
    name: "Pranav Anurag",
    role: "Co-founder, Kryex Labs",
    bio: "Leads Kryex's research into the market and what enterprises need from a governed coding agent. Previously Chief Growth & Strategy Officer, where he led a company's turnaround after acquisition.",
    initials: "PA",
  },
  team: {
    id: "team",
    name: "Kryex Labs",
    role: "Product updates",
    bio: "Kryex Labs builds Kryex, the governed, self-hosted AI coding agent for enterprises.",
    photo: "/icon.png",
    initials: "K",
  },
};

export type Category = "Engineering" | "Security" | "Market" | "Product";
export const CATEGORIES: Category[] = ["Engineering", "Security", "Market", "Product"];

export type PostMeta = {
  slug: string;
  title: string;
  /** One-sentence summary — card text and meta description. */
  dek: string;
  category: Category;
  author: AuthorId;
  /** ISO date (YYYY-MM-DD). */
  date: string;
  readMinutes: number;
  /** In-page contents, in order — must match the <h2 id> values in the body. */
  toc: { id: string; label: string }[];
  draft?: boolean;
};

export const POSTS: PostMeta[] = [
  {
    slug: "mcp-tool-changes-after-approval",
    title: "What happens when an MCP tool changes after you approved it",
    dek: "Approving an MCP tool is a decision about one definition. When the server changes that definition, the approval shouldn't quietly carry over — here's how Kryex catches it.",
    category: "Security",
    author: "deepak",
    date: "2026-10-16",
    readMinutes: 6,
    toc: [
      { id: "the-gap", label: "The gap nobody reviews" },
      { id: "what-approval-means", label: "What an approval actually covers" },
      { id: "fingerprinting", label: "Fingerprinting every tool" },
      { id: "tiers", label: "Tiers, and a floor the AI can't lower" },
      { id: "when-it-changes", label: "When the fingerprint changes" },
      { id: "takeaways", label: "What to ask of any MCP setup" },
    ],
    draft: true,
  },
  {
    slug: "live-checks-not-cached-tokens",
    title: "Why we re-check access on every model call instead of trusting the token",
    dek: "A signed license can stay valid for hours after you decide someone shouldn't have access. Kryex checks the live account on every call — here's the trade-off, and why we made it.",
    category: "Engineering",
    author: "deepak",
    date: "2026-10-16",
    readMinutes: 5,
    toc: [
      { id: "the-problem", label: "The gap in token-based access" },
      { id: "what-we-check", label: "What the gateway checks, every call" },
      { id: "the-cost", label: "The cost, and why it's worth it" },
      { id: "clear-answers", label: "Refusals that explain themselves" },
      { id: "takeaways", label: "The principle" },
    ],
    draft: true,
  },
  {
    slug: "questions-security-teams-ask-ai-coding-agents",
    title: "Seven questions security teams ask before approving an AI coding agent",
    dek: "Developers want coding agents; security teams have to sign off. These are the seven questions that decide it — and what a good answer sounds like.",
    category: "Market",
    author: "pranav",
    date: "2026-10-16",
    readMinutes: 7,
    toc: [
      { id: "why-now", label: "Why this conversation is happening now" },
      { id: "q1", label: "1. Where is the decision made?" },
      { id: "q2", label: "2. Can a developer change the policy?" },
      { id: "q3", label: "3. Where do credentials live?" },
      { id: "q4", label: "4. Where do the agent and models run?" },
      { id: "q5", label: "5. What happens when a tool changes?" },
      { id: "q6", label: "6. Is the audit trail evidence?" },
      { id: "q7", label: "7. How fine-grained is access?" },
      { id: "using-them", label: "Using these questions" },
    ],
    draft: true,
  },
];

/** Drafts are visible only in local development. */
export const SHOW_DRAFTS = process.env.NODE_ENV !== "production";

export function visiblePosts(): PostMeta[] {
  return POSTS.filter((p) => SHOW_DRAFTS || !p.draft).sort((a, b) => b.date.localeCompare(a.date));
}

export function getPost(slug: string): PostMeta | undefined {
  return visiblePosts().find((p) => p.slug === slug);
}

export function formatDate(iso: string) {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}

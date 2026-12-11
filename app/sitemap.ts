import { MetadataRoute } from "next";
import { ALL_DOC_PAGES } from "@/lib/docs-nav";
import { visiblePosts } from "@/lib/blog";

/* This deploy replaces the old kryexlabs.com agency site (services/about/
   contact + per-service pages) with the product site — same domain, a
   completely different page set. This sitemap reflects ONLY what
   actually exists now; the old /services and /services/[slug] URLs are
   intentionally gone, not carried forward as dead entries. */
const BASE_URL = "https://www.kryexlabs.com";

export default function sitemap(): MetadataRoute.Sitemap {
  const staticPages: MetadataRoute.Sitemap = [
    { url: BASE_URL, changeFrequency: "weekly", priority: 1.0 },
    { url: `${BASE_URL}/kryex-code`, changeFrequency: "weekly", priority: 0.9 },
    { url: `${BASE_URL}/web`, changeFrequency: "weekly", priority: 0.9 },
    { url: `${BASE_URL}/kryex-admin`, changeFrequency: "weekly", priority: 0.9 },
    { url: `${BASE_URL}/enterprise`, changeFrequency: "weekly", priority: 0.9 },
    { url: `${BASE_URL}/security`, changeFrequency: "monthly", priority: 0.85 },
    { url: `${BASE_URL}/security/review`, changeFrequency: "monthly", priority: 0.8 },
    { url: `${BASE_URL}/pricing`, changeFrequency: "monthly", priority: 0.8 },
    { url: `${BASE_URL}/download`, changeFrequency: "weekly", priority: 0.8 },
    { url: `${BASE_URL}/pass`, changeFrequency: "monthly", priority: 0.7 },
    { url: `${BASE_URL}/wrapped`, changeFrequency: "monthly", priority: 0.6 },
    { url: `${BASE_URL}/status`, changeFrequency: "always", priority: 0.6 },
    { url: `${BASE_URL}/legal/eula`, changeFrequency: "yearly", priority: 0.3 },
    { url: `${BASE_URL}/about`, changeFrequency: "monthly", priority: 0.6 },
    { url: `${BASE_URL}/careers`, changeFrequency: "weekly", priority: 0.5 },
    { url: `${BASE_URL}/careers/content-marketing-intern`, changeFrequency: "weekly", priority: 0.5 },
    { url: `${BASE_URL}/demo`, changeFrequency: "monthly", priority: 0.8 },
    { url: `${BASE_URL}/faq`, changeFrequency: "monthly", priority: 0.85 },
    { url: `${BASE_URL}/air-gapped-ai-coding-agent`, changeFrequency: "monthly", priority: 0.85 },
    { url: `${BASE_URL}/ai-coding-agent-governance`, changeFrequency: "monthly", priority: 0.85 },
    { url: `${BASE_URL}/ai-agent-policy-enforcement`, changeFrequency: "monthly", priority: 0.85 },
    { url: `${BASE_URL}/on-premise-ai-coding-assistant`, changeFrequency: "monthly", priority: 0.85 },
    { url: `${BASE_URL}/mcp-server-security`, changeFrequency: "monthly", priority: 0.85 },
    { url: `${BASE_URL}/shadow-ai-coding-agents`, changeFrequency: "monthly", priority: 0.85 },
    { url: `${BASE_URL}/security/disclosure`, changeFrequency: "yearly", priority: 0.3 },
    { url: `${BASE_URL}/privacy`, changeFrequency: "yearly", priority: 0.3 },
    { url: `${BASE_URL}/terms`, changeFrequency: "yearly", priority: 0.3 },
    { url: `${BASE_URL}/refunds`, changeFrequency: "yearly", priority: 0.3 },
    { url: `${BASE_URL}/shipping`, changeFrequency: "yearly", priority: 0.3 },
    { url: `${BASE_URL}/contact`, changeFrequency: "yearly", priority: 0.4 },
  ];

  const docPages: MetadataRoute.Sitemap = ALL_DOC_PAGES.map((page) => ({
    url: `${BASE_URL}/docs/en/${page.slug}`,
    changeFrequency: "monthly",
    priority: 0.7,
  }));

  /* Published posts only — drafts never reach the sitemap in production. */
  const posts = visiblePosts();
  const blogPages: MetadataRoute.Sitemap = posts.length
    ? [
        { url: `${BASE_URL}/blog`, changeFrequency: "weekly", priority: 0.7 },
        ...posts.map((p) => ({ url: `${BASE_URL}/blog/${p.slug}`, lastModified: p.date, changeFrequency: "monthly" as const, priority: 0.7 })),
      ]
    : [];

  return [...staticPages, ...docPages, ...blogPages];
}

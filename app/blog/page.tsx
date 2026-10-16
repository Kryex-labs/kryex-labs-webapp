import type { Metadata } from "next";
import "../blog.css";
import Nav from "@/components/Nav";
import Footer from "@/components/Footer";
import AskAssistant from "@/components/AskAssistant";
import JsonLd from "@/components/JsonLd";
import BlogIndex from "@/components/blog/BlogIndex";
import { visiblePosts, AUTHORS } from "@/lib/blog";
import { pageMeta, breadcrumbs, SITE_URL } from "@/lib/seo";

export const metadata: Metadata = {
  ...pageMeta({
    title: "Kryex Blog — Governing AI Coding Agents",
    description:
      "Engineering and security writing from the team building Kryex: how to govern AI coding agents, MCP servers and model access, and what security teams ask before they approve one.",
    path: "/blog",
    card: "Notes on governing AI coding agents.",
    kicker: "Blog",
  }),
  alternates: {
    canonical: `${SITE_URL}/blog`,
    types: { "application/rss+xml": `${SITE_URL}/blog/rss.xml` },
  },
};

export default function BlogPage() {
  const posts = visiblePosts();
  const schema = {
    "@context": "https://schema.org",
    "@type": "Blog",
    name: "Kryex Blog",
    url: `${SITE_URL}/blog`,
    publisher: { "@type": "Organization", name: "Kryex Labs", url: SITE_URL },
    blogPost: posts.map((p) => ({
      "@type": "BlogPosting",
      headline: p.title,
      url: `${SITE_URL}/blog/${p.slug}`,
      datePublished: p.date,
      author: { "@type": p.author === "team" ? "Organization" : "Person", name: AUTHORS[p.author].name },
    })),
  };

  return (
    <>
      <Nav />
      <main id="page-content" className="bl-page">
        <header className="bl-hero">
          <div className="wrap">
            <span className="bl-kicker">Blog</span>
            <h1>Notes on governing AI coding agents.</h1>
            <p className="bl-hero-sub">
              Engineering and security writing from the people building Kryex — how agents should be
              governed, and what we learned building it.
            </p>
          </div>
        </header>
        <section className="bl-list">
          <div className="wrap">
            {posts.length ? (
              <BlogIndex posts={posts} />
            ) : (
              <p className="bl-empty">The first posts are on their way.</p>
            )}
          </div>
        </section>
      </main>
      <Footer />
      <AskAssistant pageLabel="Blog" />
      <JsonLd data={schema} />
      <JsonLd data={breadcrumbs([{ name: "Home", path: "/" }, { name: "Blog", path: "/blog" }])} />
    </>
  );
}

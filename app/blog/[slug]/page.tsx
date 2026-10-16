import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import "../../blog.css";
import Nav from "@/components/Nav";
import Footer from "@/components/Footer";
import AskAssistant from "@/components/AskAssistant";
import JsonLd from "@/components/JsonLd";
import ReadingProgress from "@/components/blog/ReadingProgress";
import { Avatar, Byline, PostCard } from "@/components/blog/BlogParts";
import * as I from "@/components/Icons";
import * as BI from "@/components/BrandIcons";
import { AUTHORS, getPost, visiblePosts } from "@/lib/blog";
import { POST_BODIES } from "@/content/blog";
import { pageMeta, breadcrumbs, SITE_URL } from "@/lib/seo";

type Params = { slug: string };

export function generateStaticParams(): Params[] {
  return visiblePosts().map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { slug } = await params;
  const post = getPost(slug);
  if (!post) return {};
  const base = pageMeta({
    title: `${post.title} — Kryex Blog`,
    description: post.dek,
    path: `/blog/${post.slug}`,
    card: post.title,
    kicker: post.category,
    type: "article",
  });
  return {
    ...base,
    authors: [{ name: AUTHORS[post.author].name, url: AUTHORS[post.author].linkedin }],
    robots: post.draft ? { index: false, follow: false } : undefined,
  };
}

export default async function BlogPostPage({ params }: { params: Promise<Params> }) {
  const { slug } = await params;
  const post = getPost(slug);
  const Body = POST_BODIES[slug];
  if (!post || !Body) notFound();

  const author = AUTHORS[post.author];
  const related = visiblePosts().filter((p) => p.slug !== post.slug).slice(0, 2);
  const url = `${SITE_URL}/blog/${post.slug}`;
  const schema = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: post.title,
    description: post.dek,
    url,
    mainEntityOfPage: url,
    datePublished: post.date,
    dateModified: post.date,
    articleSection: post.category,
    author:
      post.author === "team"
        ? { "@type": "Organization", name: author.name, url: SITE_URL }
        : { "@type": "Person", name: author.name, jobTitle: author.role, url: `${SITE_URL}/about`, ...(author.linkedin ? { sameAs: [author.linkedin] } : {}) },
    publisher: { "@type": "Organization", name: "Kryex Labs", logo: { "@type": "ImageObject", url: `${SITE_URL}/kryex-logo.png` } },
  };
  const share = encodeURIComponent(url);

  return (
    <>
      <Nav />
      <ReadingProgress targetId="post-body" />
      <main id="page-content" className="bl-page">
        {post.draft && (
          <div className="bl-draft-banner">Draft — only visible in local preview until it&apos;s approved.</div>
        )}
        <article className="bl-article">
          <header className="bl-post-head wrap">
            <Link href="/blog" className="bl-back"><I.ArrowLeft className="ico" />All posts</Link>
            <span className="bl-cat">{post.category}</span>
            <h1>{post.title}</h1>
            <p className="bl-dek">{post.dek}</p>
            <Byline post={post} />
          </header>

          <div className="bl-layout wrap">
            <aside className="bl-toc" aria-label="Contents">
              <span className="bl-toc-h">Contents</span>
              <nav>
                {post.toc.map((t) => (
                  <a key={t.id} href={`#${t.id}`}>{t.label}</a>
                ))}
              </nav>
              <div className="bl-share">
                <span className="bl-toc-h">Share</span>
                <a href={`https://www.linkedin.com/sharing/share-offsite/?url=${share}`} target="_blank" rel="noopener noreferrer" aria-label="Share on LinkedIn"><BI.LinkedIn className="ico" /></a>
                <a href={`https://x.com/intent/post?url=${share}&text=${encodeURIComponent(post.title)}`} target="_blank" rel="noopener noreferrer" aria-label="Share on X"><BI.XTwitter className="ico" /></a>
              </div>
            </aside>

            <div className="bl-body" id="post-body">
              <Body />

              <footer className="bl-author">
                <Avatar id={post.author} size={56} />
                <div>
                  <span className="bl-author-name">
                    {author.name}
                    {author.linkedin && (
                      <a href={author.linkedin} target="_blank" rel="noopener noreferrer" aria-label={`${author.name} on LinkedIn`}>
                        <BI.LinkedIn className="ico" />
                      </a>
                    )}
                  </span>
                  <span className="bl-author-role">{author.role}</span>
                  <p>{author.bio}</p>
                </div>
              </footer>
            </div>
          </div>
        </article>

        {related.length > 0 && (
          <section className="bl-related">
            <div className="wrap">
              <h2 className="bl-related-h">Keep reading</h2>
              <div className="bl-grid">
                {related.map((p) => (
                  <PostCard post={p} key={p.slug} />
                ))}
              </div>
            </div>
          </section>
        )}

        <section className="bl-cta">
          <div className="wrap">
            <h2>See Kryex govern a real agent.</h2>
            <div className="bl-cta-row">
              <Link className="btn btn-primary" href="/demo">Book a demo</Link>
              <Link className="btn btn-outline" href="/download">Download Kryex Code</Link>
            </div>
          </div>
        </section>
      </main>
      <Footer />
      <AskAssistant pageLabel="Blog" />
      <JsonLd data={schema} />
      <JsonLd data={breadcrumbs([{ name: "Home", path: "/" }, { name: "Blog", path: "/blog" }, { name: post.title, path: `/blog/${post.slug}` }])} />
    </>
  );
}

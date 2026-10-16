import Link from "next/link";
import { AUTHORS, formatDate, type AuthorId, type PostMeta } from "@/lib/blog";

export function Avatar({ id, size = 28 }: { id: AuthorId; size?: number }) {
  const a = AUTHORS[id];
  return a.photo ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img className={`bl-avatar ${id === "team" ? "team" : ""}`} src={a.photo} alt="" width={size} height={size} style={{ width: size, height: size }} />
  ) : (
    <span className="bl-avatar initials" style={{ width: size, height: size, fontSize: Math.round(size * 0.38) }} aria-hidden="true">
      {a.initials}
    </span>
  );
}

export function Byline({ post }: { post: PostMeta }) {
  const a = AUTHORS[post.author];
  return (
    <div className="bl-byline">
      <Avatar id={post.author} />
      <span className="bl-byline-name">{a.name}</span>
      <span className="bl-dot" aria-hidden="true">·</span>
      <time dateTime={post.date}>{formatDate(post.date)}</time>
      <span className="bl-dot" aria-hidden="true">·</span>
      <span>{post.readMinutes} min read</span>
    </div>
  );
}

export function PostCard({ post, featured = false }: { post: PostMeta; featured?: boolean }) {
  return (
    <Link href={`/blog/${post.slug}`} className={`bl-card ${featured ? "featured" : ""}`} data-category={post.category}>
      <span className="bl-cat">{post.category}{post.draft && <em className="bl-draft-tag">Draft</em>}</span>
      <span className="bl-card-t">{post.title}</span>
      <span className="bl-card-d">{post.dek}</span>
      <Byline post={post} />
    </Link>
  );
}

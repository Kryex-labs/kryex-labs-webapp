"use client";

import { useState } from "react";
import { CATEGORIES, type Category, type PostMeta } from "@/lib/blog";
import { PostCard } from "./BlogParts";

/* Category filter for the blog home. Every card is in the server-rendered
   HTML; filtering only hides cards client-side, so crawlers see all posts. */
export default function BlogIndex({ posts }: { posts: PostMeta[] }) {
  const [cat, setCat] = useState<Category | "All">("All");
  const used = CATEGORIES.filter((c) => posts.some((p) => p.category === c));
  const shown = cat === "All" ? posts : posts.filter((p) => p.category === cat);
  const [featured, ...rest] = shown;

  return (
    <>
      {used.length > 1 && (
        <div className="bl-filters" role="tablist" aria-label="Filter by topic">
          {(["All", ...used] as const).map((c) => (
            <button
              type="button"
              role="tab"
              aria-selected={cat === c}
              key={c}
              className={`bl-filter ${cat === c ? "on" : ""}`}
              onClick={() => setCat(c)}
            >
              {c}
            </button>
          ))}
        </div>
      )}
      {featured && <PostCard post={featured} featured />}
      {rest.length > 0 && (
        <div className="bl-grid">
          {rest.map((p) => (
            <PostCard post={p} key={p.slug} />
          ))}
        </div>
      )}
    </>
  );
}

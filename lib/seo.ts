import type { Metadata } from "next";

/* ═══════════════════════════════════════════════════════════════════════
   One place that builds a page's search and share metadata, so every page
   gets the same complete set: its own title and description, a canonical
   URL that points at itself (never the homepage), and an Open Graph /
   Twitter card with its own headline and image. Pages that ship their own
   opengraph-image file (/, /security, /demo) keep that file — Next.js
   gives a segment's image file priority over these config images.
   ═══════════════════════════════════════════════════════════════════════ */

export const SITE_URL = "https://www.kryexlabs.com";
export const SITE_NAME = "Kryex Labs";

type PageMetaInput = {
  /** The full <title>, exactly as it should appear in search results. */
  title: string;
  description: string;
  /** Path starting with "/", e.g. "/kryex-code". */
  path: string;
  /** Headline on the share card. Defaults to the title without its suffix. */
  card?: string;
  /** Small label above the headline on the share card. */
  kicker?: string;
  type?: "website" | "article";
};

/* encodeURIComponent, not URLSearchParams: URLSearchParams writes spaces
   as "+", and some link-preview crawlers re-encode that "+" literally, so
   the card read "The+coding+agent…". %20 survives every crawler. */
export function ogImageUrl(card: string, kicker?: string) {
  const q = `t=${encodeURIComponent(card)}` + (kicker ? `&k=${encodeURIComponent(kicker)}` : "");
  return `/og?${q}`;
}

/* Segments with their own designed opengraph-image file. An explicit
   images entry would override that file, so these pages leave it out. */
const OWN_IMAGE = new Set(["/", "/security", "/demo"]);

export function pageMeta({ title, description, path, card, kicker, type = "website" }: PageMetaInput): Metadata {
  const url = path === "/" ? SITE_URL : `${SITE_URL}${path}`;
  const headline = card ?? title.replace(/\s+[—|–-]\s+Kryex( Labs| Docs)?$/, "");
  const image = { url: ogImageUrl(headline, kicker), width: 1200, height: 630, alt: headline };
  const own = OWN_IMAGE.has(path);
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: url },
    openGraph: { type, url, siteName: SITE_NAME, locale: "en_US", title, description, ...(own ? {} : { images: [image] }) },
    twitter: { card: "summary_large_image", title, description, ...(own ? {} : { images: [image.url] }) },
  };
}

/* JSON-LD helpers — rendered with <JsonLd data={...} /> in the page. */
export function breadcrumbs(items: { name: string; path: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((it, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: it.name,
      item: it.path === "/" ? SITE_URL : `${SITE_URL}${it.path}`,
    })),
  };
}

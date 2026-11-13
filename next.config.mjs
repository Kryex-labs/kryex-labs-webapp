/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  /* Pages from the agency site this deploy replaced. Google still has them
     indexed (Search Console: "Not found (404)"), so they're permanently
     redirected to their closest current page instead of dead-ending. */
  async redirects() {
    return [
      { source: "/contact", destination: "/demo", permanent: true },
      { source: "/services", destination: "/", permanent: true },
      { source: "/services/:slug*", destination: "/", permanent: true },
    ];
  },
  /* The live Kryex Code demo (/kryex-code-live/) is ~90 static files. Vercel's
     default (max-age=0, must-revalidate) re-checked every one on every visit;
     cache them briefly and refresh in the background instead. The recordings
     (demo*.json) are always fetched fresh by replay-host.js (cache: no-cache). */
  async headers() {
    return [
      {
        source: "/kryex-code-live/:dir(js|vendor|locales|assets|artifact-kit|css)/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=600, stale-while-revalidate=86400" }],
      },
    ];
  },
};

export default nextConfig;

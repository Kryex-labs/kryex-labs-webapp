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
};

export default nextConfig;

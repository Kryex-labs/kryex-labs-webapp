import { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/api/", "/a/", "/artifact/", "/artifacts", "/kryex-code-live/"],
      },
    ],
    sitemap: "https://www.kryexlabs.com/sitemap.xml",
    host: "https://www.kryexlabs.com",
  };
}

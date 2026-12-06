import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/public/site-url";

export default function robots(): MetadataRoute.Robots {
  const base = siteUrl();
  // Only production is indexed; Vercel previews stay out of search results.
  const isProduction = process.env.VERCEL_ENV ? process.env.VERCEL_ENV === "production" : true;
  return {
    rules: isProduction
      ? [{ userAgent: "*", allow: "/", disallow: ["/portal", "/admin", "/auth"] }]
      : [{ userAgent: "*", disallow: "/" }],
    sitemap: new URL("/sitemap.xml", base).toString(),
  };
}

import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/public/site-url";
import { getPosts } from "@/lib/public/content";

const ROUTES: readonly { path: string; priority: number; changeFrequency: "weekly" | "monthly" | "yearly" }[] = [
  { path: "/", priority: 1, changeFrequency: "weekly" },
  { path: "/book-trial", priority: 0.9, changeFrequency: "monthly" },
  { path: "/pricing", priority: 0.9, changeFrequency: "monthly" },
  { path: "/team", priority: 0.7, changeFrequency: "monthly" },
  { path: "/showcase", priority: 0.7, changeFrequency: "weekly" },
  { path: "/blog", priority: 0.7, changeFrequency: "weekly" },
  { path: "/contact", priority: 0.6, changeFrequency: "yearly" },
  { path: "/terms", priority: 0.2, changeFrequency: "yearly" },
  { path: "/privacy", priority: 0.2, changeFrequency: "yearly" },
  { path: "/refunds", priority: 0.2, changeFrequency: "yearly" },
];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = siteUrl();
  const pages: MetadataRoute.Sitemap = ROUTES.map((r) => ({ url: new URL(r.path, base).toString(), changeFrequency: r.changeFrequency, priority: r.priority }));
  const posts = await getPosts(500);
  const postPages: MetadataRoute.Sitemap = posts.ok
    ? posts.data.map((p) => ({ url: new URL(`/blog/${p.slug}`, base).toString(), lastModified: p.publishedAt, changeFrequency: "monthly", priority: 0.5 }))
    : [];
  return [...pages, ...postPages];
}

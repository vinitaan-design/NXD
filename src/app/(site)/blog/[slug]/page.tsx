import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { LinkButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ErrorState, Skeleton } from "@/components/ui/states";
import { BlogBody } from "@/components/site/blog-body";
import { getPost, getPosts, getPublicSettings } from "@/lib/public/content";
import { readingMinutes } from "@/lib/public/blog-format";
import { siteUrl } from "@/lib/public/site-url";
import { fmtDate } from "@/lib/admin/time";

type Params = Promise<{ slug: string }>;

/** Prerenders recent posts; newer ones render on first visit. Needs at least one entry, so a placeholder stands in (it 404s). */
export async function generateStaticParams(): Promise<{ slug: string }[]> {
  const posts = await getPosts(20);
  const slugs = posts.ok ? posts.data.map((p) => ({ slug: p.slug })) : [];
  return slugs.length ? slugs : [{ slug: "nxd-placeholder" }];
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  const result = await getPost(slug);
  const post = result.ok ? result.data : null;
  if (!post) return { title: "Blog" };
  const description = post.seoDescription ?? post.excerpt;
  return {
    title: post.seoTitle ?? post.title,
    description,
    alternates: { canonical: `/blog/${post.slug}` },
    openGraph: {
      type: "article",
      title: post.seoTitle ?? post.title,
      description,
      publishedTime: post.publishedAt,
      modifiedTime: post.updatedAt,
      ...(post.coverUrl ? { images: [{ url: post.coverUrl, alt: post.coverAlt }] } : {}),
    },
  };
}

async function Article({ params }: { params: Params }) {
  const { slug } = await params;
  const [result, settings] = await Promise.all([getPost(slug), getPublicSettings()]);
  if (!result.ok) return <ErrorState title="This post didn't load">Refresh the page to try again.</ErrorState>;
  const post = result.data;
  if (!post) notFound();
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: post.title,
    description: post.excerpt,
    datePublished: post.publishedAt,
    dateModified: post.updatedAt,
    mainEntityOfPage: new URL(`/blog/${post.slug}`, siteUrl()).toString(),
    publisher: { "@type": "Organization", name: "Music Lessons by NXD" },
    ...(post.coverUrl ? { image: post.coverUrl } : {}),
  };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <div className="post-meta">
        {post.category ? <span>{post.category}</span> : null}
        <time dateTime={post.publishedAt}>{fmtDate(post.publishedAt)}</time>
        <span>{readingMinutes(post.body)} min read</span>
      </div>
      <h1 className="page-title">{post.title}</h1>
      {post.coverUrl ? <Image className="post-cover" src={post.coverUrl} alt={post.coverAlt} width={1200} height={675} priority /> : null}
      <BlogBody body={post.body} title={post.title} />
      <Card className="stack">
        <h2 className="h3">Want to learn with us?</h2>
        <p className="muted small">Live online guitar, piano and vocal lessons with certified teachers. The first class is free.</p>
        <div className="row">
          <LinkButton href="/book-trial" variant="primary">
            Book a free trial class
          </LinkButton>
          <LinkButton href={settings.whatsappUrl} external>
            Chat on WhatsApp
          </LinkButton>
        </div>
      </Card>
    </>
  );
}

export default function PostPage({ params }: { params: Params }) {
  return (
    <article className="wrap post">
      <Link href="/blog" className="small">
        ← All posts
      </Link>
      <Suspense
        fallback={
          <div className="stack" aria-busy="true">
            <Skeleton height={14} width={180} />
            <Skeleton height={40} />
            <Skeleton height={300} />
          </div>
        }
      >
        <Article params={params} />
      </Suspense>
    </article>
  );
}

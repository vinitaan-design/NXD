import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { LinkButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { Section } from "@/components/site/section";
import { SectionSkeleton } from "@/components/site/section-skeleton";
import { getPosts } from "@/lib/public/content";
import { fmtDate } from "@/lib/admin/time";

export const metadata: Metadata = {
  title: "Blog",
  description: "Practice tips, exam advice and student stories from the teachers at Music Lessons by NXD.",
  alternates: { canonical: "/blog" },
};

async function PostList() {
  const posts = await getPosts();
  if (!posts.ok) return <ErrorState title="The blog didn't load">Refresh the page to try again.</ErrorState>;
  if (!posts.data.length) {
    return (
      <EmptyState title="First posts coming soon" icon="✎" action={<LinkButton href="/book-trial" variant="primary">Book a free trial class</LinkButton>}>
        <p>Our teachers are writing practice tips, exam advice and student stories. Meanwhile, try a free class.</p>
      </EmptyState>
    );
  }
  return (
    <div className="grid g3">
      {posts.data.map((post) => (
        <Card key={post.slug}>
          <Link href={`/blog/${post.slug}`} className="post-card">
            {post.coverUrl ? <Image src={post.coverUrl} alt={post.coverAlt} width={480} height={270} /> : null}
            <div className="post-meta">
              {post.category ? <span>{post.category}</span> : null}
              <time dateTime={post.publishedAt}>{fmtDate(post.publishedAt)}</time>
            </div>
            <h2 className="h3">{post.title}</h2>
            <p className="muted small">{post.excerpt}</p>
          </Link>
        </Card>
      ))}
    </div>
  );
}

export default function BlogPage() {
  return (
    <Section as="h1" eyebrow="Blog" title="Practice notes from the NXD teachers">
      <Suspense fallback={<SectionSkeleton cards={3} />}>
        <PostList />
      </Suspense>
    </Section>
  );
}

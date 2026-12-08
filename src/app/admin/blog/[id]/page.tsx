import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { Alert } from "@/components/ui/alert";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { LinkButton } from "@/components/ui/button";
import { ErrorState, PaneSkeleton } from "@/components/ui/states";
import { ActionForm } from "@/components/admin/action-form";
import { PostForm } from "@/components/admin/post-form";
import { BlogBody } from "@/components/site/blog-body";
import { requireAdmin } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { deletePost, unpublishPost } from "@/lib/admin/blog-actions";
import { POST_STATE_LABEL, postState } from "@/lib/admin/blog";
import { fmtDate, fmtTime } from "@/lib/admin/time";
import { mediaUrl } from "@/lib/public/content";

export const metadata: Metadata = { title: "Edit post" };

type Params = Promise<{ id: string }>;
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

async function EditPost({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  const [{ id }, sp] = await Promise.all([params, searchParams, requireAdmin()]);
  if (!z.uuid().safeParse(id).success) notFound();
  const supabase = await createClient();
  const { data: p, error } = await supabase
    .from("posts")
    .select("id, title, slug, excerpt, body, category, status, publish_at, seo_title, seo_description, cover:media!posts_cover_media_id_fkey(external_url, storage_path, alt_text)")
    .eq("id", id)
    .maybeSingle();
  if (error) return <ErrorState title="This post didn't load">Refresh the page to try again.</ErrorState>;
  if (!p) notFound();
  const state = postState(p.status, p.publish_at, new Date());
  return (
    <>
      {sp.saved === "draft" ? <Alert tone="good">Saved as a draft. Only admins can see it.</Alert> : null}
      {sp.saved === "published" ? (
        <Alert tone="good">{state === "scheduled" && p.publish_at ? `Scheduled for ${fmtDate(p.publish_at)} at ${fmtTime(p.publish_at)}.` : "Published. It shows on the blog within a minute."}</Alert>
      ) : null}
      <div className="row" style={{ gap: 8 }}>
        <Chip tone={state === "published" ? "good" : state === "scheduled" ? "accent" : "neutral"}>{POST_STATE_LABEL[state]}</Chip>
        {state === "scheduled" && p.publish_at ? <span className="small muted">Goes live {fmtDate(p.publish_at)} at {fmtTime(p.publish_at)} (India time)</span> : null}
        {state === "published" ? (
          <LinkButton href={`/blog/${p.slug}`} external size="sm" variant="ghost">
            View on the blog
          </LinkButton>
        ) : null}
      </div>
      <Card className="stack">
        <PostForm
          post={{
            id: p.id,
            title: p.title,
            slug: p.slug,
            excerpt: p.excerpt,
            body: p.body,
            category: p.category,
            seoTitle: p.seo_title,
            seoDescription: p.seo_description,
            coverUrl: mediaUrl(p.cover),
            coverAlt: p.cover?.alt_text ?? null,
            state,
            publishAt: p.publish_at,
          }}
        />
      </Card>
      <Card className="stack">
        <details className="disclose">
          <summary>Preview the saved post</summary>
          <BlogBody body={p.body ?? ""} title={p.title} />
        </details>
      </Card>
      <Card className="stack">
        <h3>Take it down</h3>
        <div className="row" style={{ gap: 12, alignItems: "flex-start" }}>
          {state === "published" || state === "scheduled" ? (
            <ActionForm action={unpublishPost} submitLabel="Unpublish (back to draft)" variant="default" size="sm">
              <input type="hidden" name="id" value={p.id} />
            </ActionForm>
          ) : null}
          <details className="disclose">
            <summary>Delete this post</summary>
            <ActionForm action={deletePost} submitLabel="Yes, delete it" pendingLabel="Deleting…" variant="danger" size="sm">
              <input type="hidden" name="id" value={p.id} />
              <p className="small muted">This can&apos;t be undone. To hide it but keep it, unpublish instead.</p>
            </ActionForm>
          </details>
        </div>
      </Card>
    </>
  );
}

export default function EditPostPage({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  return (
    <>
      <div className="pane-hd">
        <div>
          <h2>Edit post</h2>
        </div>
        <LinkButton href="/admin/blog" variant="ghost">
          Back to all posts
        </LinkButton>
      </div>
      <Suspense fallback={<PaneSkeleton cards={1} />}>
        <EditPost params={params} searchParams={searchParams} />
      </Suspense>
    </>
  );
}

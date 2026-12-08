import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Alert } from "@/components/ui/alert";
import { Card } from "@/components/ui/card";
import { Chip, type Tone } from "@/components/ui/chip";
import { LinkButton } from "@/components/ui/button";
import { EmptyState, ErrorState, PaneSkeleton } from "@/components/ui/states";
import { requireAdmin } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { POST_STATE_LABEL, postState, type PostState } from "@/lib/admin/blog";
import { fmtDate, fmtTime } from "@/lib/admin/time";

export const metadata: Metadata = { title: "Blog" };

const STATE_TONE: Record<PostState, Tone> = { draft: "neutral", scheduled: "accent", published: "good", archived: "neutral" };

function whenLine(state: PostState, publishAt: string | null, updatedAt: string): string {
  if (state === "scheduled" && publishAt) return `Goes live ${fmtDate(publishAt)} at ${fmtTime(publishAt)}`;
  if (state === "published" && publishAt) return `Published ${fmtDate(publishAt)}`;
  return `Last edited ${fmtDate(updatedAt)}`;
}

async function Posts() {
  await requireAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("posts")
    .select("id, title, slug, category, status, publish_at, updated_at")
    .order("updated_at", { ascending: false })
    .limit(200);
  if (error) return <ErrorState title="Posts didn't load">Refresh the page to try again.</ErrorState>;
  if (!data.length) {
    return (
      <EmptyState title="No posts yet" icon="✎" action={<LinkButton href="/admin/blog/new" variant="primary">Write your first post</LinkButton>}>
        <p>Share practice tips, exam advice or student stories. You can write now and schedule it for later.</p>
      </EmptyState>
    );
  }
  const now = new Date();
  return (
    <Card>
      <div className="list">
        {data.map((p) => {
          const state = postState(p.status, p.publish_at, now);
          return (
            <div key={p.id} className="li">
              <div className="grow stack" style={{ gap: 4 }}>
                <div className="row" style={{ gap: 8 }}>
                  <Link href={`/admin/blog/${p.id}`}>
                    <b>{p.title}</b>
                  </Link>
                  <Chip tone={STATE_TONE[state]}>{POST_STATE_LABEL[state]}</Chip>
                  {p.category ? <span className="small muted">{p.category}</span> : null}
                </div>
                <span className="small muted">{whenLine(state, p.publish_at, p.updated_at)}</span>
              </div>
              <div className="row" style={{ gap: 8 }}>
                {state === "published" ? (
                  <LinkButton href={`/blog/${p.slug}`} external size="sm" variant="ghost">
                    View
                  </LinkButton>
                ) : null}
                <LinkButton href={`/admin/blog/${p.id}`} size="sm">
                  Edit<span className="sr-only"> {p.title}</span>
                </LinkButton>
              </div>
            </div>
          );
        })}
      </div>
    </Card>
  );
}

async function DeletedNotice({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  return sp.deleted ? <Alert tone="good">Post deleted.</Alert> : null;
}

export default function BlogAdminPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return (
    <>
      <div className="pane-hd">
        <div>
          <h2>Blog</h2>
          <p className="muted small" style={{ marginTop: 4 }}>
            Write posts, publish now or schedule them. Scheduled posts go live on their own.
          </p>
        </div>
        <div className="row" style={{ gap: 8 }}>
          <LinkButton href="/blog" external>
            View blog
          </LinkButton>
          <LinkButton href="/admin/blog/new" variant="primary">
            Write a post
          </LinkButton>
        </div>
      </div>
      <Suspense fallback={null}>
        <DeletedNotice searchParams={searchParams} />
      </Suspense>
      <Suspense fallback={<PaneSkeleton cards={0} />}>
        <Posts />
      </Suspense>
    </>
  );
}

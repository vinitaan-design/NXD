import type { Metadata } from "next";
import { Suspense } from "react";
import { Card } from "@/components/ui/card";
import { LinkButton } from "@/components/ui/button";
import { PaneSkeleton } from "@/components/ui/states";
import { PostForm } from "@/components/admin/post-form";
import { requireAdmin } from "@/lib/auth/dal";

export const metadata: Metadata = { title: "Write a post" };

async function NewPost() {
  await requireAdmin();
  return (
    <Card className="stack">
      <PostForm />
    </Card>
  );
}

export default function NewPostPage() {
  return (
    <>
      <div className="pane-hd">
        <div>
          <h2>Write a post</h2>
          <p className="muted small" style={{ marginTop: 4 }}>
            Nothing shows on the website until you choose to publish.
          </p>
        </div>
        <LinkButton href="/admin/blog" variant="ghost">
          Back to all posts
        </LinkButton>
      </div>
      <Suspense fallback={<PaneSkeleton cards={1} />}>
        <NewPost />
      </Suspense>
    </>
  );
}

"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import type { FormState } from "@/lib/auth/schemas";
import { PUBLIC_TAGS } from "@/lib/public/content";
import { fmtDate, fmtTime } from "./time";
import { fail, ok, parseForm } from "./action-result";
import { postIdSchema, postSchema, publishFields } from "./blog";

const LIST = "/admin/blog";

function refresh(id?: string): void {
  revalidateTag(PUBLIC_TAGS.blog, "max");
  revalidatePath(LIST);
  if (id) revalidatePath(`${LIST}/${id}`);
}

export async function savePost(_prev: FormState, formData: FormData): Promise<FormState> {
  const viewer = await requireAdmin();
  const parsed = parseForm(postSchema, formData);
  if (!parsed.ok) return parsed.state;
  const v = parsed.data;
  const supabase = await createClient();
  const now = new Date();

  let coverId: string | null | undefined;
  if (v.coverPath) {
    const { data, error } = await supabase
      .from("media")
      .insert({ kind: "image", storage_path: v.coverPath, alt_text: v.coverAlt ?? v.title, uploaded_by: viewer.userId })
      .select("id")
      .single();
    if (error) return fail("Couldn't save the cover photo. Choose it again and save.");
    coverId = data.id;
  } else if (v.removeCover) {
    coverId = null;
  }

  const publish = publishFields(v.publish, v.scheduledFor, now);
  const fields = {
    title: v.title,
    slug: v.slug,
    excerpt: v.excerpt,
    body: v.body,
    category: v.category,
    seo_title: v.seoTitle,
    seo_description: v.seoDescription,
    status: publish.status,
    publish_at: publish.publish_at,
    updated_at: now.toISOString(),
    ...(coverId !== undefined ? { cover_media_id: coverId } : {}),
  };

  let id = v.id;
  if (id) {
    // Editing a published post keeps its original date unless it is rescheduled.
    if (v.publish === "now") {
      const { data: current } = await supabase.from("posts").select("status, publish_at").eq("id", id).maybeSingle();
      if (current?.status === "published" && current.publish_at && new Date(current.publish_at) <= now) fields.publish_at = current.publish_at;
    }
    const { data, error } = await supabase.from("posts").update(fields).eq("id", id).select("id, cover_media_id");
    if (error?.code === "23505") return slugTaken(formData);
    if (error || !data.length) return fail("Couldn't save the post. Refresh and try again.");
    if (!coverId && v.coverAlt && data[0]?.cover_media_id) {
      await supabase.from("media").update({ alt_text: v.coverAlt }).eq("id", data[0].cover_media_id);
    }
  } else {
    const { data, error } = await supabase.from("posts").insert({ ...fields, author_id: viewer.userId }).select("id").single();
    if (error?.code === "23505") return slugTaken(formData);
    if (error) return fail("Couldn't save the post. Try again.");
    id = data.id;
  }
  refresh(id);
  const message =
    publish.status === "draft"
      ? "Saved as a draft. Only admins can see it."
      : publish.publish_at && new Date(publish.publish_at) > now
        ? `Scheduled. It goes live on its own on ${fmtDate(publish.publish_at)} at ${fmtTime(publish.publish_at)}.`
        : "Published. It shows on the blog within a minute.";
  if (!v.id) redirect(`${LIST}/${id}?saved=${publish.status === "draft" ? "draft" : "published"}`);
  return ok(message);
}

function slugTaken(formData: FormData): FormState {
  const values: Record<string, string> = {};
  for (const [k, val] of formData.entries()) if (typeof val === "string") values[k] = val;
  return {
    status: "error",
    message: "Another post already uses this web address.",
    fieldErrors: { slug: "Another post already uses this web address. Change it under More options." },
    values,
  };
}

export async function unpublishPost(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = parseForm(postIdSchema, formData);
  if (!parsed.ok) return fail("Something went wrong. Refresh and try again.");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("posts")
    .update({ status: "draft", publish_at: null, updated_at: new Date().toISOString() })
    .eq("id", parsed.data.id)
    .select("id");
  if (error || !data.length) return fail("Couldn't unpublish. Refresh and try again.");
  refresh(parsed.data.id);
  return ok("Taken off the blog. It's a draft again.");
}

export async function deletePost(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = parseForm(postIdSchema, formData);
  if (!parsed.ok) return fail("Something went wrong. Refresh and try again.");
  const supabase = await createClient();
  const { data, error } = await supabase.from("posts").delete().eq("id", parsed.data.id).select("id");
  if (error || !data.length) return fail("Couldn't delete the post. Refresh and try again.");
  refresh();
  redirect(`${LIST}?deleted=1`);
}

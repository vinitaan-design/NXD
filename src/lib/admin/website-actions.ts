"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { requireAdmin } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import type { FormState } from "@/lib/auth/schemas";
import type { Json } from "@/lib/supabase/database.types";
import { PUBLIC_TAGS } from "@/lib/public/content";
import { fail, ok, parseForm } from "./action-result";
import {
  contactLinksSchema,
  homeTextSchema,
  instagramPostSchema,
  instagramPostUrl,
  MAX_INSTAGRAM_POSTS,
  MAX_SHOWCASE_ITEMS,
  moveInList,
  moveSchema,
  objectNameFromPath,
  photoSchema,
  photoUpdateSchema,
  showcaseSchema,
  SITE_MEDIA_BUCKET,
  slotIdSchema,
  teacherSchema,
  toHomeCopy,
  visibilitySchema,
  type OrderKind,
} from "./website";

const PATH = "/admin/website";
const SAVED_SOON = "The website shows it within a minute.";

type Supabase = Awaited<ReturnType<typeof createClient>>;

function refresh(...tags: string[]): void {
  for (const tag of tags) revalidateTag(tag, "max");
  revalidatePath(PATH);
}

async function nextSortOrder(supabase: Supabase, kind: OrderKind): Promise<number | null> {
  const query =
    kind === "teachers"
      ? supabase.from("teachers").select("sort_order").order("sort_order", { ascending: false }).limit(1)
      : supabase.from("content_slots").select("sort_order").eq("slot_key", kind).order("sort_order", { ascending: false }).limit(1);
  const { data, error } = await query;
  if (error) return null;
  return (data[0]?.sort_order ?? 0) + 1;
}

// ---------------------------------------------------------------------------
// Home page text and contact details
// ---------------------------------------------------------------------------
export async function saveHomeText(_prev: FormState, formData: FormData): Promise<FormState> {
  const viewer = await requireAdmin();
  const parsed = parseForm(homeTextSchema, formData);
  if (!parsed.ok) return parsed.state;
  const copy = toHomeCopy(parsed.data);
  const supabase = await createClient();
  const { error } = await supabase
    .from("site_content")
    .upsert({ key: "home", value: copy, updated_by: viewer.userId, updated_at: new Date().toISOString() });
  if (error) return fail("Couldn't save the home page text. Try again.");
  refresh(PUBLIC_TAGS.copy);
  return ok(`Home page text saved. ${SAVED_SOON}`);
}

export async function saveContactLinks(_prev: FormState, formData: FormData): Promise<FormState> {
  const viewer = await requireAdmin();
  const parsed = parseForm(contactLinksSchema, formData);
  if (!parsed.ok) return parsed.state;
  const v = parsed.data;
  const supabase = await createClient();
  // Keep fields this form doesn't show (e.g. the legal name) as they are.
  const { data: current, error: readError } = await supabase.from("school_settings").select("key, value").eq("key", "contact").maybeSingle();
  if (readError) return fail("Couldn't save. Refresh and try again.");
  const contact = typeof current?.value === "object" && current.value && !Array.isArray(current.value) ? current.value : {};
  const now = new Date().toISOString();
  const rows: { key: string; value: { [key: string]: Json | undefined }; is_public: boolean; updated_by: string; updated_at: string }[] = [
    { key: "whatsapp", value: { link: v.whatsappLink, prefill: v.whatsappPrefill }, is_public: true, updated_by: viewer.userId, updated_at: now },
    { key: "whatsapp_group", value: { link: v.whatsappGroupLink }, is_public: true, updated_by: viewer.userId, updated_at: now },
    {
      key: "contact",
      value: { ...contact, whatsapp_number: v.whatsappNumber, email: v.email, address: v.address, hours: v.hours },
      is_public: true,
      updated_by: viewer.userId,
      updated_at: now,
    },
    { key: "social", value: { instagram_url: v.instagramUrl, youtube_channel_id: v.youtubeChannel }, is_public: true, updated_by: viewer.userId, updated_at: now },
  ];
  const { error } = await supabase.from("school_settings").upsert(rows);
  if (error) return fail("Couldn't save the contact details. Try again.");
  refresh(PUBLIC_TAGS.settings);
  return ok(`Contact details and links saved. ${SAVED_SOON}`);
}

// ---------------------------------------------------------------------------
// Team
// ---------------------------------------------------------------------------
export async function saveTeacher(_prev: FormState, formData: FormData): Promise<FormState> {
  const viewer = await requireAdmin();
  const parsed = parseForm(teacherSchema, formData);
  if (!parsed.ok) return parsed.state;
  const v = parsed.data;
  const supabase = await createClient();

  let photoMediaId: string | undefined;
  if (v.photoPath) {
    const { data, error } = await supabase
      .from("media")
      .insert({ kind: "image", storage_path: v.photoPath, alt_text: v.photoAlt ?? `Portrait of ${v.name}`, uploaded_by: viewer.userId })
      .select("id")
      .single();
    if (error) return fail("Couldn't save the photo. Choose it again and save.");
    photoMediaId = data.id;
  }

  const fields = {
    name: v.name,
    instruments: v.instruments,
    bio: v.bio,
    intro_video_url: v.introVideoUrl,
    is_public: v.isPublic,
    ...(photoMediaId ? { photo_media_id: photoMediaId } : {}),
  };

  let teacherId = v.id;
  if (teacherId) {
    const { data, error } = await supabase.from("teachers").update(fields).eq("id", teacherId).select("id, photo_media_id");
    if (error || !data.length) return fail("Couldn't save. Refresh and try again.");
    // A new description for the photo they already have.
    const existingPhoto = data[0]?.photo_media_id;
    if (!photoMediaId && v.photoAlt && existingPhoto) {
      await supabase.from("media").update({ alt_text: v.photoAlt }).eq("id", existingPhoto);
    }
  } else {
    const sortOrder = await nextSortOrder(supabase, "teachers");
    if (sortOrder === null) return fail("Couldn't add the teacher. Try again.");
    const { data, error } = await supabase.from("teachers").insert({ ...fields, sort_order: sortOrder }).select("id").single();
    if (error) return fail("Couldn't add the teacher. Try again.");
    teacherId = data.id;
  }
  refresh(PUBLIC_TAGS.team);
  if (!v.isPublic) return ok(`${v.name} saved and hidden from the website.`);
  return ok(v.id ? `${v.name} saved. ${SAVED_SOON}` : `${v.name} added to the team page. ${SAVED_SOON}`);
}

// ---------------------------------------------------------------------------
// Ordering (team, showcase, Instagram)
// ---------------------------------------------------------------------------
export async function moveItem(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = parseForm(moveSchema, formData);
  if (!parsed.ok) return fail("Something went wrong. Refresh and try again.");
  const { kind, id, direction } = parsed.data;
  const supabase = await createClient();
  const list =
    kind === "teachers"
      ? await supabase.from("teachers").select("id").order("sort_order").order("created_at")
      : await supabase.from("content_slots").select("id").eq("slot_key", kind).order("sort_order").order("id");
  if (list.error) return fail("Couldn't move it. Refresh and try again.");
  const ids = moveInList(
    list.data.map((r) => r.id),
    id,
    direction,
  );
  const { error } = await supabase.rpc("admin_set_order", { p_kind: kind, p_ids: ids });
  if (error) return fail("The list changed in another tab. Refresh and try again.");
  refresh(kind === "teachers" ? PUBLIC_TAGS.team : kind === "showcase" ? PUBLIC_TAGS.showcase : PUBLIC_TAGS.instagram);
  return ok("Moved.");
}

// ---------------------------------------------------------------------------
// Student showcase
// ---------------------------------------------------------------------------
export async function saveShowcaseItem(_prev: FormState, formData: FormData): Promise<FormState> {
  const viewer = await requireAdmin();
  const parsed = parseForm(showcaseSchema, formData);
  if (!parsed.ok) return parsed.state;
  const v = parsed.data;
  const supabase = await createClient();
  const data: Json = {
    title: v.title,
    ...(v.subtitle ? { subtitle: v.subtitle } : {}),
    video_url: v.videoUrl,
    consent_confirmed_by: viewer.userId,
    consent_confirmed_at: new Date().toISOString(),
  };
  if (v.id) {
    const { data: rows, error } = await supabase.from("content_slots").update({ data }).eq("id", v.id).eq("slot_key", "showcase").select("id");
    if (error || !rows.length) return fail("Couldn't save. Refresh and try again.");
  } else {
    const { count } = await supabase.from("content_slots").select("id", { count: "exact", head: true }).eq("slot_key", "showcase");
    if ((count ?? 0) >= MAX_SHOWCASE_ITEMS) return fail(`The showcase holds up to ${MAX_SHOWCASE_ITEMS} videos. Delete an old one first.`);
    const sortOrder = await nextSortOrder(supabase, "showcase");
    if (sortOrder === null) return fail("Couldn't add the video. Try again.");
    const { error } = await supabase.from("content_slots").insert({ slot_key: "showcase", data, sort_order: sortOrder });
    if (error) return fail("Couldn't add the video. Try again.");
  }
  refresh(PUBLIC_TAGS.showcase);
  return ok(v.id ? `Saved. ${SAVED_SOON}` : `Video added to the showcase. ${SAVED_SOON}`);
}

export async function setSlotVisible(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = parseForm(visibilitySchema, formData);
  if (!parsed.ok) return fail("Something went wrong. Refresh and try again.");
  const supabase = await createClient();
  const { data, error } = await supabase.from("content_slots").update({ is_visible: parsed.data.visible }).eq("id", parsed.data.id).select("slot_key");
  if (error || !data.length) return fail("Couldn't update. Refresh and try again.");
  refresh(data[0]?.slot_key === "instagram" ? PUBLIC_TAGS.instagram : PUBLIC_TAGS.showcase);
  return ok(parsed.data.visible ? "Shown on the website." : "Hidden from the website.");
}

export async function deleteSlot(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = parseForm(slotIdSchema, formData);
  if (!parsed.ok) return fail("Something went wrong. Refresh and try again.");
  const supabase = await createClient();
  const { data, error } = await supabase.from("content_slots").delete().eq("id", parsed.data.id).in("slot_key", ["showcase", "instagram"]).select("slot_key");
  if (error || !data.length) return fail("Couldn't delete. Refresh and try again.");
  refresh(data[0]?.slot_key === "instagram" ? PUBLIC_TAGS.instagram : PUBLIC_TAGS.showcase);
  return ok("Deleted.");
}

// ---------------------------------------------------------------------------
// Instagram posts
// ---------------------------------------------------------------------------
export async function addInstagramPost(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = parseForm(instagramPostSchema, formData);
  if (!parsed.ok) return parsed.state;
  const code = parsed.data.url;
  const supabase = await createClient();
  const existing = await supabase.from("content_slots").select("id, data").eq("slot_key", "instagram");
  if (existing.error) return fail("Couldn't add the post. Try again.");
  if (existing.data.some((r) => typeof r.data === "object" && r.data !== null && !Array.isArray(r.data) && r.data.code === code)) {
    return fail("That post is already on the website.");
  }
  if (existing.data.length >= MAX_INSTAGRAM_POSTS) return fail(`The website shows up to ${MAX_INSTAGRAM_POSTS} posts. Delete an old one first.`);
  const sortOrder = await nextSortOrder(supabase, "instagram");
  if (sortOrder === null) return fail("Couldn't add the post. Try again.");
  const { error } = await supabase.from("content_slots").insert({ slot_key: "instagram", data: { code, url: instagramPostUrl(code) }, sort_order: sortOrder });
  if (error) return fail("Couldn't add the post. Try again.");
  refresh(PUBLIC_TAGS.instagram);
  return ok(`Post added to the home page. ${SAVED_SOON}`);
}

// ---------------------------------------------------------------------------
// Photos
// ---------------------------------------------------------------------------
async function removeObject(supabase: Supabase, path: string | null): Promise<void> {
  const name = path ? objectNameFromPath(path) : null;
  if (!name) return;
  const { error } = await supabase.storage.from(SITE_MEDIA_BUCKET).remove([name]);
  if (error) console.error("website: couldn't remove old photo file", error.message);
}

export async function addPhoto(_prev: FormState, formData: FormData): Promise<FormState> {
  const viewer = await requireAdmin();
  const parsed = parseForm(photoSchema, formData);
  if (!parsed.ok) return parsed.state;
  const supabase = await createClient();
  const { error } = await supabase
    .from("media")
    .insert({ kind: "image", storage_path: parsed.data.photoPath, alt_text: parsed.data.alt, uploaded_by: viewer.userId });
  if (error) return fail("Couldn't save the photo. Choose it again.");
  revalidatePath(PATH);
  return ok("Photo added.");
}

/** New file and/or description for a photo. Every page that uses it updates. */
export async function updatePhoto(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = parseForm(photoUpdateSchema, formData);
  if (!parsed.ok) return parsed.state;
  const v = parsed.data;
  const supabase = await createClient();
  const { data: before, error: readError } = await supabase.from("media").select("storage_path").eq("id", v.id).maybeSingle();
  if (readError || !before) return fail("Couldn't find that photo. Refresh and try again.");
  const patch = v.photoPath ? { alt_text: v.alt, storage_path: v.photoPath, external_url: null } : { alt_text: v.alt };
  const { data, error } = await supabase.from("media").update(patch).eq("id", v.id).select("id");
  if (error || !data.length) return fail("Couldn't save the photo. Try again.");
  if (v.photoPath && before.storage_path !== v.photoPath) await removeObject(supabase, before.storage_path);
  refresh(PUBLIC_TAGS.team, PUBLIC_TAGS.testimonials);
  return ok(v.photoPath ? `Photo replaced everywhere it's used. ${SAVED_SOON}` : "Description saved.");
}

export async function deletePhoto(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = parseForm(slotIdSchema, formData);
  if (!parsed.ok) return fail("Something went wrong. Refresh and try again.");
  const id = parsed.data.id;
  const supabase = await createClient();
  const uses = await Promise.all([
    supabase.from("teachers").select("id", { count: "exact", head: true }).eq("photo_media_id", id),
    supabase.from("testimonials").select("id", { count: "exact", head: true }).eq("photo_media_id", id),
    supabase.from("posts").select("id", { count: "exact", head: true }).eq("cover_media_id", id),
    supabase.from("content_slots").select("id", { count: "exact", head: true }).eq("media_id", id),
    supabase.from("products").select("id", { count: "exact", head: true }).eq("media_id", id),
  ]);
  if (uses.some((u) => u.error)) return fail("Couldn't check where the photo is used. Try again.");
  if (uses.some((u) => (u.count ?? 0) > 0)) return fail("This photo is still on the website. Change it there first, then delete it.");
  const { data, error } = await supabase.from("media").delete().eq("id", id).select("storage_path");
  if (error || !data.length) return fail("Couldn't delete the photo. Refresh and try again.");
  await removeObject(supabase, data[0]?.storage_path ?? null);
  revalidatePath(PATH);
  return ok("Photo deleted.");
}

import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { z } from "zod";
import { env } from "@/lib/env";
import { createPublicClient } from "@/lib/supabase/public";
import { mergeHomeCopy, type HomeCopy } from "./copy";
import type { PublicPlan } from "./pricing";
import { youtubeVideoId } from "./youtube";
import { instagramEmbedUrl, instagramPostUrl } from "@/lib/admin/website";
import { DEFAULT_SETTINGS, parsePublicSettings, PUBLIC_SETTING_KEYS, type PublicSettings } from "./settings";

export type { PublicSettings } from "./settings";

/**
 * Cached readers for the public website. Each one acts as an anonymous
 * visitor (RLS returns only published rows) and is tagged so admin edits can
 * refresh it with revalidateTag(PUBLIC_TAGS.x). A failed read returns
 * { ok: false } so the page shows a fallback instead of crashing.
 */

export const PUBLIC_TAGS = {
  plans: "public:plans",
  team: "public:team",
  testimonials: "public:testimonials",
  showcase: "public:showcase",
  settings: "public:settings",
  copy: "public:copy",
  instagram: "public:instagram",
} as const;

export type Loaded<T> = { ok: true; data: T } | { ok: false };

function fail<T>(what: string, message: string): Loaded<T> {
  console.error(`public content: ${what} failed`, message);
  return { ok: false };
}

/** Public URL for a media row: an external link, or a file in a public Storage bucket ("bucket/path"). */
export function mediaUrl(media: { external_url: string | null; storage_path: string | null } | null): string | null {
  if (!media) return null;
  if (media.external_url) return media.external_url;
  if (media.storage_path) return `${env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/${media.storage_path.replace(/^\/+/, "")}`;
  return null;
}

// ---------------------------------------------------------------------------
// Plans
// ---------------------------------------------------------------------------
export async function getPlans(): Promise<Loaded<PublicPlan[]>> {
  "use cache";
  cacheLife("minutes");
  cacheTag(PUBLIC_TAGS.plans);
  const { data, error } = await createPublicClient()
    .from("plans")
    .select(
      "slug, name, type, sessions_per_month, reschedules_per_month, reschedule_notice_hours, billing_period_months, list_price_inr, was_price_inr, beta_price_inr, beta_starts_at, beta_ends_at, is_popular, sort_order",
    )
    .order("sort_order", { ascending: true })
    .limit(20);
  if (error) return fail("plans", error.message);
  return {
    ok: true,
    data: data.map((p) => ({
      slug: p.slug,
      name: p.name,
      type: p.type,
      sessionsPerMonth: p.sessions_per_month,
      reschedulesPerMonth: p.reschedules_per_month,
      rescheduleNoticeHours: p.reschedule_notice_hours,
      billingPeriodMonths: p.billing_period_months,
      listPrice: p.list_price_inr,
      wasPrice: p.was_price_inr,
      betaPrice: p.beta_price_inr,
      betaStartsAt: p.beta_starts_at,
      betaEndsAt: p.beta_ends_at,
      isPopular: p.is_popular,
    })),
  };
}

// ---------------------------------------------------------------------------
// Team
// ---------------------------------------------------------------------------
export interface TeamMember {
  id: string;
  name: string;
  bio: string | null;
  instruments: string[];
  photoUrl: string | null;
  photoAlt: string;
  introVideoId: string | null;
}

export async function getTeam(): Promise<Loaded<TeamMember[]>> {
  "use cache";
  cacheLife("hours");
  cacheTag(PUBLIC_TAGS.team);
  const { data, error } = await createPublicClient()
    .from("teachers")
    .select("id, name, bio, instruments, intro_video_url, photo:media!teachers_photo_media_id_fkey(external_url, storage_path, alt_text)")
    .order("sort_order", { ascending: true })
    .limit(24);
  if (error) return fail("team", error.message);
  return {
    ok: true,
    data: data.map((t) => ({
      id: t.id,
      name: t.name,
      bio: t.bio,
      instruments: t.instruments,
      photoUrl: mediaUrl(t.photo),
      photoAlt: t.photo?.alt_text ?? `Portrait of ${t.name}`,
      introVideoId: youtubeVideoId(t.intro_video_url),
    })),
  };
}

// ---------------------------------------------------------------------------
// Testimonials (client feedback and client videos)
// ---------------------------------------------------------------------------
export interface Testimonial {
  id: string;
  author: string;
  body: string;
  rating: number;
  instrument: string | null;
  videoId: string | null;
}

export async function getTestimonials(): Promise<Loaded<Testimonial[]>> {
  "use cache";
  cacheLife("hours");
  cacheTag(PUBLIC_TAGS.testimonials);
  const { data, error } = await createPublicClient()
    .from("testimonials")
    .select("id, author_label, body, rating, video_url, program:programs(name)")
    .eq("is_published", true)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: false })
    .limit(24);
  if (error) return fail("testimonials", error.message);
  return {
    ok: true,
    data: data.map((t) => ({
      id: t.id,
      author: t.author_label,
      body: t.body,
      rating: t.rating,
      instrument: t.program?.name ?? null,
      videoId: youtubeVideoId(t.video_url),
    })),
  };
}

// ---------------------------------------------------------------------------
// Student showcase (content_slots with slot_key "showcase")
// ---------------------------------------------------------------------------
const showcaseDataSchema = z.object({
  title: z.string().min(1),
  subtitle: z.string().optional(),
  video_url: z.string().optional(),
});

export interface ShowcaseItem {
  id: string;
  title: string;
  subtitle: string | null;
  videoId: string;
}

export async function getShowcase(): Promise<Loaded<ShowcaseItem[]>> {
  "use cache";
  cacheLife("hours");
  cacheTag(PUBLIC_TAGS.showcase);
  const { data, error } = await createPublicClient()
    .from("content_slots")
    .select("id, data, media:media(external_url, storage_path)")
    .eq("slot_key", "showcase")
    .order("sort_order", { ascending: true })
    .limit(24);
  if (error) return fail("showcase", error.message);
  const items: ShowcaseItem[] = [];
  for (const row of data) {
    const parsed = showcaseDataSchema.safeParse(row.data);
    if (!parsed.success) continue;
    const videoId = youtubeVideoId(parsed.data.video_url ?? mediaUrl(row.media));
    if (!videoId) continue;
    items.push({ id: row.id, title: parsed.data.title, subtitle: parsed.data.subtitle ?? null, videoId });
  }
  return { ok: true, data: items };
}

// ---------------------------------------------------------------------------
// Instagram posts chosen by the admin (content_slots with slot_key "instagram")
// ---------------------------------------------------------------------------
const instagramDataSchema = z.object({ code: z.string().regex(/^[A-Za-z0-9_-]{5,40}$/) });

export interface InstagramPost {
  id: string;
  url: string;
  embedUrl: string;
}

export async function getInstagramPosts(): Promise<Loaded<InstagramPost[]>> {
  "use cache";
  cacheLife("hours");
  cacheTag(PUBLIC_TAGS.instagram);
  const { data, error } = await createPublicClient()
    .from("content_slots")
    .select("id, data")
    .eq("slot_key", "instagram")
    .order("sort_order", { ascending: true })
    .limit(6);
  if (error) return fail("instagram", error.message);
  const posts: InstagramPost[] = [];
  for (const row of data) {
    const parsed = instagramDataSchema.safeParse(row.data);
    if (parsed.success) posts.push({ id: row.id, url: instagramPostUrl(parsed.data.code), embedUrl: instagramEmbedUrl(parsed.data.code) });
  }
  return { ok: true, data: posts };
}

// ---------------------------------------------------------------------------
// Public settings: WhatsApp, contact details, social links
// ---------------------------------------------------------------------------
export async function getPublicSettings(): Promise<PublicSettings> {
  "use cache";
  cacheLife("hours");
  cacheTag(PUBLIC_TAGS.settings);
  const { data, error } = await createPublicClient()
    .from("school_settings")
    .select("key, value")
    .in("key", [...PUBLIC_SETTING_KEYS]);
  if (error) {
    console.error("public content: settings failed", error.message);
    return DEFAULT_SETTINGS;
  }
  return parsePublicSettings(data);
}

/** Home page copy: defaults merged with the admin override in site_content "home". */
export async function getHomeCopy(): Promise<HomeCopy> {
  "use cache";
  cacheLife("hours");
  cacheTag(PUBLIC_TAGS.copy);
  const { data, error } = await createPublicClient().from("site_content").select("value").eq("key", "home").maybeSingle();
  if (error) console.error("public content: home copy failed", error.message);
  return mergeHomeCopy(data?.value ?? {});
}

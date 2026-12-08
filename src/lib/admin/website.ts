/**
 * Rules for the admin "Website content" screen: home page text, contact
 * details and links, team, student showcase, Instagram posts and photos.
 * Pure: no database or browser access, so it is unit tested.
 */
import { z } from "zod";
import { youtubeVideoId } from "@/lib/public/youtube";
import type { HomeCopy } from "@/lib/public/copy";

export const SITE_MEDIA_BUCKET = "site-media";

/** Lists that admins can reorder (admin_set_order p_kind). */
export const ORDER_KINDS = ["teachers", "showcase", "instagram"] as const;
export type OrderKind = (typeof ORDER_KINDS)[number];

export const MAX_INSTAGRAM_POSTS = 6;
export const MAX_SHOWCASE_ITEMS = 24;

// ---------------------------------------------------------------------------
// Small field helpers
// ---------------------------------------------------------------------------
const text = (max: number, label: string) =>
  z.string().trim().max(max, { message: `Keep the ${label} under ${max} characters.` });
const required = (max: number, label: string, message: string) => text(max, label).min(1, { message });
/** Empty input becomes null. */
const optional = (max: number, label: string) => text(max, label).transform((v) => (v === "" ? null : v));
const checkbox = z.literal("on").optional().transform((v) => v === "on");
const uuid = z.uuid({ message: "Something went wrong. Refresh and try again." });

function isHttpUrl(v: string): boolean {
  try {
    const u = new URL(v);
    return u.protocol === "https:" || u.protocol === "http:";
  } catch {
    return false;
  }
}

const optionalUrl = (label: string) =>
  z
    .string()
    .trim()
    .max(500, { message: "That link is too long." })
    .refine((v) => v === "" || isHttpUrl(v), { message: `Paste the full ${label}, starting with https://` })
    .transform((v) => (v === "" ? null : v));

// ---------------------------------------------------------------------------
// YouTube and Instagram links
// ---------------------------------------------------------------------------
const CHANNEL_ID = /^UC[A-Za-z0-9_-]{22}$/;

/** A YouTube channel id from a bare id or a youtube.com/channel/UC… link, else null. */
export function youtubeChannelId(input: string): string | null {
  const v = input.trim();
  if (CHANNEL_ID.test(v)) return v;
  try {
    const u = new URL(v);
    const host = u.hostname.replace(/^www\.|^m\./, "");
    if (host !== "youtube.com") return null;
    const id = u.pathname.match(/^\/channel\/([^/?#]+)/)?.[1] ?? "";
    return CHANNEL_ID.test(id) ? id : null;
  } catch {
    return null;
  }
}

const IG_CODE = /^[A-Za-z0-9_-]{5,40}$/;

/** The post code from an Instagram post or reel link, else null. */
export function instagramPostCode(input: string): string | null {
  try {
    const u = new URL(input.trim());
    const host = u.hostname.replace(/^www\.|^m\./, "");
    if (host !== "instagram.com" && host !== "instagr.am") return null;
    const match = u.pathname.match(/^\/(?:[A-Za-z0-9._]+\/)?(?:p|reel|reels|tv)\/([^/?#]+)/);
    const code = match?.[1] ?? "";
    return IG_CODE.test(code) ? code : null;
  } catch {
    return null;
  }
}

export function instagramPostUrl(code: string): string {
  return `https://www.instagram.com/p/${code}/`;
}

/** Instagram's own embed page for a post (no script or token needed). */
export function instagramEmbedUrl(code: string): string {
  return `https://www.instagram.com/p/${code}/embed/`;
}

const youtubeVideoUrl = (required_: boolean) =>
  z
    .string()
    .trim()
    .max(500, { message: "That link is too long." })
    .refine((v) => (v === "" ? !required_ : youtubeVideoId(v) !== null), {
      message: required_ ? "Paste a YouTube video link, like https://youtu.be/…" : "That isn't a YouTube video link. Leave it empty or paste a youtu.be or youtube.com link.",
    })
    .transform((v) => (v === "" ? null : v));

// ---------------------------------------------------------------------------
// Home page text
// ---------------------------------------------------------------------------
export const PROOF_ROWS = 3;

export const homeTextSchema = z.object({
  announcement: optional(200, "banner"),
  heroEyebrow: required(80, "small line", "Add the small line above the headline."),
  heroTitle: required(120, "headline", "Add a headline."),
  heroSubtitle: required(400, "intro", "Add the intro text."),
  proof1Value: text(24, "number"),
  proof1Label: text(60, "label"),
  proof2Value: text(24, "number"),
  proof2Label: text(60, "label"),
  proof3Value: text(24, "number"),
  proof3Label: text(60, "label"),
});

/** Form values to the stored home copy. Half-filled proof rows are dropped. */
export function toHomeCopy(v: z.output<typeof homeTextSchema>): HomeCopy {
  const rows: [string, string][] = [
    [v.proof1Value, v.proof1Label],
    [v.proof2Value, v.proof2Label],
    [v.proof3Value, v.proof3Label],
  ];
  return {
    announcement: v.announcement,
    heroEyebrow: v.heroEyebrow,
    heroTitle: v.heroTitle,
    heroSubtitle: v.heroSubtitle,
    proof: rows.filter(([value, label]) => value && label).map(([value, label]) => ({ value, label })),
  };
}

// ---------------------------------------------------------------------------
// Contact details and links (school_settings: whatsapp, whatsapp_group, contact, social)
// ---------------------------------------------------------------------------
export const contactLinksSchema = z.object({
  whatsappLink: optionalUrl("WhatsApp chat link").refine((v) => v !== null, { message: "Add the WhatsApp chat link. Every 'Chat on WhatsApp' button uses it." }),
  whatsappPrefill: optional(200, "first message"),
  whatsappGroupLink: optionalUrl("WhatsApp group invite link"),
  whatsappNumber: optional(30, "number"),
  email: z
    .string()
    .trim()
    .max(200)
    .refine((v) => v === "" || z.email().safeParse(v).success, { message: "Enter a valid email address, like name@example.com." })
    .transform((v) => (v === "" ? null : v.toLowerCase())),
  address: optional(300, "address"),
  hours: optional(120, "hours"),
  instagramUrl: optionalUrl("Instagram profile link"),
  youtubeChannel: z
    .string()
    .trim()
    .refine((v) => v === "" || youtubeChannelId(v) !== null, {
      message: "Paste the channel link that has /channel/UC… in it (YouTube > your channel > Share > Copy channel ID).",
    })
    .transform((v) => (v === "" ? null : youtubeChannelId(v))),
});

// ---------------------------------------------------------------------------
// Team
// ---------------------------------------------------------------------------
/** Instrument names the website knows, keyed by what admins may type. Stored as the slug. */
const KNOWN_INSTRUMENTS: Record<string, string> = {
  guitar: "guitar",
  keyboard: "keyboard",
  piano: "keyboard",
  "piano / keyboard": "keyboard",
  vocals: "vocals",
  voice: "vocals",
  singing: "vocals",
  ukulele: "ukulele",
  drums: "drums",
  theory: "theory",
  "music theory": "theory",
};

export const INSTRUMENT_NAMES: Record<string, string> = {
  guitar: "Guitar",
  keyboard: "Piano / keyboard",
  vocals: "Vocals",
  ukulele: "Ukulele",
  drums: "Drums",
  theory: "Music theory",
};

/** "Guitar, piano" to ["guitar", "keyboard"]: known names become slugs, others are kept as typed. No repeats, up to 8. */
export function parseInstruments(raw: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of raw.split(/[,\n]/)) {
    const typed = part.trim().replace(/\s+/g, " ").slice(0, 40);
    if (!typed) continue;
    const value = KNOWN_INSTRUMENTS[typed.toLowerCase()] ?? typed;
    if (seen.has(value.toLowerCase())) continue;
    seen.add(value.toLowerCase());
    out.push(value);
    if (out.length === 8) break;
  }
  return out;
}

/** The stored list back to the text an admin edits. */
export function instrumentsText(list: readonly string[]): string {
  return list.map((i) => INSTRUMENT_NAMES[i] ?? i).join(", ");
}

export const teacherSchema = z.object({
  id: z.union([z.literal(""), uuid]).transform((v) => (v === "" ? null : v)),
  name: required(120, "name", "Add the teacher's name."),
  instruments: z.string().max(400).transform(parseInstruments),
  bio: optional(2000, "bio"),
  introVideoUrl: youtubeVideoUrl(false),
  isPublic: checkbox,
  /** A photo just uploaded in this form ("site-media/…"), or empty to keep the current one. */
  photoPath: z
    .string()
    .trim()
    .refine((v) => v === "" || isSiteMediaPath(v), { message: "The photo upload didn't finish. Choose the photo again." })
    .transform((v) => (v === "" ? null : v)),
  photoAlt: optional(200, "photo description"),
});

// ---------------------------------------------------------------------------
// Showcase and Instagram
// ---------------------------------------------------------------------------
export const showcaseSchema = z.object({
  id: z.union([z.literal(""), uuid]).transform((v) => (v === "" ? null : v)),
  title: required(100, "title", "Add a title, like 'Isha plays Perfect'."),
  subtitle: optional(140, "subtitle"),
  videoUrl: youtubeVideoUrl(true),
  consent: z.literal("on", { message: "Tick this once the family has agreed to show the video." }),
});

export const instagramPostSchema = z.object({
  url: z
    .string()
    .trim()
    .refine((v) => instagramPostCode(v) !== null, {
      message: "Paste a link to one Instagram post or reel (open the post, tap ··· then Copy link).",
    })
    .transform((v) => instagramPostCode(v) ?? ""),
});

export const slotIdSchema = z.object({ id: uuid });
export const visibilitySchema = z.object({ id: uuid, visible: z.enum(["true", "false"]).transform((v) => v === "true") });
export const moveSchema = z.object({
  kind: z.enum(ORDER_KINDS),
  id: uuid,
  direction: z.enum(["up", "down"]),
});

/** The list with one id moved one place up or down; unchanged at the ends or when missing. */
export function moveInList(ids: readonly string[], id: string, direction: "up" | "down"): string[] {
  const out = [...ids];
  const i = out.indexOf(id);
  const j = direction === "up" ? i - 1 : i + 1;
  if (i < 0 || j < 0 || j >= out.length) return out;
  [out[i], out[j]] = [out[j] as string, out[i] as string];
  return out;
}

// ---------------------------------------------------------------------------
// Photos (site-media bucket)
// ---------------------------------------------------------------------------
export const IMAGE_RULES = {
  accept: "image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp",
  types: ["image/jpeg", "image/png", "image/webp"],
  maxMb: 5,
} as const;

export type PhotoFolder = "team" | "blog" | "library";

/** A plain-language problem with a chosen photo, or null when it's fine. */
export function imageProblem(file: { type: string; size: number; name: string }): string | null {
  const typeOk = (IMAGE_RULES.types as readonly string[]).includes(file.type) || /\.(jpe?g|png|webp)$/i.test(file.name);
  if (!typeOk) return "Choose a JPG, PNG or WebP photo. (iPhone HEIC photos: share them as JPG first.)";
  if (file.size > IMAGE_RULES.maxMb * 1024 * 1024) return `That photo is over ${IMAGE_RULES.maxMb} MB. Use a smaller one.`;
  if (file.size === 0) return "That file is empty.";
  return null;
}

/** Object name inside the bucket: <folder>/<stamp>-<random>.<ext>. */
export function photoObjectName(folder: PhotoFolder, fileName: string, stamp: number, random: string): string {
  const ext = (fileName.match(/\.([a-z0-9]{3,4})$/i)?.[1] ?? "jpg").toLowerCase().replace("jpeg", "jpg");
  const safeRandom = random.replace(/[^a-z0-9]/gi, "").slice(0, 8) || "x";
  return `${folder}/${stamp}-${safeRandom}.${ext}`;
}

/** media.storage_path keeps "bucket/object"; this checks it points into site-media. */
export function isSiteMediaPath(path: string): boolean {
  return /^site-media\/(team|blog|library)\/[A-Za-z0-9._-]+\.(jpg|png|webp)$/.test(path);
}

/** "site-media/team/1.jpg" to the object name "team/1.jpg". */
export function objectNameFromPath(path: string): string | null {
  return isSiteMediaPath(path) ? path.slice(SITE_MEDIA_BUCKET.length + 1) : null;
}

export const photoSchema = z.object({
  photoPath: z.string().trim().refine(isSiteMediaPath, { message: "Choose a photo to upload first." }),
  alt: required(200, "description", "Describe the photo in a few words, for people using screen readers."),
});

export const photoUpdateSchema = z.object({
  id: uuid,
  photoPath: z
    .string()
    .trim()
    .refine((v) => v === "" || isSiteMediaPath(v), { message: "The upload didn't finish. Choose the photo again." })
    .transform((v) => (v === "" ? null : v)),
  alt: required(200, "description", "Describe the photo in a few words."),
});

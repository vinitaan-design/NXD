/**
 * Blog rules for the admin screens: post form, web address (slug), and
 * when a post goes live. Pure, so it is unit tested.
 *
 * Scheduling needs no background job: a scheduled post is stored as
 * status "published" with a future publish_at, and the database only shows
 * visitors posts whose publish_at has passed. The public blog refreshes its
 * cache every minute, so the post appears on its own at that time.
 */
import { z } from "zod";
import { isSiteMediaPath } from "./website";
import { fromIstInput } from "./time";

export const BLOG_CATEGORIES = ["Practice tips", "Exams", "Gear", "Student stories", "News"] as const;

export const PUBLISH_CHOICES = ["draft", "now", "schedule"] as const;
export type PublishChoice = (typeof PUBLISH_CHOICES)[number];

export type PostState = "draft" | "scheduled" | "published" | "archived";

export const POST_STATE_LABEL: Record<PostState, string> = {
  draft: "Draft",
  scheduled: "Scheduled",
  published: "Published",
  archived: "Archived",
};

/** What visitors see now: database status plus the publish time. */
export function postState(status: string, publishAt: string | null, now: Date): PostState {
  if (status === "archived") return "archived";
  if (status !== "published" || !publishAt) return "draft";
  return new Date(publishAt).getTime() > now.getTime() ? "scheduled" : "published";
}

/** "Practice like a Pro: 5 tips!" to "practice-like-a-pro-5-tips". */
export function slugify(title: string): string {
  return title
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/g, "");
}

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const text = (max: number, label: string) => z.string().trim().max(max, { message: `Keep the ${label} under ${max} characters.` });
const optional = (max: number, label: string) => text(max, label).transform((v) => (v === "" ? null : v));

export const postSchema = z
  .object({
    id: z.union([z.literal(""), z.uuid()]).transform((v) => (v === "" ? null : v)),
    title: text(150, "title").min(3, { message: "Add a title of at least 3 characters." }),
    slug: z
      .string()
      .trim()
      .toLowerCase()
      .max(80, { message: "Keep the web address under 80 characters." })
      .refine((v) => v === "" || SLUG.test(v), { message: "Use only small letters, numbers and dashes, like practice-tips." }),
    excerpt: optional(300, "summary"),
    body: text(50000, "post").min(20, { message: "Write the post (at least a sentence or two)." }),
    category: optional(40, "category"),
    coverPath: z
      .string()
      .trim()
      .refine((v) => v === "" || isSiteMediaPath(v), { message: "The cover photo upload didn't finish. Choose it again." })
      .transform((v) => (v === "" ? null : v)),
    coverAlt: optional(200, "photo description"),
    removeCover: z.literal("on").optional().transform((v) => v === "on"),
    seoTitle: optional(70, "search title"),
    seoDescription: optional(160, "search description"),
    publish: z.enum(PUBLISH_CHOICES, { message: "Choose when to publish." }),
    publishAt: z.string().trim(),
  })
  .transform((v, ctx) => {
    const slug = v.slug || slugify(v.title);
    if (!slug) {
      ctx.addIssue({ code: "custom", path: ["slug"], message: "Add a web address, like practice-tips." });
      return z.NEVER;
    }
    let scheduledFor: string | null = null;
    if (v.publish === "schedule") {
      const when = v.publishAt ? fromIstInput(v.publishAt) : null;
      if (!when) {
        ctx.addIssue({ code: "custom", path: ["publishAt"], message: "Choose the date and time to publish." });
        return z.NEVER;
      }
      scheduledFor = when;
    }
    return { ...v, slug, scheduledFor };
  });

export type PostInput = z.output<typeof postSchema>;

/** Status and publish time to store for the admin's choice. */
export function publishFields(choice: PublishChoice, scheduledFor: string | null, now: Date): { status: "draft" | "published"; publish_at: string | null } {
  if (choice === "draft") return { status: "draft", publish_at: null };
  if (choice === "schedule" && scheduledFor && new Date(scheduledFor).getTime() > now.getTime()) {
    return { status: "published", publish_at: scheduledFor };
  }
  return { status: "published", publish_at: now.toISOString() };
}

export const postIdSchema = z.object({ id: z.uuid({ message: "Something went wrong. Refresh and try again." }) });

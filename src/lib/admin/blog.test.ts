import { describe, expect, it } from "vitest";
import { postSchema, postState, publishFields, slugify } from "./blog";

const NOW = new Date("2026-12-09T06:00:00Z");

describe("slugify", () => {
  it("makes short, safe web addresses", () => {
    expect(slugify("Practice like a Pro: 5 tips!")).toBe("practice-like-a-pro-5-tips");
    expect(slugify("Rock & Roll Café")).toBe("rock-and-roll-cafe");
    expect(slugify("  ---  ")).toBe("");
    expect(slugify("a".repeat(100)).length).toBe(80);
  });
});

describe("postState", () => {
  it("tells drafts, scheduled and published apart", () => {
    expect(postState("draft", null, NOW)).toBe("draft");
    expect(postState("published", "2026-12-10T00:00:00Z", NOW)).toBe("scheduled");
    expect(postState("published", "2026-12-01T00:00:00Z", NOW)).toBe("published");
    expect(postState("archived", "2026-12-01T00:00:00Z", NOW)).toBe("archived");
  });
});

describe("publishFields", () => {
  it("stores what the database needs for each choice", () => {
    expect(publishFields("draft", null, NOW)).toEqual({ status: "draft", publish_at: null });
    expect(publishFields("now", null, NOW)).toEqual({ status: "published", publish_at: NOW.toISOString() });
    expect(publishFields("schedule", "2026-12-25T04:30:00.000Z", NOW)).toEqual({ status: "published", publish_at: "2026-12-25T04:30:00.000Z" });
    // A time already passed publishes now.
    expect(publishFields("schedule", "2026-12-01T00:00:00.000Z", NOW).publish_at).toBe(NOW.toISOString());
  });
});

describe("postSchema", () => {
  const base = {
    id: "",
    title: "Five warm-ups",
    slug: "",
    excerpt: "",
    body: "Warm up for five minutes before you play.",
    category: "Practice tips",
    coverPath: "",
    coverAlt: "",
    seoTitle: "",
    seoDescription: "",
    publish: "draft",
    publishAt: "",
  };
  it("makes the slug from the title when empty", () => {
    const v = postSchema.parse(base);
    expect(v.slug).toBe("five-warm-ups");
    expect(v.scheduledFor).toBeNull();
  });
  it("reads the schedule time as India time", () => {
    const v = postSchema.parse({ ...base, publish: "schedule", publishAt: "2026-12-25T10:00" });
    expect(v.scheduledFor).toBe("2026-12-25T04:30:00.000Z");
  });
  it("refuses a schedule without a time, bad slugs and other buckets", () => {
    expect(postSchema.safeParse({ ...base, publish: "schedule" }).success).toBe(false);
    expect(postSchema.safeParse({ ...base, slug: "Bad Slug!" }).success).toBe(false);
    expect(postSchema.safeParse({ ...base, coverPath: "sheet-music/x.pdf" }).success).toBe(false);
    expect(postSchema.safeParse({ ...base, body: "short" }).success).toBe(false);
  });
});

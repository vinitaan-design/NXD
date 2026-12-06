import { describe, expect, it } from "vitest";
import { testimonialSchema, whatsappLink } from "./feedback-schemas";

describe("whatsappLink", () => {
  it("treats 10-digit numbers as Indian and keeps international ones", () => {
    expect(whatsappLink("98765 43210")).toBe("https://wa.me/919876543210");
    expect(whatsappLink("+91 98765 43210")).toBe("https://wa.me/919876543210");
    expect(whatsappLink("+1 415 555 0100")).toBe("https://wa.me/14155550100");
  });
  it("returns null for unusable numbers", () => {
    expect(whatsappLink(null)).toBeNull();
    expect(whatsappLink("12345")).toBeNull();
  });
});

describe("testimonialSchema", () => {
  const ok = { authorLabel: "Priya M., parent", body: "Lovely classes every week.", rating: "5", videoUrl: "" };
  it("accepts a review and coerces the rating", () => {
    const r = testimonialSchema.safeParse(ok);
    expect(r.success && r.data.rating).toBe(5);
  });
  it("only accepts YouTube links for video reviews", () => {
    expect(testimonialSchema.safeParse({ ...ok, videoUrl: "https://youtu.be/dQw4w9WgXcQ" }).success).toBe(true);
    expect(testimonialSchema.safeParse({ ...ok, videoUrl: "https://example.com/v.mp4" }).success).toBe(false);
  });
});

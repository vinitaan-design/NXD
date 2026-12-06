import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, parsePublicSettings } from "./settings";
import { mergeHomeCopy, DEFAULT_HOME_COPY } from "./copy";
import { siteUrl } from "./site-url";

describe("parsePublicSettings", () => {
  it("falls back to defaults when nothing is set", () => {
    expect(parsePublicSettings([])).toEqual(DEFAULT_SETTINGS);
  });
  it("reads links and contact details, ignoring bad values", () => {
    const s = parsePublicSettings([
      { key: "whatsapp", value: { link: "https://wa.me/910000000000" } },
      { key: "whatsapp_group", value: { link: "not a url" } },
      { key: "contact", value: { email: "hello@example.com", hours: "", address: null } },
      { key: "social", value: { instagram_url: "https://instagram.com/example" } },
    ]);
    expect(s.whatsappUrl).toBe("https://wa.me/910000000000");
    expect(s.whatsappGroupUrl).toBeNull();
    expect(s.contact).toMatchObject({ email: "hello@example.com", hours: null, address: null });
    expect(s.instagramUrl).toBe("https://instagram.com/example");
    expect(s.youtubeChannelId).toBe(DEFAULT_SETTINGS.youtubeChannelId);
  });
});

describe("mergeHomeCopy", () => {
  it("overrides only valid fields", () => {
    const c = mergeHomeCopy({ heroTitle: "New title", proof: "oops" });
    expect(c).toEqual(DEFAULT_HOME_COPY);
    expect(mergeHomeCopy({ heroTitle: "New title" }).heroTitle).toBe("New title");
    expect(mergeHomeCopy({ announcement: "Beta prices until 31 Dec" }).proof).toEqual(DEFAULT_HOME_COPY.proof);
  });
});

describe("siteUrl", () => {
  it("prefers the configured URL, then Vercel, then localhost", () => {
    expect(siteUrl({ NEXT_PUBLIC_SITE_URL: "https://nxd.example" }).origin).toBe("https://nxd.example");
    expect(siteUrl({ VERCEL_ENV: "preview", VERCEL_URL: "nxd-abc.vercel.app" }).origin).toBe("https://nxd-abc.vercel.app");
    expect(siteUrl({ VERCEL_ENV: "production", VERCEL_PROJECT_PRODUCTION_URL: "nxd.example", VERCEL_URL: "x.vercel.app" }).origin).toBe(
      "https://nxd.example",
    );
    expect(siteUrl({}).origin).toBe("http://localhost:3000");
  });
});

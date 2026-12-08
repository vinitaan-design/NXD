import { describe, expect, it } from "vitest";
import {
  contactLinksSchema,
  homeTextSchema,
  imageProblem,
  instagramPostCode,
  instrumentsText,
  isSiteMediaPath,
  moveInList,
  objectNameFromPath,
  parseInstruments,
  photoObjectName,
  showcaseSchema,
  teacherSchema,
  toHomeCopy,
  youtubeChannelId,
} from "./website";

const CHANNEL = "UCEenfAl8MxUJ3vQEqyCmXCA";

describe("youtubeChannelId", () => {
  it("reads a bare id or a /channel/ link", () => {
    expect(youtubeChannelId(CHANNEL)).toBe(CHANNEL);
    expect(youtubeChannelId(`https://www.youtube.com/channel/${CHANNEL}/videos`)).toBe(CHANNEL);
    expect(youtubeChannelId(`https://m.youtube.com/channel/${CHANNEL}`)).toBe(CHANNEL);
  });
  it("refuses handles and other sites", () => {
    expect(youtubeChannelId("https://www.youtube.com/@nikhilxdsouza")).toBeNull();
    expect(youtubeChannelId(`https://example.com/channel/${CHANNEL}`)).toBeNull();
    expect(youtubeChannelId("hello")).toBeNull();
  });
});

describe("instagramPostCode", () => {
  it("reads posts and reels, with or without a username", () => {
    expect(instagramPostCode("https://www.instagram.com/p/C1a2B3c4D5e/?igsh=abc")).toBe("C1a2B3c4D5e");
    expect(instagramPostCode("https://instagram.com/reel/C1a2B3c4D5e/")).toBe("C1a2B3c4D5e");
    expect(instagramPostCode("https://www.instagram.com/musiclessonsbynxd/reel/C1a2B3c4D5e/")).toBe("C1a2B3c4D5e");
  });
  it("refuses profiles and other sites", () => {
    expect(instagramPostCode("https://www.instagram.com/musiclessonsbynxd/")).toBeNull();
    expect(instagramPostCode("https://evil.com/p/C1a2B3c4D5e/")).toBeNull();
    expect(instagramPostCode("not a link")).toBeNull();
  });
});

describe("home text", () => {
  const base = {
    announcement: "",
    heroEyebrow: "Guitar",
    heroTitle: "Play",
    heroSubtitle: "Intro",
    proof1Value: "4",
    proof1Label: "teachers",
    proof2Value: "10 yrs",
    proof2Label: "",
    proof3Value: "",
    proof3Label: "",
  };
  it("drops half-filled highlights and empties the banner", () => {
    const parsed = homeTextSchema.parse(base);
    expect(toHomeCopy(parsed)).toEqual({ announcement: null, heroEyebrow: "Guitar", heroTitle: "Play", heroSubtitle: "Intro", proof: [{ value: "4", label: "teachers" }] });
  });
  it("needs a headline", () => {
    expect(homeTextSchema.safeParse({ ...base, heroTitle: "  " }).success).toBe(false);
  });
});

describe("contact links", () => {
  const base = {
    whatsappLink: "https://walink.me/jhb4ae",
    whatsappPrefill: "",
    whatsappGroupLink: "",
    whatsappNumber: "+91 91764 80921",
    email: "Hello@Example.com",
    address: "",
    hours: "",
    instagramUrl: "",
    youtubeChannel: `https://www.youtube.com/channel/${CHANNEL}`,
  };
  it("normalises values", () => {
    const v = contactLinksSchema.parse(base);
    expect(v.email).toBe("hello@example.com");
    expect(v.youtubeChannel).toBe(CHANNEL);
    expect(v.whatsappGroupLink).toBeNull();
  });
  it("needs the WhatsApp chat link and real URLs", () => {
    expect(contactLinksSchema.safeParse({ ...base, whatsappLink: "" }).success).toBe(false);
    expect(contactLinksSchema.safeParse({ ...base, instagramUrl: "instagram.com/x" }).success).toBe(false);
    expect(contactLinksSchema.safeParse({ ...base, youtubeChannel: "https://www.youtube.com/@nxd" }).success).toBe(false);
  });
});

describe("team", () => {
  it("turns typed instruments into known slugs", () => {
    expect(parseInstruments("Guitar, piano, Guitar,  Carnatic violin ")).toEqual(["guitar", "keyboard", "Carnatic violin"]);
    expect(instrumentsText(["guitar", "keyboard", "Carnatic violin"])).toBe("Guitar, Piano / keyboard, Carnatic violin");
  });
  it("accepts only finished site-media uploads", () => {
    const base = { id: "", name: "Nikhil", instruments: "guitar", bio: "", introVideoUrl: "", photoAlt: "" };
    expect(teacherSchema.parse({ ...base, photoPath: "" }).photoPath).toBeNull();
    expect(teacherSchema.parse({ ...base, photoPath: "site-media/team/1-abc.jpg", isPublic: "on" }).isPublic).toBe(true);
    expect(teacherSchema.safeParse({ ...base, photoPath: "sheet-music/pieces/x.pdf" }).success).toBe(false);
    expect(teacherSchema.safeParse({ ...base, introVideoUrl: "https://vimeo.com/1" }).success).toBe(false);
  });
});

describe("showcase", () => {
  it("needs a YouTube link and the family's consent", () => {
    const base = { id: "", title: "Isha", subtitle: "", videoUrl: "https://youtu.be/nU-DDcIj1WE" };
    expect(showcaseSchema.safeParse({ ...base, consent: "on" }).success).toBe(true);
    expect(showcaseSchema.safeParse(base).success).toBe(false);
    expect(showcaseSchema.safeParse({ ...base, videoUrl: "https://example.com", consent: "on" }).success).toBe(false);
  });
});

describe("ordering", () => {
  it("moves one place and stops at the ends", () => {
    expect(moveInList(["a", "b", "c"], "b", "up")).toEqual(["b", "a", "c"]);
    expect(moveInList(["a", "b", "c"], "b", "down")).toEqual(["a", "c", "b"]);
    expect(moveInList(["a", "b", "c"], "a", "up")).toEqual(["a", "b", "c"]);
    expect(moveInList(["a", "b", "c"], "z", "down")).toEqual(["a", "b", "c"]);
  });
});

describe("photos", () => {
  it("checks type and size", () => {
    expect(imageProblem({ type: "image/jpeg", size: 1000, name: "a.jpg" })).toBeNull();
    expect(imageProblem({ type: "image/heic", size: 1000, name: "a.heic" })).toMatch(/JPG/);
    expect(imageProblem({ type: "image/png", size: 6 * 1024 * 1024, name: "a.png" })).toMatch(/5 MB/);
  });
  it("builds safe object names inside the bucket", () => {
    const name = photoObjectName("team", "My Photo.JPEG", 1700, "1f2e-3d4c-xyz");
    expect(name).toBe("team/1700-1f2e3d4c.jpg");
    expect(isSiteMediaPath(`site-media/${name}`)).toBe(true);
    expect(objectNameFromPath(`site-media/${name}`)).toBe(name);
    expect(isSiteMediaPath("site-media/../secrets.jpg")).toBe(false);
    expect(objectNameFromPath("musiclessonsbynxd.com/a.jpg")).toBeNull();
  });
});

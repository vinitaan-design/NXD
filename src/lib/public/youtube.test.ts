import { describe, expect, it } from "vitest";
import { uploadsPlaylistId, youtubeVideoId } from "./youtube";

describe("youtubeVideoId", () => {
  it.each([
    ["https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=10s", "dQw4w9WgXcQ"],
    ["https://youtu.be/dQw4w9WgXcQ?si=abc", "dQw4w9WgXcQ"],
    ["https://m.youtube.com/shorts/dQw4w9WgXcQ", "dQw4w9WgXcQ"],
    ["https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ", "dQw4w9WgXcQ"],
  ])("reads %s", (url, id) => {
    expect(youtubeVideoId(url)).toBe(id);
  });

  it.each([null, "", "not a url", "https://vimeo.com/123", "https://youtube.com/watch?v=short", "https://evil.example/watch?v=dQw4w9WgXcQ"])(
    "rejects %s",
    (url) => {
      expect(youtubeVideoId(url)).toBeNull();
    },
  );
});

describe("uploadsPlaylistId", () => {
  it("turns a channel id into its uploads playlist", () => {
    expect(uploadsPlaylistId("UCEenfAl8MxUJ3vQEqyCmXCA")).toBe("UUEenfAl8MxUJ3vQEqyCmXCA");
  });
  it("rejects anything else", () => {
    expect(uploadsPlaylistId("PL123")).toBeNull();
  });
});

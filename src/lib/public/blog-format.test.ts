import { describe, expect, it } from "vitest";
import { autoExcerpt, parseBody, parseInline, readingMinutes, safeHref } from "./blog-format";

describe("parseInline", () => {
  it("reads bold, italic and links", () => {
    expect(parseInline("Play **slowly**, then *faster*. See [tips](https://nxd.example/tips).")).toEqual([
      { kind: "text", text: "Play " },
      { kind: "bold", text: "slowly" },
      { kind: "text", text: ", then " },
      { kind: "italic", text: "faster" },
      { kind: "text", text: ". See " },
      { kind: "link", text: "tips", href: "https://nxd.example/tips" },
      { kind: "text", text: "." },
    ]);
  });
  it("keeps unsafe links as plain text", () => {
    expect(parseInline("[x](javascript:alert(1))")[0]).toMatchObject({ kind: "text" });
    expect(safeHref("data:text/html,hi")).toBeNull();
    expect(safeHref("//evil.com")).toBeNull();
    expect(safeHref("/book-trial")).toBe("/book-trial");
    expect(safeHref("mailto:hi@example.com")).toBe("mailto:hi@example.com");
  });
});

describe("parseBody", () => {
  it("turns plain text into blocks", () => {
    const body = [
      "## Warm up",
      "Start with five minutes",
      "of finger stretches.",
      "",
      "- Chromatic runs",
      "- Spider walk",
      "1. Tune up",
      "2. Play",
      "> Practice makes progress.",
      "",
      "https://youtu.be/nU-DDcIj1WE",
      "### Done",
    ].join("\n");
    expect(parseBody(body)).toEqual([
      { kind: "h2", text: "Warm up" },
      { kind: "p", content: [{ kind: "text", text: "Start with five minutes of finger stretches." }] },
      { kind: "ul", items: [[{ kind: "text", text: "Chromatic runs" }], [{ kind: "text", text: "Spider walk" }]] },
      { kind: "ol", items: [[{ kind: "text", text: "Tune up" }], [{ kind: "text", text: "Play" }]] },
      { kind: "quote", content: [{ kind: "text", text: "Practice makes progress." }] },
      { kind: "video", videoId: "nU-DDcIj1WE" },
      { kind: "h3", text: "Done" },
    ]);
  });
  it("never produces HTML from typed tags", () => {
    expect(parseBody("<script>alert(1)</script>")).toEqual([{ kind: "p", content: [{ kind: "text", text: "<script>alert(1)</script>" }] }]);
  });
  it("handles Windows line endings and empty bodies", () => {
    expect(parseBody("a\r\n\r\nb")).toHaveLength(2);
    expect(parseBody("")).toEqual([]);
  });
});

describe("summaries", () => {
  it("cuts at a word and skips headings and marks", () => {
    const body = `## Title\n**Daily** practice ${"word ".repeat(60)}`;
    const ex = autoExcerpt(body, 50);
    expect(ex.startsWith("Daily practice")).toBe(true);
    expect(ex.endsWith("…")).toBe(true);
    expect(ex.length).toBeLessThanOrEqual(51);
  });
  it("estimates reading time", () => {
    expect(readingMinutes("short")).toBe(1);
    expect(readingMinutes("word ".repeat(1000))).toBe(5);
  });
});

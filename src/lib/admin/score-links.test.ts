import { describe, expect, it } from "vitest";
import { parseScoreLink } from "./score-links";

describe("parseScoreLink", () => {
  it("turns MuseScore score links and embed code into the official embed", () => {
    expect(parseScoreLink("https://musescore.com/user/123/scores/456")).toEqual({
      site: "musescore",
      url: "https://musescore.com/user/123/scores/456",
      embedUrl: "https://musescore.com/user/123/scores/456/embed",
    });
    expect(parseScoreLink('<iframe width="100%" height="394" src="https://musescore.com/user/1/scores/2/s/Ab-3/embed" frameborder="0"></iframe>')?.embedUrl).toBe(
      "https://musescore.com/user/1/scores/2/s/Ab-3/embed",
    );
  });
  it("keeps other MuseScore pages as a plain link", () => {
    expect(parseScoreLink("https://musescore.com/official_scores/scores/99")).toEqual({
      site: "musescore",
      url: "https://musescore.com/official_scores/scores/99",
      embedUrl: null,
    });
  });
  it("accepts Ultimate Guitar and Songsterr as links only", () => {
    expect(parseScoreLink("https://tabs.ultimate-guitar.com/tab/oasis/wonderwall-chords-39144")?.site).toBe("ultimate-guitar");
    expect(parseScoreLink("https://www.songsterr.com/a/wsa/x-tab-s439")).toMatchObject({ site: "songsterr", embedUrl: null });
  });
  it("refuses other sites and look-alikes", () => {
    expect(parseScoreLink("https://evil-musescore.com/user/1/scores/2")).toBeNull();
    expect(parseScoreLink("https://example.com/?musescore.com")).toBeNull();
    expect(parseScoreLink("javascript:alert(1)")).toBeNull();
    expect(parseScoreLink("not a link")).toBeNull();
  });
});

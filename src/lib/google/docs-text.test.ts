import { describe, expect, it } from "vitest";
import { docIdFromUrl, docToText, googleDocSchema } from "./docs-text";

const ID = "1-DBzM4fQjpFNF1_scXU9hkWv3tFkqOPZ4tZxqzKrvb8";

describe("docIdFromUrl", () => {
  it("reads the id from Docs links and bare ids", () => {
    expect(docIdFromUrl(`https://docs.google.com/document/d/${ID}/edit?usp=drivesdk`)).toBe(ID);
    expect(docIdFromUrl(`https://docs.google.com/document/u/1/d/${ID}/view`)).toBe(ID);
    expect(docIdFromUrl(`  ${ID}  `)).toBe(ID);
  });
  it("refuses other sites and non-document links", () => {
    expect(docIdFromUrl(`https://evil.example/document/d/${ID}/edit`)).toBeNull();
    expect(docIdFromUrl(`https://docs.google.com/spreadsheets/d/${ID}/edit`)).toBeNull();
    expect(docIdFromUrl("not a link")).toBeNull();
    expect(docIdFromUrl("")).toBeNull();
  });
});

const para = (...runs: string[]) => ({ paragraph: { elements: runs.map((content) => ({ textRun: { content } })) } });

describe("docToText", () => {
  it("keeps chord spacing and tidies blank lines", () => {
    const doc = googleDocSchema.parse({
      title: "Song",
      body: {
        content: [
          {},
          para(" \n"),
          para("[Verse]\n"),
          para("  Am      C   \n"),
          para("Line ", "one\n"),
          para("\n"),
          para("\n"),
          para("\n"),
          para("[Chorus]\u000bnext\n"),
          para(" \n"),
        ],
      },
    });
    expect(docToText(doc)).toBe("[Verse]\n  Am      C\nLine one\n\n[Chorus]\nnext");
  });
  it("reads tables cell by cell", () => {
    const doc = googleDocSchema.parse({
      body: { content: [{ table: { tableRows: [{ tableCells: [{ content: [para("Am\n")] }, { content: [para("x02210\n")] }] }] } }] },
    });
    expect(docToText(doc)).toBe("Am    x02210");
  });
  it("handles an empty document", () => {
    expect(docToText(googleDocSchema.parse({}))).toBe("");
  });
});

import { z } from "zod";

/** Read-only access to Google Docs, used to copy a song or lesson's text into the library. */
export const DOCS_SCOPE = "https://www.googleapis.com/auth/documents.readonly";

const DOC_ID = /^[A-Za-z0-9_-]{20,200}$/;

/** The document id from a Google Docs link (or a bare id). Null when it isn't one. */
export function docIdFromUrl(raw: string): string | null {
  const v = raw.trim();
  if (DOC_ID.test(v)) return v;
  let url: URL;
  try {
    url = new URL(v);
  } catch {
    return null;
  }
  if (url.hostname !== "docs.google.com") return null;
  const m = /^\/document\/(?:u\/\d+\/)?d\/([A-Za-z0-9_-]+)/.exec(url.pathname);
  return m?.[1] && DOC_ID.test(m[1]) ? m[1] : null;
}

type TextRun = { content?: string };
type ParagraphElement = { textRun?: TextRun };
type Paragraph = { elements?: ParagraphElement[] };
type TableCell = { content?: StructuralElement[] };
type TableRow = { tableCells?: TableCell[] };
type Table = { tableRows?: TableRow[] };
type StructuralElement = { paragraph?: Paragraph; table?: Table };

const structural: z.ZodType<StructuralElement> = z.lazy(() =>
  z.object({
    paragraph: z
      .object({ elements: z.array(z.object({ textRun: z.object({ content: z.string().optional() }).optional() })).optional() })
      .optional(),
    table: z
      .object({
        tableRows: z
          .array(z.object({ tableCells: z.array(z.object({ content: z.array(structural).optional() })).optional() }))
          .optional(),
      })
      .optional(),
  }),
);

export const googleDocSchema = z.object({
  title: z.string().default(""),
  body: z.object({ content: z.array(structural).default([]) }).default({ content: [] }),
});
export type GoogleDoc = z.infer<typeof googleDocSchema>;

function elementsText(items: readonly StructuralElement[]): string {
  let out = "";
  for (const item of items) {
    if (item.paragraph) {
      out += (item.paragraph.elements ?? []).map((e) => e.textRun?.content ?? "").join("");
    } else if (item.table) {
      for (const row of item.table.tableRows ?? []) {
        const cells = (row.tableCells ?? []).map((c) => elementsText(c.content ?? []).replace(/\n+$/, ""));
        out += `${cells.join("    ")}\n`;
      }
    }
  }
  return out;
}

/**
 * Plain text of a document, laid out for the lesson page: chord lines keep
 * their spaces, trailing spaces go, blank runs shrink to one empty line and
 * leading and trailing blank lines are dropped.
 */
export function docToText(doc: GoogleDoc): string {
  return elementsText(doc.body.content)
    .replace(/\r/g, "")
    .replace(/[\u000b\u000c]/g, "\n")
    .replace(/ /g, " ")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/^(?:[ \t]*\n)+/, "")
    .trimEnd();
}

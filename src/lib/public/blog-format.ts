/**
 * The blog's writing format: plain text with a few easy marks, so admins
 * never deal with HTML. Parsed into blocks that React renders (no raw HTML,
 * so nothing typed can inject scripts).
 *
 *   ## Heading            ### Smaller heading
 *   - bullet              1. numbered
 *   > quote               **bold**   *italic*   [link text](https://…)
 *   A YouTube link alone on a line becomes a video.
 *   A blank line starts a new paragraph.
 */
import { youtubeVideoId } from "./youtube";

export type Inline =
  | { kind: "text"; text: string }
  | { kind: "bold"; text: string }
  | { kind: "italic"; text: string }
  | { kind: "link"; text: string; href: string };

export type Block =
  | { kind: "h2" | "h3"; text: string }
  | { kind: "p" | "quote"; content: Inline[] }
  | { kind: "ul" | "ol"; items: Inline[][] }
  | { kind: "video"; videoId: string };

const INLINE = /\*\*([^*]+)\*\*|\*([^*\s][^*]*)\*|\[([^\]]+)\]\(([^)\s]+)\)/g;

/** Only web and mail links; anything else (javascript:, data:) stays plain text. */
export function safeHref(raw: string): string | null {
  if (raw.startsWith("/") && !raw.startsWith("//")) return raw;
  try {
    const u = new URL(raw);
    return u.protocol === "https:" || u.protocol === "http:" || u.protocol === "mailto:" ? u.toString() : null;
  } catch {
    return null;
  }
}

export function parseInline(text: string): Inline[] {
  const out: Inline[] = [];
  let last = 0;
  for (const m of text.matchAll(INLINE)) {
    const at = m.index ?? 0;
    if (at > last) out.push({ kind: "text", text: text.slice(last, at) });
    if (m[1] !== undefined) out.push({ kind: "bold", text: m[1] });
    else if (m[2] !== undefined) out.push({ kind: "italic", text: m[2] });
    else if (m[3] !== undefined && m[4] !== undefined) {
      const href = safeHref(m[4]);
      out.push(href ? { kind: "link", text: m[3], href } : { kind: "text", text: m[0] });
    }
    last = at + m[0].length;
  }
  if (last < text.length) out.push({ kind: "text", text: text.slice(last) });
  return out;
}

const BULLET = /^\s*[-*•]\s+(.*)$/;
const NUMBER = /^\s*\d+[.)]\s+(.*)$/;

export function parseBody(body: string): Block[] {
  const blocks: Block[] = [];
  let para: string[] = [];
  let list: { kind: "ul" | "ol"; items: Inline[][] } | null = null;
  let quote: string[] = [];

  const flush = () => {
    if (para.length) blocks.push({ kind: "p", content: parseInline(para.join(" ")) });
    if (list) blocks.push(list);
    if (quote.length) blocks.push({ kind: "quote", content: parseInline(quote.join(" ")) });
    para = [];
    list = null;
    quote = [];
  };

  for (const raw of body.replace(/\r\n?/g, "\n").split("\n")) {
    const line = raw.trim();
    if (!line) {
      flush();
      continue;
    }
    const heading = line.match(/^(#{2,3})\s+(.+)$/);
    if (heading) {
      flush();
      blocks.push({ kind: heading[1] === "##" ? "h2" : "h3", text: (heading[2] ?? "").trim() });
      continue;
    }
    const videoId = /^\S+$/.test(line) ? youtubeVideoId(line) : null;
    if (videoId) {
      flush();
      blocks.push({ kind: "video", videoId });
      continue;
    }
    const bullet = line.match(BULLET);
    const number = bullet ? null : line.match(NUMBER);
    if (bullet || number) {
      const kind = bullet ? "ul" : "ol";
      if (para.length || quote.length || (list && list.kind !== kind)) flush();
      list ??= { kind, items: [] };
      list.items.push(parseInline((bullet ?? number)?.[1] ?? ""));
      continue;
    }
    if (line.startsWith(">")) {
      if (para.length || list) flush();
      quote.push(line.replace(/^>\s?/, ""));
      continue;
    }
    if (list || quote.length) flush();
    para.push(line);
  }
  flush();
  return blocks;
}

/** Plain words of a body (for reading time and auto summaries). */
export function plainText(body: string): string {
  return body
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/[*#>]/g, "")
    .replace(/^\s*(?:[-•]|\d+[.)])\s+/gm, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function readingMinutes(body: string): number {
  const words = plainText(body).split(" ").filter(Boolean).length;
  return Math.max(1, Math.round(words / 200));
}

/** A summary from the first words of the body, cut at a word, for posts without one. */
export function autoExcerpt(body: string, max = 180): string {
  const text = plainText(body.replace(/^#{2,3}\s.*$/gm, ""));
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), 40)).replace(/[,.;:\s]+$/, "")}…`;
}

import Link from "next/link";
import type { ReactNode } from "react";
import { parseBody, type Inline } from "@/lib/public/blog-format";
import { VideoFacade } from "./video-facade";

function renderInline(parts: Inline[]): ReactNode[] {
  return parts.map((part, i) => {
    switch (part.kind) {
      case "bold":
        return <strong key={i}>{part.text}</strong>;
      case "italic":
        return <em key={i}>{part.text}</em>;
      case "link":
        return part.href.startsWith("/") ? (
          <Link key={i} href={part.href}>
            {part.text}
          </Link>
        ) : (
          <a key={i} href={part.href} target="_blank" rel="noopener noreferrer">
            {part.text}
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
        );
      default:
        return part.text;
    }
  });
}

/** A post body in the blog's plain-text format, rendered without raw HTML. */
export function BlogBody({ body, title }: { body: string; title: string }) {
  const blocks = parseBody(body);
  return (
    <div className="prose">
      {blocks.map((block, i) => {
        switch (block.kind) {
          case "h2":
            return <h2 key={i}>{block.text}</h2>;
          case "h3":
            return <h3 key={i}>{block.text}</h3>;
          case "quote":
            return <blockquote key={i}>{renderInline(block.content)}</blockquote>;
          case "ul":
            return (
              <ul key={i}>
                {block.items.map((item, j) => (
                  <li key={j}>{renderInline(item)}</li>
                ))}
              </ul>
            );
          case "ol":
            return (
              <ol key={i}>
                {block.items.map((item, j) => (
                  <li key={j}>{renderInline(item)}</li>
                ))}
              </ol>
            );
          case "video":
            return (
              <div key={i} className="prose-video">
                <VideoFacade source={{ kind: "video", id: block.videoId }} title={`Video in “${title}”`} />
              </div>
            );
          default:
            return <p key={i}>{renderInline(block.content)}</p>;
        }
      })}
    </div>
  );
}

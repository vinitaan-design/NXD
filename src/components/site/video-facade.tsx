"use client";

import Image from "next/image";
import { useState } from "react";
import { playlistEmbedUrl, videoEmbedUrl, videoThumbnailUrl } from "@/lib/public/youtube";

type Source = { kind: "video"; id: string } | { kind: "playlist"; id: string };

interface VideoFacadeProps {
  source: Source;
  title: string;
  /** Short line shown over the poster, e.g. the student's piece. */
  caption?: string;
}

/**
 * Shows a poster until the visitor presses play, then loads the
 * privacy-enhanced YouTube player. Keeps pages fast and sets no YouTube
 * cookies until someone chooses to watch.
 */
export function VideoFacade({ source, title, caption }: VideoFacadeProps) {
  const [playing, setPlaying] = useState(false);
  const src = source.kind === "video" ? videoEmbedUrl(source.id) : playlistEmbedUrl(source.id);
  if (playing) {
    return (
      <div className="vid">
        <iframe
          src={src}
          title={title}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          referrerPolicy="strict-origin-when-cross-origin"
          allowFullScreen
        />
      </div>
    );
  }
  return (
    <button type="button" className="vid vid-poster" onClick={() => setPlaying(true)} aria-label={`Play video: ${title}`}>
      {source.kind === "video" ? (
        <Image src={videoThumbnailUrl(source.id)} alt="" fill sizes="(max-width: 860px) 100vw, 400px" style={{ objectFit: "cover" }} />
      ) : null}
      <span className="vid-play" aria-hidden="true" />
      {caption ? <span className="vid-cap">{caption}</span> : null}
    </button>
  );
}

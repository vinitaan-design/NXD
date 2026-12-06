import type { ReactNode } from "react";
import { Card } from "@/components/ui/card";
import { ErrorState } from "@/components/ui/states";
import { getShowcase } from "@/lib/public/content";
import { channelUrl, uploadsPlaylistId } from "@/lib/public/youtube";
import { LinkButton } from "@/components/ui/button";
import { VideoFacade } from "./video-facade";

/** Student performances chosen by the admin (shown only with guardian consent). */
export async function ShowcaseGrid({ limit, empty = null }: { limit?: number; empty?: ReactNode }) {
  const result = await getShowcase();
  if (!result.ok) return <ErrorState title="The showcase didn't load">Refresh the page to try again.</ErrorState>;
  const items = typeof limit === "number" ? result.data.slice(0, limit) : result.data;
  if (!items.length) return empty;
  return (
    <div className="grid g4">
      {items.map((item) => (
        <figure key={item.id} className="stack" style={{ margin: 0 }}>
          <VideoFacade source={{ kind: "video", id: item.videoId }} title={item.title} caption={item.title} />
          {item.subtitle ? <figcaption className="small muted">{item.subtitle}</figcaption> : null}
        </figure>
      ))}
    </div>
  );
}

/** The latest uploads from the NXD YouTube channel, as one playlist player. No API key needed. */
export function YouTubeChannel({ channelId }: { channelId: string }) {
  const playlist = uploadsPlaylistId(channelId);
  return (
    <div className="yt">
      {playlist ? (
        <VideoFacade source={{ kind: "playlist", id: playlist }} title="Latest videos from Music Lessons by NXD on YouTube" caption="Latest from our YouTube channel" />
      ) : null}
      <div className="stack">
        <h3>Watch us on YouTube</h3>
        <p className="muted">Lessons, tips and student performances. Subscribe to get new videos as they come out.</p>
        <div>
          <LinkButton href={channelUrl(channelId)} external variant="brand">
            Open the YouTube channel
          </LinkButton>
        </div>
      </div>
    </div>
  );
}

/** Compact YouTube card for the home page (prototype layout). */
export function YouTubeCard({ channelId }: { channelId: string }) {
  const playlist = uploadsPlaylistId(channelId);
  return (
    <Card className="stack">
      <div className="row between">
        <h2 className="h3">YouTube</h2>
        <LinkButton href={channelUrl(channelId)} external size="sm">
          Open channel
        </LinkButton>
      </div>
      {playlist ? (
        <VideoFacade source={{ kind: "playlist", id: playlist }} title="Latest videos from Music Lessons by NXD on YouTube" caption="Latest uploads" />
      ) : null}
      <p className="muted small">Lessons, tips and student performances from our channel.</p>
    </Card>
  );
}

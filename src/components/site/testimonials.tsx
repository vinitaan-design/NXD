import { Card } from "@/components/ui/card";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { LinkButton } from "@/components/ui/button";
import { getTestimonials } from "@/lib/public/content";
import { Stars } from "./stars";
import { VideoFacade } from "./video-facade";

/** Written client feedback. Only published testimonials are visible to visitors. */
export async function TestimonialGrid({ limit }: { limit?: number }) {
  const result = await getTestimonials();
  if (!result.ok) return <ErrorState title="Reviews didn't load">Refresh the page to try again.</ErrorState>;
  const written = result.data.filter((t) => !t.videoId);
  const shown = typeof limit === "number" ? written.slice(0, limit) : written;
  if (!shown.length) {
    return (
      <EmptyState title="Reviews are coming soon" action={<LinkButton href="/book-trial" variant="primary">Book a free trial class</LinkButton>}>
        <p>We&apos;re collecting feedback from our students and parents. Try a class and see for yourself.</p>
      </EmptyState>
    );
  }
  return (
    <div className="grid g3">
      {shown.map((t) => (
        <Card key={t.id} className="quote">
          <Stars rating={t.rating} />
          <blockquote>
            <p>{t.body}</p>
          </blockquote>
          <p className="muted small">
            {t.author}
            {t.instrument ? ` · ${t.instrument}` : ""}
          </p>
        </Card>
      ))}
    </div>
  );
}

/** Client video reviews: testimonials that carry a YouTube link. Renders nothing when there are none. */
export async function ClientVideos({ limit }: { limit?: number }) {
  const result = await getTestimonials();
  if (!result.ok) return null;
  const videos = result.data.filter((t): t is typeof t & { videoId: string } => t.videoId !== null);
  const shown = typeof limit === "number" ? videos.slice(0, limit) : videos;
  if (!shown.length) return null;
  return (
    <div className="grid g3">
      {shown.map((t) => (
        <figure key={t.id} className="stack" style={{ margin: 0 }}>
          <VideoFacade source={{ kind: "video", id: t.videoId }} title={`Video review from ${t.author}`} caption={t.author} />
          <figcaption className="small muted">{t.body}</figcaption>
        </figure>
      ))}
    </div>
  );
}

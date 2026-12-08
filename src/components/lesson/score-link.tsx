import { LinkButton } from "@/components/ui/button";
import { parseScoreLink, SCORE_SITE_LABEL } from "@/lib/admin/score-links";

/**
 * A lesson's score link: MuseScore's own player for MuseScore scores, and an
 * "Open on …" button for everything else (Ultimate Guitar, Songsterr).
 */
export function ScoreLink({ url, title }: { url: string; title: string }) {
  const link = parseScoreLink(url);
  if (!link) return null;
  const site = SCORE_SITE_LABEL[link.site];
  const open = (
    <LinkButton href={link.url} external size="sm" variant={link.embedUrl ? "ghost" : "primary"}>
      Open on {site}
    </LinkButton>
  );
  if (!link.embedUrl) {
    return (
      <div className="row" style={{ justifyContent: "space-between" }}>
        <p className="small">
          <b>Score:</b> {title} on {site}
        </p>
        {open}
      </div>
    );
  }
  return (
    <figure className="stack" style={{ gap: 6, margin: 0 }}>
      <figcaption className="row small" style={{ justifyContent: "space-between" }}>
        <b>Score from {site}</b>
        {open}
      </figcaption>
      <iframe
        src={link.embedUrl}
        title={`${title}: score from ${site}`}
        loading="lazy"
        allow="autoplay; fullscreen"
        allowFullScreen
        referrerPolicy="strict-origin-when-cross-origin"
        style={{ width: "100%", height: 480, border: 0, borderRadius: 8, background: "var(--line)" }}
      />
      <p className="muted small">If the score doesn&rsquo;t show, use &ldquo;Open on {site}&rdquo;.</p>
    </figure>
  );
}

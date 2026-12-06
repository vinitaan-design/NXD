import { LinkButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { PublicSettings } from "@/lib/public/content";

/** Free plan entry point: the NXD Tribe WhatsApp group. Falls back to the chat link until a group invite is set. */
export function WhatsAppGroupCard({ settings }: { settings: PublicSettings }) {
  const href = settings.whatsappGroupUrl ?? settings.whatsappUrl;
  return (
    <Card className="stack wa">
      <div className="eyebrow" style={{ color: "var(--good)" }}>
        WhatsApp
      </div>
      <h2 className="h3">Join the NXD Tribe practice group</h2>
      <p className="small">Daily practice prompts, batch announcements and a place to share your progress.</p>
      <div className="row">
        <LinkButton href={href} external variant="brand">
          {settings.whatsappGroupUrl ? "Join the group" : "Ask to join on WhatsApp"}
        </LinkButton>
        {settings.contact.whatsappNumber ? <span className="mono small">{settings.contact.whatsappNumber}</span> : null}
      </div>
    </Card>
  );
}

/** Instagram card. Links to the profile once an admin sets it; a live grid needs a Meta access token (later). */
export function InstagramCard({ url }: { url: string | null }) {
  return (
    <Card className="stack">
      <div className="row between">
        <h2 className="h3">Instagram</h2>
        {url ? (
          <LinkButton href={url} external size="sm">
            Follow us
          </LinkButton>
        ) : null}
      </div>
      <p className="muted small">Short clips from classes, student milestones and practice reels.</p>
      <div className="feed" aria-hidden="true">
        {["Reels", "Batch jams", "Practice tips", "Student of the month", "Exam results", "Behind the scenes"].map((label) => (
          <span key={label}>{label}</span>
        ))}
      </div>
      {url ? null : <p className="muted small">Our Instagram link is coming soon.</p>}
    </Card>
  );
}

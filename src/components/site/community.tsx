import { LinkButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { PublicSettings } from "@/lib/public/content";

/** Free plan entry point: the NXD WhatsApp community. Falls back to the chat link until a group invite is set. */
export function WhatsAppGroupCard({ settings }: { settings: PublicSettings }) {
  const href = settings.whatsappGroupUrl ?? settings.whatsappUrl;
  return (
    <Card className="stack wa">
      <h3>Join the free WhatsApp community</h3>
      <p>Practice tips, class news and open jam announcements. Free for everyone, students or not.</p>
      <div>
        <LinkButton href={href} external variant="brand">
          {settings.whatsappGroupUrl ? "Join the WhatsApp group" : "Ask to join on WhatsApp"}
        </LinkButton>
      </div>
    </Card>
  );
}

/** Instagram follow card. Shown only once an admin has set the profile link. */
export function InstagramCard({ url }: { url: string | null }) {
  if (!url) return null;
  return (
    <Card className="stack">
      <h3>Follow us on Instagram</h3>
      <p className="muted">Short clips from classes, student milestones and practice reels.</p>
      <div>
        <LinkButton href={url} external>
          Open Instagram
        </LinkButton>
      </div>
    </Card>
  );
}

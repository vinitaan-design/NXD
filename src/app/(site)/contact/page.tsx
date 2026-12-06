import type { Metadata } from "next";
import { Card } from "@/components/ui/card";
import { LinkButton } from "@/components/ui/button";
import { ContactForm } from "@/components/site/enquiry-forms";
import { WhatsAppGroupCard } from "@/components/site/community";
import { getPublicSettings } from "@/lib/public/content";
import { SITE } from "@/lib/site";
import { channelUrl } from "@/lib/public/youtube";

export const metadata: Metadata = {
  title: "Contact us",
  description: "Message Music Lessons by NXD on WhatsApp or send us a note. We reply within one working day.",
  alternates: { canonical: "/contact" },
};

export default async function ContactPage() {
  const settings = await getPublicSettings();
  const c = settings.contact;
  return (
    <section className="wrap trial" aria-labelledby="contact-title">
      <div className="stack">
        <div className="eyebrow">Contact</div>
        <h1 id="contact-title" className="page-title">
          Talk to us
        </h1>
        <p className="lead muted">WhatsApp is the fastest way to reach us. We reply within one working day.</p>
        <div className="row">
          <LinkButton href={settings.whatsappUrl} external variant="brand" size="lg">
            Chat on WhatsApp
          </LinkButton>
          <LinkButton href="/book-trial" size="lg">
            Book a free trial
          </LinkButton>
        </div>
        <dl className="contact-list">
          <div>
            <dt>Business</dt>
            <dd>{c.legalName ?? SITE.name}</dd>
          </div>
          {c.whatsappNumber ? (
            <div>
              <dt>WhatsApp</dt>
              <dd>
                <a href={settings.whatsappUrl} target="_blank" rel="noopener noreferrer">
                  {c.whatsappNumber}
                </a>
              </dd>
            </div>
          ) : null}
          {c.email ? (
            <div>
              <dt>Email</dt>
              <dd>
                <a href={`mailto:${c.email}`}>{c.email}</a>
              </dd>
            </div>
          ) : null}
          {c.address ? (
            <div>
              <dt>Address</dt>
              <dd>{c.address}</dd>
            </div>
          ) : null}
          {c.hours ? (
            <div>
              <dt>Hours</dt>
              <dd>{c.hours}</dd>
            </div>
          ) : null}
          <div>
            <dt>Classes</dt>
            <dd>All classes are live online on Google Meet.</dd>
          </div>
          <div>
            <dt>Follow us</dt>
            <dd className="row" style={{ gap: 12 }}>
              <a href={channelUrl(settings.youtubeChannelId)} target="_blank" rel="noopener noreferrer">
                YouTube
              </a>
              {settings.instagramUrl ? (
                <a href={settings.instagramUrl} target="_blank" rel="noopener noreferrer">
                  Instagram
                </a>
              ) : null}
              <a href={SITE.linkedinUrl} target="_blank" rel="noopener noreferrer">
                LinkedIn
              </a>
            </dd>
          </div>
        </dl>
        <WhatsAppGroupCard settings={settings} />
      </div>
      <Card className="stack">
        <h2 className="h3">Send us a message</h2>
        <ContactForm whatsappUrl={settings.whatsappUrl} />
      </Card>
    </section>
  );
}

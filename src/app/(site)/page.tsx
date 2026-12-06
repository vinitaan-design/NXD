import { Suspense } from "react";
import { LinkButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Section } from "@/components/site/section";
import { PlanGrid } from "@/components/site/plan-grid";
import { TeamGrid } from "@/components/site/team-grid";
import { ClientVideos, TestimonialGrid } from "@/components/site/testimonials";
import { ShowcaseGrid, YouTubeCard } from "@/components/site/showcase-grid";
import { InstagramCard, WhatsAppGroupCard } from "@/components/site/community";
import { SectionSkeleton } from "@/components/site/section-skeleton";
import { ContactForm } from "@/components/site/enquiry-forms";
import { SchoolJsonLd } from "@/components/site/json-ld";
import { INSTRUMENTS } from "@/lib/public/copy";
import { getHomeCopy, getPublicSettings } from "@/lib/public/content";
import { siteUrl } from "@/lib/public/site-url";
import { channelUrl } from "@/lib/public/youtube";

const NOTES: readonly [number, number, boolean][] = [
  [60, 90, false], [110, 80, false], [160, 70, true], [210, 80, false], [270, 100, false],
  [320, 90, true], [370, 60, false], [420, 70, false], [470, 80, false],
];

function StaffArt() {
  return (
    <svg viewBox="0 0 520 170" role="img" aria-label="A short melody on a music staff">
      {[40, 60, 80, 100, 120].map((y) => (
        <line key={y} className="ln" x1="10" x2="510" y1={y} y2={y} />
      ))}
      {NOTES.map(([x, y, hl]) => (
        <g key={x}>
          <ellipse className={hl ? "nt hl" : "nt"} cx={x} cy={y} rx="9" ry="6.5" transform={`rotate(-20 ${x} ${y})`} />
          <line className="st" x1={x + 8} x2={x + 8} y1={y - 2} y2={y - 44} />
        </g>
      ))}
    </svg>
  );
}


export default async function HomePage() {
  const [copy, settings] = await Promise.all([getHomeCopy(), getPublicSettings()]);
  return (
    <>
      <SchoolJsonLd settings={settings} url={siteUrl().origin} />
      {copy.announcement ? (
        <div className="ann" role="note">
          <div className="wrap">{copy.announcement}</div>
        </div>
      ) : null}

      <section className="hero" aria-labelledby="hero-title">
        <div className="wrap hero-grid">
          <div>
            <div className="eyebrow">{copy.heroEyebrow}</div>
            <h1 id="hero-title" style={{ marginTop: 12 }}>
              {copy.heroTitle}
            </h1>
            <p className="lead">{copy.heroSubtitle}</p>
            <div className="row" style={{ marginTop: 26 }}>
              <LinkButton href="/book-trial" variant="primary" size="lg">
                Book a free trial class
              </LinkButton>
              <LinkButton href={settings.whatsappUrl} external size="lg">
                Chat on WhatsApp
              </LinkButton>
            </div>
            <p className="small muted" style={{ marginTop: 12 }}>
              Free, no payment needed. We confirm your slot on WhatsApp.
            </p>
            <ul className="proof" aria-label="Why families choose NXD">
              {copy.proof.map((p) => (
                <li key={p.label}>
                  <b>{p.value}</b> <span>{p.label}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="staff">
            <StaffArt />
          </div>
        </div>
      </section>

      <Section
        id="lessons"
        eyebrow="Lessons"
        title="Pick an instrument. Start free."
        intro={<p>Every plan opens with our getting-started lessons, so you can try the method before booking live classes.</p>}
      >
        <div className="grid g3">
          {INSTRUMENTS.map((inst) => (
            <Card key={inst.key} className="stack inst">
              <h3>{inst.name}</h3>
              <p className="muted">{inst.text}</p>
              <ul>
                {inst.points.map((point) => (
                  <li key={point}>{point}</li>
                ))}
              </ul>
              <div className="inst-cta">
                <LinkButton href={`/signup?instrument=${inst.key}`}>Start {inst.name.toLowerCase()} free</LinkButton>
              </div>
            </Card>
          ))}
        </div>
      </Section>

      <Section id="reviews" eyebrow="Client feedback" title="From our students and parents">
        <Suspense fallback={<SectionSkeleton cards={3} />}>
          <div className="stack" style={{ gap: 24 }}>
            <TestimonialGrid limit={6} />
            <ClientVideos limit={3} />
          </div>
        </Suspense>
      </Section>

      <Section id="showcase" eyebrow="Student showcase" title="Recent performances" action={<LinkButton href="/showcase" variant="ghost">See the showcase</LinkButton>}>
        <Suspense fallback={<SectionSkeleton cards={4} />}>
          <ShowcaseGrid
            limit={4}
            empty={
              <p className="muted">
                Student performances will appear here soon. Meanwhile, see our latest videos on{" "}
                <a href={channelUrl(settings.youtubeChannelId)} target="_blank" rel="noopener noreferrer">
                  YouTube
                </a>
                .
              </p>
            }
          />
        </Suspense>
      </Section>

      <Section id="team" eyebrow="Meet the team" title="Working musicians who teach" action={<LinkButton href="/team" variant="ghost">All teachers</LinkButton>}>
        <Suspense fallback={<SectionSkeleton cards={4} />}>
          <TeamGrid />
        </Suspense>
      </Section>

      <Section id="plans" eyebrow="Subscriptions" title="Plans in rupees, billed monthly" action={<LinkButton href="/pricing" variant="ghost">Plan details and FAQ</LinkButton>}>
        <Suspense fallback={<SectionSkeleton cards={4} />}>
          <PlanGrid />
        </Suspense>
      </Section>

      <section className="sec" aria-label="YouTube and Instagram">
        <div className="wrap grid g2">
          <YouTubeCard channelId={settings.youtubeChannelId} />
          <InstagramCard url={settings.instagramUrl} />
        </div>
      </section>

      <section className="sec" id="contact" aria-labelledby="contact-title">
        <div className="wrap grid g2">
          <WhatsAppGroupCard settings={settings} />
          <Card className="stack">
            <h2 id="contact-title" className="h3">
              Send us a message
            </h2>
            <p className="muted small">We reply on WhatsApp within a working day.</p>
            <ContactForm whatsappUrl={settings.whatsappUrl} compact />
          </Card>
        </div>
      </section>
    </>
  );
}

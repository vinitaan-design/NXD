import { Suspense } from "react";
import { LinkButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Section } from "@/components/site/section";
import { PlanGrid } from "@/components/site/plan-grid";
import { TeamGrid } from "@/components/site/team-grid";
import { ClientVideos, TestimonialGrid } from "@/components/site/testimonials";
import { ShowcaseGrid, YouTubeChannel } from "@/components/site/showcase-grid";
import { InstagramCard, WhatsAppGroupCard } from "@/components/site/community";
import { SectionSkeleton } from "@/components/site/section-skeleton";
import { SchoolJsonLd } from "@/components/site/json-ld";
import { INSTRUMENTS } from "@/lib/public/copy";
import { getHomeCopy, getPublicSettings } from "@/lib/public/content";
import { siteUrl } from "@/lib/public/site-url";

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

const STEPS = [
  { title: "Book a free trial", text: "Tell us the instrument, the student's age and a good time. It takes a minute." },
  { title: "Meet your teacher", text: "A live class on Google Meet. Your teacher checks your level and sets a first goal." },
  { title: "Pick a plan", text: "Join a small batch or book 1-on-1 classes in a fixed weekly slot. Pay monthly." },
] as const;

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

      <Section id="lessons" eyebrow="Lessons" title="Pick an instrument. Start with a free class.">
        <div className="grid g4">
          {INSTRUMENTS.map((inst) => (
            <Card key={inst.key} className="stack inst">
              <h3>{inst.name}</h3>
              <p className="muted">{inst.text}</p>
              <div className="inst-cta">
                <LinkButton href={inst.key === "more" ? "/book-trial" : `/book-trial?instrument=${inst.key}`} size="sm">
                  Try {inst.key === "more" ? "a class" : inst.name.toLowerCase().split(" ")[0]} free
                </LinkButton>
              </div>
            </Card>
          ))}
        </div>
      </Section>

      <Section id="how" eyebrow="How it works" title="From first message to first song">
        <ol className="steps">
          {STEPS.map((s, i) => (
            <li key={s.title} className="card stack">
              <span className="step-n" aria-hidden="true">
                {i + 1}
              </span>
              <h3>{s.title}</h3>
              <p className="muted">{s.text}</p>
            </li>
          ))}
        </ol>
      </Section>

      <Section id="plans" eyebrow="Plans" title="Simple monthly plans" action={<LinkButton href="/pricing" variant="ghost">Compare plans</LinkButton>}>
        <Suspense fallback={<SectionSkeleton cards={4} />}>
          <PlanGrid />
        </Suspense>
      </Section>

      <Section id="reviews" eyebrow="Client feedback" title="What students and parents say">
        <Suspense fallback={<SectionSkeleton cards={3} />}>
          <div className="stack" style={{ gap: 24 }}>
            <TestimonialGrid limit={6} />
            <ClientVideos limit={3} />
          </div>
        </Suspense>
      </Section>

      <Section id="team" eyebrow="Meet the team" title="Certified teachers who still perform" action={<LinkButton href="/team" variant="ghost">All teachers</LinkButton>}>
        <Suspense fallback={<SectionSkeleton cards={4} />}>
          <TeamGrid limit={4} />
        </Suspense>
      </Section>

      <Section id="showcase" eyebrow="Student showcase" title="Hear our students play" action={<LinkButton href="/showcase" variant="ghost">See the showcase</LinkButton>}>
        <div className="stack" style={{ gap: 24 }}>
          <Suspense fallback={<SectionSkeleton cards={3} />}>
            <ShowcaseGrid limit={3} />
          </Suspense>
          <YouTubeChannel channelId={settings.youtubeChannelId} />
        </div>
      </Section>

      <Section id="community" eyebrow="Community" title="Learn with others between classes">
        <div className="grid g2">
          <WhatsAppGroupCard settings={settings} />
          <InstagramCard url={settings.instagramUrl} />
        </div>
      </Section>

      <section className="sec cta-band" aria-labelledby="cta-title">
        <div className="wrap row between">
          <div>
            <h2 id="cta-title">Ready to play?</h2>
            <p className="muted" style={{ marginTop: 6 }}>
              Your first class is free. Questions first? We reply within one working day.
            </p>
          </div>
          <div className="row">
            <LinkButton href="/book-trial" variant="primary" size="lg">
              Book a free trial class
            </LinkButton>
            <LinkButton href="/contact" size="lg">
              Contact us
            </LinkButton>
          </div>
        </div>
      </section>
    </>
  );
}

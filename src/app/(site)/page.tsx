import { LinkButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { SITE } from "@/lib/site";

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

const INSTRUMENTS = [
  { key: "guitar", name: "Guitar", text: "Acoustic, electric and fingerstyle. Open chords in week one, barre chords by month three." },
  { key: "piano", name: "Piano", text: "Classical and contemporary. Learn to read music while playing pieces you know." },
  { key: "vocals", name: "Vocals", text: "Hindustani and Western. Breath support, pitch and confidence on the mic." },
] as const;

const SECTIONS = [
  { id: "plans", title: "Plans and pricing", text: "Free, batch and 1-on-1 plans, with prices set by the school." },
  { id: "team", title: "Meet the team", text: "The working musicians who teach at NXD." },
  { id: "contact", title: "Contact and trial booking", text: "Book a free trial class or send us a message." },
] as const;

export default function HomePage() {
  return (
    <>
      <section className="hero">
        <div className="wrap hero-grid">
          <div>
            <div className="eyebrow">Guitar · Piano · Vocals · Live online</div>
            <h1 style={{ marginTop: 12 }}>Play the songs you love, starting in week one.</h1>
            <p className="lead">
              Live online guitar, piano and vocal lessons with working musicians. Learn one-on-one or in small batches, at
              times that fit around school and work.
            </p>
            <div className="row" style={{ marginTop: 26 }}>
              <LinkButton href={SITE.whatsappUrl} external variant="primary" size="lg">
                Book a free trial class
              </LinkButton>
              <LinkButton href="/signup" size="lg">
                Create a free account
              </LinkButton>
            </div>
            <p className="small muted" style={{ marginTop: 12 }}>
              Trial classes are booked on WhatsApp for now.
            </p>
          </div>
          <div className="staff">
            <StaffArt />
          </div>
        </div>
      </section>

      <section className="sec" id="lessons">
        <div className="wrap">
          <div className="sec-hd">
            <div className="eyebrow">Lessons</div>
            <h2 style={{ marginTop: 6 }}>Pick an instrument. Start free.</h2>
            <p>Every plan opens with getting-started lessons, so you can try the method before booking live classes.</p>
          </div>
          <div className="grid g3">
            {INSTRUMENTS.map((inst) => (
              <Card key={inst.key} className="stack">
                <h3>{inst.name}</h3>
                <p className="muted">{inst.text}</p>
                <div>
                  <LinkButton href="/signup">Start {inst.name.toLowerCase()} free</LinkButton>
                </div>
              </Card>
            ))}
          </div>
        </div>
      </section>

      <section className="sec">
        <div className="wrap">
          <div className="sec-hd">
            <div className="eyebrow">On the way</div>
            <h2 style={{ marginTop: 6 }}>The full site is being built</h2>
            <p>These sections arrive with the public website. Until then, WhatsApp is the fastest way to reach us.</p>
          </div>
          <div className="grid g3">
            {SECTIONS.map((section) => (
              <Card key={section.id} id={section.id} className="stack">
                <div className="row between">
                  <h3>{section.title}</h3>
                  <Chip>Coming soon</Chip>
                </div>
                <p className="muted small">{section.text}</p>
              </Card>
            ))}
          </div>
          <div className="row" style={{ marginTop: 24 }}>
            <LinkButton href={SITE.whatsappUrl} external variant="brand">
              Chat on WhatsApp
            </LinkButton>
            <LinkButton href={SITE.youtubeUrl} external variant="ghost">
              Watch us on YouTube
            </LinkButton>
          </div>
        </div>
      </section>
    </>
  );
}

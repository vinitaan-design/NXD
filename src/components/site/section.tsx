import type { ReactNode } from "react";

interface SectionProps {
  id?: string;
  eyebrow: string;
  title: string;
  intro?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  /** Use h1 for the page's own title section. */
  as?: "h1" | "h2";
}

/** A titled band of the public site, with an optional link on the right. */
export function Section({ id, eyebrow, title, intro, action, children, as: Heading = "h2" }: SectionProps) {
  const headingId = id ? `${id}-title` : undefined;
  return (
    <section className="sec" id={id} aria-labelledby={headingId}>
      <div className="wrap">
        <div className="sec-hd row between" style={{ alignItems: "end" }}>
          <div>
            <div className="eyebrow">{eyebrow}</div>
            <Heading id={headingId} className={Heading === "h1" ? "page-title" : undefined} style={{ marginTop: 6 }}>
              {title}
            </Heading>
            {intro ? <div className="sec-intro">{intro}</div> : null}
          </div>
          {action}
        </div>
        {children}
      </div>
    </section>
  );
}

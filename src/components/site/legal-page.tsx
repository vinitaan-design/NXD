import type { ReactNode } from "react";

/** Readable single-column layout for policy pages. */
export function LegalPage({ title, updated, children }: { title: string; updated: string; children: ReactNode }) {
  return (
    <article className="wrap legal" aria-labelledby="legal-title">
      <div className="eyebrow">Policies</div>
      <h1 id="legal-title" className="page-title">
        {title}
      </h1>
      <p className="muted small">Last updated {updated}</p>
      {children}
    </article>
  );
}

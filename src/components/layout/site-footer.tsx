import Link from "next/link";
import { SITE } from "@/lib/site";

const COLUMNS = [
  {
    title: "Learn",
    links: [
      { href: "/book-trial", label: "Book a free trial" },
      { href: "/pricing", label: "Plans and pricing" },
      { href: "/team", label: "Meet the team" },
      { href: "/showcase", label: "Student showcase" },
    ],
  },
  {
    title: "School",
    links: [
      { href: "/contact", label: "Contact" },
      { href: "/blog", label: "Blog" },
      { href: "/store", label: "Store" },
      { href: "/login", label: "Student log in" },
    ],
  },
  {
    title: "Policies",
    links: [
      { href: "/terms", label: "Terms of use" },
      { href: "/privacy", label: "Privacy policy" },
      { href: "/refunds", label: "Refunds and cancellations" },
    ],
  },
] as const;

const SOCIAL = [
  { href: SITE.youtubeUrl, label: "YouTube" },
  { href: SITE.linkedinUrl, label: "LinkedIn" },
  { href: SITE.whatsappUrl, label: "WhatsApp" },
] as const;

export function SiteFooter() {
  return (
    <footer className="footer">
      <div className="wrap footer-grid">
        <div className="stack" style={{ gap: 8 }}>
          <b className="footer-brand">{SITE.name}</b>
          <span>Live online guitar, piano and vocal lessons for kids and adults.</span>
          <span className="row" style={{ gap: 16 }}>
            {SOCIAL.map((s) => (
              <a key={s.label} href={s.href} target="_blank" rel="noopener noreferrer">
                {s.label}
                <span className="sr-only"> (opens in a new tab)</span>
              </a>
            ))}
          </span>
        </div>
        {COLUMNS.map((col) => (
          <nav key={col.title} aria-label={col.title}>
            <h2 className="footer-h">{col.title}</h2>
            <ul>
              {col.links.map((l) => (
                <li key={l.href}>
                  <Link href={l.href}>{l.label}</Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
    </footer>
  );
}

"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";

const LINKS = [
  { href: "/#lessons", label: "Lessons" },
  { href: "/pricing", label: "Plans" },
  { href: "/team", label: "Team" },
  { href: "/showcase", label: "Showcase" },
  { href: "/blog", label: "Blog" },
  { href: "/contact", label: "Contact" },
] as const;

/** Public menu. Collapses behind a toggle on phones; children go at the end (phone-only account link). */
export function SiteNav({ children }: { children?: ReactNode }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  return (
    <>
      <nav id="site-nav" className="nav" data-open={open} aria-label="Main">
        {LINKS.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            aria-current={pathname === link.href ? "page" : undefined}
            onClick={() => setOpen(false)}
          >
            {link.label}
          </Link>
        ))}
        {children ? <span className="nav-extra" onClick={() => setOpen(false)}>{children}</span> : null}
      </nav>
      <button
        type="button"
        className="btn btn-sm menu-toggle"
        aria-expanded={open}
        aria-controls="site-nav"
        onClick={() => setOpen((v) => !v)}
      >
        <span aria-hidden="true">☰</span>
        <span className="sr-only">{open ? "Close menu" : "Open menu"}</span>
      </button>
    </>
  );
}

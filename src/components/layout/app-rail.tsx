"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { isActive, isBuilt, menuItems, type NavItem } from "@/lib/navigation";

interface AppRailProps {
  label: string;
  title: string;
  subtitle: string;
  items: readonly NavItem[];
  /** Keys that show a lock for this viewer (paid-only items on a free plan). */
  lockedKeys?: readonly string[];
}

/** Side menu for the portal and admin; becomes a scrolling tab strip on phones. */
export function AppRail({ label, title, subtitle, items, lockedKeys = [] }: AppRailProps) {
  const pathname = usePathname();
  return (
    <nav className="rail" aria-label={label}>
      <div className="who">
        <b>{title}</b>
        <span className="muted small">{subtitle}</span>
      </div>
      {menuItems(items).map((item) => {
        const locked = lockedKeys.includes(item.key);
        return (
          <Link key={item.key} href={item.href} aria-current={isActive(item, pathname) ? "page" : undefined}>
            {item.label}
            {locked ? (
              <span className="chip" aria-label="Paid plans only">
                <span aria-hidden="true">🔒</span>
              </span>
            ) : !isBuilt(item) ? (
              <span className="chip" title={`Arrives in phase ${item.phase}`}>
                Soon
              </span>
            ) : null}
          </Link>
        );
      })}
    </nav>
  );
}

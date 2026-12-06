import { LockedFeature } from "@/components/locked-feature";
import { findNavItem, PORTAL_NAV } from "@/lib/navigation";

/** Upgrade prompt for a paid-only portal section, by its menu key. */
export function PaidGate({ section }: { section: string }) {
  const item = findNavItem(PORTAL_NAV, section);
  return item ? <LockedFeature item={item} /> : null;
}

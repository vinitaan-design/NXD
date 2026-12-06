import type { ReactNode } from "react";
import { EmptyState } from "@/components/ui/states";
import { PHASE_NAMES, type NavItem } from "@/lib/navigation";

/** Placeholder for a page that a later phase builds. */
export function ComingSoon({ item, action }: { item: NavItem; action?: ReactNode }) {
  return (
    <>
      <div className="pane-hd">
        <h2>{item.label}</h2>
      </div>
      <EmptyState title="Coming soon" icon="⏳" action={action}>
        <p>{item.summary}</p>
        <p className="small" style={{ marginTop: 8 }}>
          Arrives in phase {item.phase}: {PHASE_NAMES[item.phase]}.
        </p>
      </EmptyState>
    </>
  );
}

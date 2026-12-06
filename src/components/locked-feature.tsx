import { LinkButton } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/states";
import type { NavItem } from "@/lib/navigation";
import { SITE } from "@/lib/site";

/** Shown to free accounts on paid-only pages. */
export function LockedFeature({ item }: { item: NavItem }) {
  return (
    <>
      <div className="pane-hd">
        <h2>{item.label}</h2>
      </div>
      <EmptyState
        title="Included with paid plans"
        icon="🔒"
        action={
          <div className="row">
            <LinkButton href="/portal/subscription" variant="primary">
              Compare plans
            </LinkButton>
            <LinkButton href={SITE.whatsappUrl} external variant="ghost">
              Ask about a free trial
            </LinkButton>
          </div>
        }
      >
        <p>{item.summary} Upgrade to a batch or 1-on-1 plan to unlock it.</p>
      </EmptyState>
    </>
  );
}

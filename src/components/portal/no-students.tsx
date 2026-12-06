import { LinkButton } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/states";
import { SITE } from "@/lib/site";

/** Shown when the account has no students yet (for example a login that hasn't been linked). */
export function NoStudents() {
  return (
    <EmptyState
      title="We're setting up your student profile"
      action={
        <div className="row">
          <LinkButton href="/portal/profile" variant="primary">
            Add a student
          </LinkButton>
          <LinkButton href={SITE.whatsappUrl} external variant="ghost">
            Message us on WhatsApp
          </LinkButton>
        </div>
      }
    >
      <p>
        If you already learn with NXD, ask us for your portal invite link on WhatsApp and we&rsquo;ll connect your history to this
        account.
      </p>
    </EmptyState>
  );
}

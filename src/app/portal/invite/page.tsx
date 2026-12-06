import type { Metadata } from "next";
import { cookies } from "next/headers";
import { Suspense } from "react";
import { ActionForm } from "@/components/admin/action-form";
import { Alert } from "@/components/ui/alert";
import { LinkButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PaneSkeleton } from "@/components/ui/states";
import { requireStudent } from "@/lib/auth/dal";
import { claimInvite, dismissInvite } from "@/lib/portal/actions";
import { INVITE_COOKIE, isInviteToken, portalErrorMessage } from "@/lib/portal/rules";
import { createClient } from "@/lib/supabase/server";
import { SITE } from "@/lib/site";

export const metadata: Metadata = { title: "Connect your family" };

const STATE_ERROR: Record<string, string> = {
  revoked: "invite_revoked",
  used: "invite_used",
  expired: "invite_expired",
  taken: "family_taken",
};

async function Invite() {
  const viewer = await requireStudent();
  const token = (await cookies()).get(INVITE_COOKIE)?.value;
  const help = (
    <LinkButton href={SITE.whatsappUrl} external variant="brand">
      Message us on WhatsApp
    </LinkButton>
  );
  if (!isInviteToken(token)) {
    return (
      <Card className="stack">
        <h2>No invite found</h2>
        <p className="small">Open the invite link NXD sent you again, on this device. If it still doesn&rsquo;t work, ask us for a new link.</p>
        <div>{help}</div>
      </Card>
    );
  }
  const supabase = await createClient();
  const { data } = await supabase.rpc("peek_portal_invite", { p_token: token });
  const invite = data?.[0];
  if (!invite) {
    return (
      <Card className="stack">
        <h2>This invite link isn&rsquo;t valid</h2>
        <p className="small">{portalErrorMessage("invite_invalid", "")}</p>
        <div className="row">
          {help}
          <ActionForm action={dismissInvite} submitLabel="Go to my portal" variant="ghost" inline />
        </div>
      </Card>
    );
  }
  if (invite.state === "yours") {
    return (
      <Card className="stack">
        <h2>You&rsquo;re connected to {invite.family_name}</h2>
        <ActionForm action={dismissInvite} submitLabel="Go to my portal" inline />
      </Card>
    );
  }
  const problem = STATE_ERROR[invite.state];
  return (
    <Card className="stack">
      <div className="eyebrow">Portal invite</div>
      <h2>Connect {invite.family_name}</h2>
      {problem ? (
        <>
          <Alert tone="warn">{portalErrorMessage(problem, "This invite can't be used.")}</Alert>
          <div className="row">{help}</div>
        </>
      ) : (
        <>
          <p className="small">
            NXD invited you to see this family&rsquo;s classes, Google Meet links, lessons and payments. You&rsquo;re signed in as{" "}
            <b>{viewer.email}</b>. Connect it to this login?
          </p>
          <p className="muted small">
            If you just created an account, the empty starter profile from sign-up is replaced by your family&rsquo;s real students.
          </p>
          <div className="row">
            <ActionForm action={claimInvite} submitLabel="Connect my family" pendingLabel="Connecting…" />
            <ActionForm action={dismissInvite} submitLabel="Not now" variant="ghost" inline />
          </div>
        </>
      )}
    </Card>
  );
}

export default function InvitePage() {
  return (
    <Suspense fallback={<PaneSkeleton cards={0} />}>
      <Invite />
    </Suspense>
  );
}

"use client";

import { useActionState, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { buttonClass } from "@/components/ui/button";
import { InputField, SelectField } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { CopyButton } from "@/components/portal/copy-button";
import { createPortalInvite, type InviteState } from "@/lib/admin/invite-actions";

interface InviteFormProps {
  householdId: string;
  familyName: string;
  phone: string | null;
  email: string | null;
}

/** Makes a portal invite link and offers to send it on WhatsApp or by email. */
export function InviteForm({ householdId, familyName, phone, email }: InviteFormProps) {
  const [state, action, pending] = useActionState<InviteState, FormData>(createPortalInvite, { status: "idle" });
  const [channel, setChannel] = useState<"whatsapp" | "email">(phone || !email ? "whatsapp" : "email");
  return (
    <form action={action} className="stack">
      <input type="hidden" name="householdId" value={householdId} />
      <input type="hidden" name="familyName" value={familyName} />
      {state.status === "error" ? <Alert tone="bad">{state.message}</Alert> : null}
      <div className="fgrid">
        <SelectField
          id="invite-channel"
          name="channel"
          label="Send by"
          value={channel}
          onChange={(e) => setChannel(e.target.value === "email" ? "email" : "whatsapp")}
          options={[
            { value: "whatsapp", label: "WhatsApp" },
            { value: "email", label: "Email" },
          ]}
        />
        <InputField
          key={channel}
          id="invite-to"
          name="sentTo"
          label={channel === "email" ? "Email" : "WhatsApp number"}
          type={channel === "email" ? "email" : "tel"}
          defaultValue={(channel === "email" ? email : phone) ?? ""}
          required
        />
      </div>
      <div className="row">
        <SubmitButton pending={pending} pendingLabel="Making link…" variant="default">
          {state.status === "success" ? "Make a new link" : "Make invite link"}
        </SubmitButton>
      </div>
      {state.status === "success" ? (
        <div className="stack" role="status">
          <p className="small">
            Invite link for <b>{state.sentTo}</b>, valid for 14 days. It works once; older links for this family stop working.
          </p>
          <div className="row">
            <code className="small" style={{ overflowWrap: "anywhere" }}>
              {state.link}
            </code>
            <CopyButton text={state.link} />
          </div>
          <div className="row">
            {state.whatsapp ? (
              <a href={state.whatsapp} target="_blank" rel="noopener noreferrer" className={buttonClass({ variant: "brand", size: "sm" })}>
                Send on WhatsApp<span className="sr-only"> (opens in a new tab)</span>
              </a>
            ) : null}
            {state.email ? (
              <a href={state.email} className={buttonClass({ variant: "brand", size: "sm" })}>
                Write the email
              </a>
            ) : null}
          </div>
        </div>
      ) : null}
    </form>
  );
}

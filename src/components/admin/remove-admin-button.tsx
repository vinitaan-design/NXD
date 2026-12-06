"use client";

import { useActionState, useState } from "react";
import { removeAdmin } from "@/lib/admin/actions";
import { IDLE } from "@/lib/auth/schemas";
import { SubmitButton } from "@/components/ui/submit-button";

/** Two-step remove: the first click asks for confirmation. */
export function RemoveAdminButton({ email }: { email: string }) {
  const [state, action] = useActionState(removeAdmin, IDLE);
  const [confirming, setConfirming] = useState(false);
  return (
    <div className="row">
      {state.status === "error" ? (
        <span className="small" role="alert" style={{ color: "var(--bad)" }}>
          {state.message}
        </span>
      ) : null}
      {confirming ? (
        <form action={action} className="row">
          <input type="hidden" name="email" value={email} />
          <SubmitButton variant="danger" size="sm" pendingLabel="Removing…">
            Confirm remove
          </SubmitButton>
          <button type="button" className="btn btn-sm btn-ghost" onClick={() => setConfirming(false)}>
            Keep
          </button>
        </form>
      ) : (
        <button type="button" className="btn btn-sm btn-danger" onClick={() => setConfirming(true)} aria-label={`Remove admin access for ${email}`}>
          Remove
        </button>
      )}
    </div>
  );
}

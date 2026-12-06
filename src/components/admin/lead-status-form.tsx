"use client";

import { useActionState } from "react";
import { updateLeadStatus } from "@/lib/admin/feedback-actions";
import { LEAD_STATUSES, LEAD_STATUS_LABEL, type LeadStatus } from "@/lib/admin/feedback-schemas";
import { IDLE } from "@/lib/auth/schemas";
import { SubmitButton } from "@/components/ui/submit-button";

export function LeadStatusForm({ id, status, name }: { id: string; status: LeadStatus; name: string }) {
  const [state, action] = useActionState(updateLeadStatus, IDLE);
  const selectId = `lead-status-${id}`;
  return (
    <form action={action} className="row" style={{ gap: 8 }}>
      <input type="hidden" name="id" value={id} />
      <label htmlFor={selectId} className="sr-only">
        Status for {name}
      </label>
      <select id={selectId} name="status" defaultValue={status} className="select-sm">
        {LEAD_STATUSES.map((s) => (
          <option key={s} value={s}>
            {LEAD_STATUS_LABEL[s]}
          </option>
        ))}
      </select>
      <SubmitButton variant="default" size="sm" pendingLabel="Saving…">
        Save
      </SubmitButton>
      {state.status !== "idle" ? (
        <span className="small" role={state.status === "error" ? "alert" : "status"} style={{ color: state.status === "error" ? "var(--bad)" : "var(--good)" }}>
          {state.message}
        </span>
      ) : null}
    </form>
  );
}

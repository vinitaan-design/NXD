"use client";

import { useActionState } from "react";
import { setTestimonialPublished } from "@/lib/admin/feedback-actions";
import { IDLE } from "@/lib/auth/schemas";
import { SubmitButton } from "@/components/ui/submit-button";

export function PublishToggle({ id, published, author }: { id: string; published: boolean; author: string }) {
  const [state, action] = useActionState(setTestimonialPublished, IDLE);
  return (
    <form action={action} className="row" style={{ gap: 8 }}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="publish" value={published ? "false" : "true"} />
      <SubmitButton variant={published ? "default" : "brand"} size="sm" pendingLabel="Saving…">
        {published ? "Hide" : "Publish"}
        <span className="sr-only"> review from {author}</span>
      </SubmitButton>
      {state.status === "error" ? (
        <span className="small" role="alert" style={{ color: "var(--bad)" }}>
          {state.message}
        </span>
      ) : null}
    </form>
  );
}

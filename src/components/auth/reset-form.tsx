"use client";

import { updatePassword } from "@/lib/auth/actions";
import { InputField } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { FormMessage } from "@/components/form-message";
import { useFormAction } from "@/components/use-form-action";

export function ResetForm() {
  const { state, pending, formProps } = useFormAction(updatePassword);
  const errors = state.status === "error" ? state.fieldErrors : undefined;
  return (
    <form {...formProps} className="stack">
      <FormMessage state={state} />
      <InputField
        id="password"
        name="password"
        type="password"
        label="New password"
        autoComplete="new-password"
        hint="At least 8 characters."
        required
        error={errors?.password}
      />
      <InputField
        id="confirm"
        name="confirm"
        type="password"
        label="Type it again"
        autoComplete="new-password"
        required
        error={errors?.confirm}
      />
      <SubmitButton pending={pending} block pendingLabel="Saving…">
        Save new password
      </SubmitButton>
    </form>
  );
}

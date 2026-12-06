"use client";

import { requestPasswordReset } from "@/lib/auth/actions";
import { InputField } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { FormMessage } from "@/components/form-message";
import { useFormAction } from "@/components/use-form-action";

export function ForgotForm() {
  const { state, pending, formProps } = useFormAction(requestPasswordReset);
  if (state.status === "success") return <FormMessage state={state} />;
  const errors = state.status === "error" ? state.fieldErrors : undefined;
  const values = state.status === "error" ? state.values : undefined;
  return (
    <form {...formProps} className="stack">
      <FormMessage state={state} />
      <InputField id="email" name="email" defaultValue={values?.email} type="email" label="Email" autoComplete="email" required error={errors?.email} />
      <SubmitButton pending={pending} block pendingLabel="Sending link…">
        Send reset link
      </SubmitButton>
    </form>
  );
}

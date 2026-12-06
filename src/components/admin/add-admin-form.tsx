"use client";

import { useEffect, useRef } from "react";
import { addAdmin } from "@/lib/admin/actions";
import { InputField } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { FormMessage } from "@/components/form-message";
import { useFormAction } from "@/components/use-form-action";

export function AddAdminForm() {
  const { state, pending, formProps } = useFormAction(addAdmin);
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.status === "success") formRef.current?.reset();
  }, [state]);
  const errors = state.status === "error" ? state.fieldErrors : undefined;
  const values = state.status === "error" ? state.values : undefined;
  return (
    <form ref={formRef} {...formProps} className="stack">
      <FormMessage state={state} />
      <div className="fgrid">
        <InputField id="admin-email" name="email" defaultValue={values?.email} type="email" label="Email" autoComplete="off" required error={errors?.email} />
        <InputField id="admin-note" name="note" defaultValue={values?.note} label="Note (optional)" placeholder="e.g. Co-founder" error={errors?.note} />
      </div>
      <div>
        <SubmitButton pending={pending} pendingLabel="Adding…">Give admin access</SubmitButton>
      </div>
    </form>
  );
}

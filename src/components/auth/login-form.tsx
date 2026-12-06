"use client";

import Link from "next/link";
import { signIn } from "@/lib/auth/actions";
import { InputField } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { FormMessage } from "@/components/form-message";
import { useFormAction } from "@/components/use-form-action";

export function LoginForm({ next }: { next: string }) {
  const { state, pending, formProps } = useFormAction(signIn);
  const errors = state.status === "error" ? state.fieldErrors : undefined;
  const values = state.status === "error" ? state.values : undefined;
  return (
    <form {...formProps} className="stack">
      <FormMessage state={state} />
      <input type="hidden" name="next" value={next} />
      <InputField id="email" name="email" defaultValue={values?.email} type="email" label="Email" autoComplete="email" required error={errors?.email} />
      <InputField
        id="password"
        name="password"
        type="password"
        label="Password"
        autoComplete="current-password"
        required
        error={errors?.password}
      />
      <div className="row between">
        <Link href="/forgot-password" className="small">
          Forgot your password?
        </Link>
      </div>
      <SubmitButton pending={pending} block pendingLabel="Logging in…">
        Log in
      </SubmitButton>
    </form>
  );
}

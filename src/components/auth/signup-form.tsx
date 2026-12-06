"use client";

import { signUp } from "@/lib/auth/actions";
import { SIGNUP_INSTRUMENTS } from "@/lib/auth/schemas";
import { CheckboxGroupField, InputField } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { FormMessage } from "@/components/form-message";
import { useFormAction } from "@/components/use-form-action";

export function SignupForm({ defaultInstrument }: { defaultInstrument?: string }) {
  const { state, pending, formProps } = useFormAction(signUp);
  if (state.status === "success") {
    return <FormMessage state={state} />;
  }
  const errors = state.status === "error" ? state.fieldErrors : undefined;
  const values = state.status === "error" ? state.values : undefined;
  return (
    <form {...formProps} className="stack">
      <FormMessage state={state} />
      <div className="fgrid">
        <InputField id="fullName" name="fullName" defaultValue={values?.fullName} label="Student name" autoComplete="name" required error={errors?.fullName} />
        <InputField
          id="phone"
          name="phone"
          defaultValue={values?.phone}
          type="tel"
          label="WhatsApp number"
          placeholder="+91"
          autoComplete="tel"
          required
          error={errors?.phone}
        />
      </div>
      <InputField
        id="email"
        name="email"
        defaultValue={values?.email}
        type="email"
        label="Email"
        autoComplete="email"
        hint="Already learning with NXD? Use the email we have on file and your history connects automatically."
        required
        error={errors?.email}
      />
      <CheckboxGroupField
        id="instrument"
        name="instrument"
        legend="Instruments"
        hint="Choose one or more."
        options={SIGNUP_INSTRUMENTS}
        defaultValues={values?.instrument ? values.instrument.split(",") : defaultInstrument ? [defaultInstrument] : []}
        error={errors?.instruments}
      />
      <InputField
        id="password"
        name="password"
        type="password"
        label="Password"
        autoComplete="new-password"
        hint="At least 8 characters."
        required
        error={errors?.password}
      />
      <SubmitButton pending={pending} block pendingLabel="Creating your account…">
        Create free account
      </SubmitButton>
    </form>
  );
}

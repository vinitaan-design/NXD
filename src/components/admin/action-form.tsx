"use client";

import { createContext, useContext, useEffect, useId, useRef, type ComponentProps, type ReactNode } from "react";
import { InputField, SelectField, TextAreaField } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import type { ButtonSize, ButtonVariant } from "@/components/ui/button";
import { FormMessage } from "@/components/form-message";
import { useFormAction } from "@/components/use-form-action";
import type { FieldErrors, FormState } from "@/lib/auth/schemas";

type ServerAction = (prev: FormState, formData: FormData) => Promise<FormState>;

const ErrorsContext = createContext<FieldErrors | undefined>(undefined);

interface ActionFormProps {
  action: ServerAction;
  children?: ReactNode;
  submitLabel: ReactNode;
  pendingLabel?: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Lay fields and button out in one wrapping row (for small inline forms). */
  inline?: boolean;
  /** Clear the form after a successful save (for "add" forms). */
  resetOnSuccess?: boolean;
  className?: string;
  /** Extra buttons or links shown next to the submit button. */
  extra?: ReactNode;
}

/**
 * A form wired to a Server Action: shows the result message, keeps typed
 * values on error, disables the button while saving and passes field
 * errors to the AInput / ASelect / ATextArea fields inside it.
 */
export function ActionForm({
  action,
  children,
  submitLabel,
  pendingLabel = "Saving…",
  variant = "primary",
  size,
  inline = false,
  resetOnSuccess = false,
  className,
  extra,
}: ActionFormProps) {
  const { state, pending, formProps } = useFormAction(action);
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (resetOnSuccess && state.status === "success") formRef.current?.reset();
  }, [state, resetOnSuccess]);
  const errors = state.status === "error" ? state.fieldErrors : undefined;
  return (
    <ErrorsContext.Provider value={errors}>
      <form ref={formRef} {...formProps} className={[inline ? "row inline-form" : "stack", className ?? ""].join(" ").trim()}>
        {inline ? null : <FormMessage state={state} />}
        {children}
        <div className="row" style={{ gap: 8 }}>
          <SubmitButton pending={pending} pendingLabel={pendingLabel} variant={variant} size={size}>
            {submitLabel}
          </SubmitButton>
          {extra}
        </div>
        {inline && state.status !== "idle" ? (
          <span className="small inline-msg" role={state.status === "error" ? "alert" : "status"} data-tone={state.status}>
            {state.message}
          </span>
        ) : null}
      </form>
    </ErrorsContext.Provider>
  );
}

function useFieldId(name: string): string {
  return `${name}-${useId().replace(/:/g, "")}`;
}

type AInputProps = { name: string; label: string; hint?: string } & Omit<ComponentProps<"input">, "id" | "name">;

export function AInput({ name, label, hint, ...input }: AInputProps) {
  const errors = useContext(ErrorsContext);
  return <InputField id={useFieldId(name)} name={name} label={label} hint={hint} error={errors?.[name]} {...input} />;
}

type ASelectProps = {
  name: string;
  label: string;
  hint?: string;
  options: readonly { value: string; label: string }[];
  placeholder?: string;
} & Omit<ComponentProps<"select">, "id" | "name" | "children">;

export function ASelect({ name, label, hint, options, placeholder, ...select }: ASelectProps) {
  const errors = useContext(ErrorsContext);
  return (
    <SelectField
      id={useFieldId(name)}
      name={name}
      label={label}
      hint={hint}
      options={options}
      placeholder={placeholder}
      error={errors?.[name]}
      {...select}
    />
  );
}

type ATextAreaProps = { name: string; label: string; hint?: string } & Omit<ComponentProps<"textarea">, "id" | "name">;

export function ATextArea({ name, label, hint, ...textarea }: ATextAreaProps) {
  const errors = useContext(ErrorsContext);
  return <TextAreaField id={useFieldId(name)} name={name} label={label} hint={hint} error={errors?.[name]} {...textarea} />;
}

export function ACheck({ name, label, defaultChecked }: { name: string; label: string; defaultChecked?: boolean }) {
  return (
    <label className="check">
      <input type="checkbox" name={name} defaultChecked={defaultChecked} />
      {label}
    </label>
  );
}

/**
 * "Book anyway": only shown after the server finds a clash with a personal
 * event on the teacher's Google Calendar (field error "allowClash").
 */
export function AClashOverride() {
  const errors = useContext(ErrorsContext);
  const id = useFieldId("allowClash");
  const message = errors?.allowClash;
  if (!message) return null;
  return (
    <div className="stack" style={{ gap: 4 }}>
      <label className="check" htmlFor={id}>
        <input id={id} type="checkbox" name="allowClash" aria-describedby={`${id}-hint`} />
        Book anyway
      </label>
      <span id={`${id}-hint`} className="muted small">
        {message}
      </span>
    </div>
  );
}

/** The server's error for a field in the surrounding ActionForm, if any. */
export function useFieldError(name: string): string | undefined {
  return useContext(ErrorsContext)?.[name];
}

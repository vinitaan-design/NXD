"use client";

import { startTransition, useActionState, type FormEvent } from "react";
import { IDLE, type FormState } from "@/lib/auth/schemas";

type ServerAction = (prev: FormState, formData: FormData) => Promise<FormState>;

/**
 * Runs a form Server Action without React's automatic form reset, so typed
 * values stay put when the server returns an error. Without JavaScript the
 * form still posts to the action.
 */
export function useFormAction(serverAction: ServerAction) {
  const [state, action, pending] = useActionState(serverAction, IDLE);
  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(() => action(formData));
  };
  return { state, pending, formProps: { action, onSubmit, noValidate: true } } as const;
}

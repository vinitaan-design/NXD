"use client";

import { useEffect, useRef } from "react";
import { addTestimonial } from "@/lib/admin/feedback-actions";
import { InputField, SelectField, TextAreaField } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { FormMessage } from "@/components/form-message";
import { useFormAction } from "@/components/use-form-action";

const RATINGS = [5, 4, 3, 2, 1].map((n) => ({ value: String(n), label: `${n} star${n === 1 ? "" : "s"}` }));

export function TestimonialForm() {
  const { state, pending, formProps } = useFormAction(addTestimonial);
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
        <InputField
          id="t-author"
          name="authorLabel"
          label="Who said it"
          placeholder="Priya M., parent of a guitar student"
          hint="Use a first name and initial only. Ask permission before publishing."
          required
          defaultValue={values?.authorLabel}
          error={errors?.authorLabel}
        />
        <SelectField id="t-rating" name="rating" label="Rating" options={RATINGS} defaultValue={values?.rating ?? "5"} required error={errors?.rating} />
      </div>
      <TextAreaField id="t-body" name="body" label="Review" rows={4} required defaultValue={values?.body} error={errors?.body} />
      <InputField
        id="t-video"
        name="videoUrl"
        type="url"
        label="YouTube video (optional)"
        hint="Add a link to show this as a video review."
        defaultValue={values?.videoUrl}
        error={errors?.videoUrl}
      />
      <label className="check">
        <input type="checkbox" name="publish" defaultChecked={values ? values.publish === "on" : true} />
        Publish on the website now
      </label>
      <div>
        <SubmitButton pending={pending} pendingLabel="Saving…">
          Add review
        </SubmitButton>
      </div>
    </form>
  );
}

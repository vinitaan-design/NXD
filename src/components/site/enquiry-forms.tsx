"use client";

import Link from "next/link";
import { submitContactMessage, submitTrialRequest } from "@/lib/public/actions";
import { AGE_BANDS, PREFERRED_TIMES, TRIAL_INSTRUMENTS } from "@/lib/public/enquiry-schema";
import { InputField, SelectField, TextAreaField } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { FormMessage } from "@/components/form-message";
import { LinkButton } from "@/components/ui/button";
import { useFormAction } from "@/components/use-form-action";

/** Hidden from people (and screen readers); bots that fill it are ignored. */
function Honeypot() {
  return (
    <div className="hp" aria-hidden="true">
      <label htmlFor="company">Company</label>
      <input id="company" name="company" type="text" tabIndex={-1} autoComplete="off" />
    </div>
  );
}

function Success({ message, whatsappUrl }: { message: string; whatsappUrl: string }) {
  return (
    <div className="stack" role="status">
      <FormMessage state={{ status: "success", message }} />
      <p className="muted small">Want an answer sooner? Message us directly.</p>
      <div>
        <LinkButton href={whatsappUrl} external variant="brand">
          Chat on WhatsApp
        </LinkButton>
      </div>
    </div>
  );
}

export function TrialForm({ whatsappUrl, defaultInstrument }: { whatsappUrl: string; defaultInstrument?: string }) {
  const { state, pending, formProps } = useFormAction(submitTrialRequest);
  if (state.status === "success") return <Success message={state.message} whatsappUrl={whatsappUrl} />;
  const errors = state.status === "error" ? state.fieldErrors : undefined;
  const values = state.status === "error" ? state.values : undefined;
  return (
    <form {...formProps} className="stack" aria-label="Book a free trial class">
      <FormMessage state={state} />
      <div className="fgrid">
        <InputField id="trial-name" name="name" label="Your name" autoComplete="name" required defaultValue={values?.name} error={errors?.name} />
        <InputField
          id="trial-phone"
          name="phone"
          type="tel"
          label="WhatsApp number"
          placeholder="+91"
          autoComplete="tel"
          inputMode="tel"
          required
          defaultValue={values?.phone}
          error={errors?.phone}
        />
      </div>
      <div className="fgrid">
        <SelectField
          id="trial-instrument"
          name="instrument"
          label="Instrument"
          options={TRIAL_INSTRUMENTS}
          placeholder="Choose an instrument"
          required
          defaultValue={values?.instrument ?? defaultInstrument}
          error={errors?.instrument}
        />
        <SelectField
          id="trial-age"
          name="ageBand"
          label="Student's age"
          options={AGE_BANDS}
          placeholder="Choose an age"
          required
          defaultValue={values?.ageBand}
          error={errors?.ageBand}
        />
      </div>
      <SelectField
        id="trial-time"
        name="preferredTime"
        label="Best time for the trial"
        hint="Times are in India time (IST). We confirm the exact slot on WhatsApp."
        options={PREFERRED_TIMES}
        placeholder="Choose a time"
        required
        defaultValue={values?.preferredTime}
        error={errors?.preferredTime}
      />
      <InputField
        id="trial-email"
        name="email"
        type="email"
        label="Email (optional)"
        autoComplete="email"
        defaultValue={values?.email}
        error={errors?.email}
      />
      <TextAreaField
        id="trial-message"
        name="message"
        label="Anything we should know? (optional)"
        hint="For example: complete beginner, preparing for a grade exam, or a song you want to learn."
        rows={3}
        defaultValue={values?.message}
        error={errors?.message}
      />
      <Honeypot />
      <SubmitButton pending={pending} block size="lg" pendingLabel="Sending…">
        Book my free trial
      </SubmitButton>
      <p className="muted small">
        We use your details only to arrange the trial. See our <Link href="/privacy">privacy policy</Link>.
      </p>
    </form>
  );
}

export function ContactForm({ whatsappUrl, compact = false }: { whatsappUrl: string; compact?: boolean }) {
  const { state, pending, formProps } = useFormAction(submitContactMessage);
  if (state.status === "success") return <Success message={state.message} whatsappUrl={whatsappUrl} />;
  const errors = state.status === "error" ? state.fieldErrors : undefined;
  const values = state.status === "error" ? state.values : undefined;
  return (
    <form {...formProps} className="stack" aria-label="Send us a message">
      <FormMessage state={state} />
      <div className="fgrid">
        <InputField id="contact-name" name="name" label="Your name" autoComplete="name" required defaultValue={values?.name} error={errors?.name} />
        <InputField
          id="contact-phone"
          name="phone"
          type="tel"
          label="WhatsApp number"
          placeholder="+91"
          autoComplete="tel"
          inputMode="tel"
          required
          defaultValue={values?.phone}
          error={errors?.phone}
        />
      </div>
      <SelectField
        id="contact-instrument"
        name="instrument"
        label="Interested in"
        options={TRIAL_INSTRUMENTS}
        placeholder="Choose an instrument (optional)"
        defaultValue={values?.instrument}
        error={errors?.instrument}
      />
      {compact ? null : (
        <InputField id="contact-email" name="email" type="email" label="Email (optional)" autoComplete="email" defaultValue={values?.email} error={errors?.email} />
      )}
      <TextAreaField
        id="contact-message"
        name="message"
        label="Message"
        placeholder="Age, experience, preferred days…"
        rows={compact ? 3 : 5}
        required
        defaultValue={values?.message}
        error={errors?.message}
      />
      <Honeypot />
      <SubmitButton pending={pending} pendingLabel="Sending…">
        Send message
      </SubmitButton>
    </form>
  );
}

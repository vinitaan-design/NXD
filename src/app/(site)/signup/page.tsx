import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Card } from "@/components/ui/card";
import { GoogleButton } from "@/components/auth/google-button";
import { SignupForm } from "@/components/auth/signup-form";
import { SIGNUP_INSTRUMENTS } from "@/lib/auth/schemas";

export const metadata: Metadata = { title: "Create your account" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const INSTRUMENTS: readonly string[] = SIGNUP_INSTRUMENTS.map((i) => i.value);

/** Preselects the instrument chosen on the home page (?instrument=guitar). */
async function SignupFormWithDefaults({ searchParams }: { searchParams: SearchParams }) {
  const { instrument } = await searchParams;
  const value = typeof instrument === "string" && INSTRUMENTS.includes(instrument) ? instrument : undefined;
  return <SignupForm defaultInstrument={value} />;
}

export default function SignupPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <div className="wrap">
      <div className="auth" style={{ maxWidth: 560 }}>
        <div>
          <div className="eyebrow">Start learning</div>
          <h1 style={{ marginTop: 8 }}>Create your NXD account</h1>
          <p className="muted" style={{ marginTop: 6 }}>
            Free accounts get the getting-started lessons and the school calendar. Paid plans add live classes.
          </p>
        </div>
        <Card className="stack">
          <GoogleButton label="Sign up with Google" />
          <div className="divider">or with email</div>
          <Suspense fallback={<SignupForm />}>
            <SignupFormWithDefaults searchParams={searchParams} />
          </Suspense>
        </Card>
        <p className="small muted">
          Already have an account? <Link href="/login">Log in</Link>
        </p>
      </div>
    </div>
  );
}

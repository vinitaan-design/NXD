import type { Metadata } from "next";
import Link from "next/link";
import { Card } from "@/components/ui/card";
import { GoogleButton } from "@/components/auth/google-button";
import { SignupForm } from "@/components/auth/signup-form";

export const metadata: Metadata = { title: "Create your account" };

export default function SignupPage() {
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
          <SignupForm />
        </Card>
        <p className="small muted">
          Already have an account? <Link href="/login">Log in</Link>
        </p>
      </div>
    </div>
  );
}

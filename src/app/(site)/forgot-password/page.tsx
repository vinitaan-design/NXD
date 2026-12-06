import type { Metadata } from "next";
import Link from "next/link";
import { Card } from "@/components/ui/card";
import { ForgotForm } from "@/components/auth/forgot-form";

export const metadata: Metadata = { title: "Reset your password" };

export default function ForgotPasswordPage() {
  return (
    <div className="wrap">
      <div className="auth">
        <div>
          <div className="eyebrow">Password help</div>
          <h1 style={{ marginTop: 8 }}>Reset your password</h1>
          <p className="muted" style={{ marginTop: 6 }}>
            Enter the email you use for NXD and we&rsquo;ll send you a link to choose a new password.
          </p>
        </div>
        <Card>
          <ForgotForm />
        </Card>
        <p className="small muted">
          Remembered it? <Link href="/login">Back to log in</Link>
        </p>
      </div>
    </div>
  );
}

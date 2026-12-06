import type { Metadata } from "next";
import { Card } from "@/components/ui/card";
import { ResetForm } from "@/components/auth/reset-form";

export const metadata: Metadata = { title: "Choose a new password" };

export default function ResetPasswordPage() {
  return (
    <div className="wrap">
      <div className="auth">
        <div>
          <div className="eyebrow">Password help</div>
          <h1 style={{ marginTop: 8 }}>Choose a new password</h1>
        </div>
        <Card>
          <ResetForm />
        </Card>
      </div>
    </div>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Alert } from "@/components/ui/alert";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/states";
import { GoogleButton } from "@/components/auth/google-button";
import { LoginForm } from "@/components/auth/login-form";
import { safeNextPath } from "@/lib/auth/routes";

export const metadata: Metadata = { title: "Log in" };

const ERRORS: Record<string, string> = {
  link: "That link has expired or was already used. Log in, or request a new link.",
  google: "Google sign-in didn't finish. Try again, or log in with your email.",
  invite: "That invite link isn't complete. Copy the whole link from NXD's message and open it again.",
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

async function LoginBody({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const next = safeNextPath(typeof params.next === "string" ? params.next : null, "/portal");
  const error = typeof params.error === "string" ? ERRORS[params.error] : undefined;
  return (
    <>
      {error ? <Alert tone="bad">{error}</Alert> : null}
      {next === "/portal/invite" ? (
        <Alert tone="brand">
          Log in, or create a free account with any email or Google, to connect your family&rsquo;s invite from NXD.
        </Alert>
      ) : null}
      <Card className="stack">
        <GoogleButton next={next} />
        <div className="divider">or with email</div>
        <LoginForm next={next} />
      </Card>
    </>
  );
}

function LoginSkeleton() {
  return (
    <Card className="stack" aria-busy="true">
      <Skeleton height={44} />
      <Skeleton height={44} />
      <Skeleton height={44} />
      <Skeleton height={44} />
    </Card>
  );
}

export default function LoginPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <div className="wrap">
      <div className="auth">
        <div>
          <div className="eyebrow">Welcome back</div>
          <h1 style={{ marginTop: 8 }}>Log in to NXD</h1>
        </div>
        <Suspense fallback={<LoginSkeleton />}>
          <LoginBody searchParams={searchParams} />
        </Suspense>
        <p className="small muted">
          New here? <Link href="/signup">Create a free account</Link>
        </p>
      </div>
    </div>
  );
}

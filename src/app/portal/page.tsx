import type { Metadata } from "next";
import { Suspense } from "react";
import { Alert } from "@/components/ui/alert";
import { LinkButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { EmptyState, ErrorState, PaneSkeleton } from "@/components/ui/states";
import { firstName } from "@/lib/auth/access";
import { requireStudent } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { SITE } from "@/lib/site";

export const metadata: Metadata = { title: "My portal" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const STATUS_LABEL: Record<string, { label: string; tone: "good" | "warn" | "brand" | "neutral" }> = {
  active: { label: "Active", tone: "good" },
  payment_pending: { label: "Payment due", tone: "warn" },
  trial: { label: "Trial", tone: "brand" },
  lead: { label: "Getting started", tone: "brand" },
  paused: { label: "Paused", tone: "neutral" },
  recheck: { label: "On a break", tone: "neutral" },
  inactive: { label: "Not enrolled", tone: "neutral" },
};

async function FamilyCard() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("students")
    .select("id, full_name, status, programs(name)")
    .order("full_name", { ascending: true })
    .limit(20);

  if (error) {
    return <ErrorState title="Your students didn't load">Refresh the page to try again.</ErrorState>;
  }
  if (!data.length) {
    return (
      <EmptyState
        title="We're setting up your student profile"
        action={
          <LinkButton href={SITE.whatsappUrl} external variant="brand">
            Message us on WhatsApp
          </LinkButton>
        }
      >
        <p>
          If you already learn with NXD and used a different email with us before, message us and we&rsquo;ll connect your
          history to this account.
        </p>
      </EmptyState>
    );
  }
  return (
    <Card className="stack">
      <h3>{data.length > 1 ? "Your students" : "Your student"}</h3>
      <div className="list">
        {data.map((s) => {
          const status = STATUS_LABEL[s.status] ?? { label: s.status, tone: "neutral" as const };
          return (
            <div key={s.id} className="li">
              <div className="grow">
                <b>{s.full_name}</b>
                <div className="muted small">{s.programs?.name ?? "Instrument to be confirmed"}</div>
              </div>
              <Chip tone={status.tone}>{status.label}</Chip>
            </div>
          );
        })}
      </div>
    </Card>
  );
}

async function Overview({ searchParams }: { searchParams: SearchParams }) {
  const [viewer, params] = await Promise.all([requireStudent(), searchParams]);
  const today = new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Kolkata" });
  return (
    <>
      <div className="pane-hd">
        <div>
          <div className="eyebrow">{today}</div>
          <h2 style={{ marginTop: 4 }}>Hi {firstName(viewer)}</h2>
        </div>
        <Chip tone={viewer.tier === "paid" ? "brand" : "neutral"}>{viewer.tier === "paid" ? "Paid plan" : "Free plan"}</Chip>
      </div>

      {params.welcome ? <Alert tone="good">Welcome to NXD! Your account is ready.</Alert> : null}
      {params.password === "updated" ? <Alert tone="good">Your password has been changed.</Alert> : null}
      {params.denied === "admin" ? <Alert tone="warn">That area is for school admins only.</Alert> : null}
      {viewer.tier === "free" ? (
        <Alert tone="brand" action={<LinkButton href="/portal/subscription" variant="brand" size="sm">Compare plans</LinkButton>}>
          You are on the Free plan. Upgrade to join live classes with a teacher.
        </Alert>
      ) : null}

      <Suspense fallback={<PaneSkeleton cards={0} />}>
        <FamilyCard />
      </Suspense>

      <div className="grid g2">
        <Card className="stack">
          <span className="eyebrow">Next class</span>
          <p className="muted small">Your class times and Google Meet links will show here once the calendar is ready.</p>
          <div>
            <Chip>Coming soon</Chip>
          </div>
        </Card>
        <Card className="stack">
          <span className="eyebrow">Getting started</span>
          <p className="muted small">Step-by-step first lessons for guitar, piano and vocals.</p>
          <div>
            <Chip>Coming soon</Chip>
          </div>
        </Card>
      </div>
    </>
  );
}

export default function PortalHome({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<PaneSkeleton />}>
      <Overview searchParams={searchParams} />
    </Suspense>
  );
}

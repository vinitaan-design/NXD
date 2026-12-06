import type { Metadata } from "next";
import { Suspense } from "react";
import { Card } from "@/components/ui/card";
import { Chip, type Tone } from "@/components/ui/chip";
import { LinkButton } from "@/components/ui/button";
import { EmptyState, ErrorState, PaneSkeleton } from "@/components/ui/states";
import { LeadStatusForm } from "@/components/admin/lead-status-form";
import { PublishToggle } from "@/components/admin/publish-toggle";
import { TestimonialForm } from "@/components/admin/testimonial-form";
import { Stars } from "@/components/site/stars";
import { requireAdmin } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { LEAD_STATUS_LABEL, whatsappLink, type LeadStatus } from "@/lib/admin/feedback-schemas";

export const metadata: Metadata = { title: "Feedback & enquiries" };

const STATUS_TONE: Record<LeadStatus, Tone> = { new: "accent", contacted: "brand", trial: "brand", won: "good", lost: "neutral" };

const SOURCE_LABEL: Record<string, string> = {
  website_trial: "Trial request",
  website_contact: "Contact message",
  portal_trial: "Trial request (portal)",
  portal_plan: "Plan request (portal)",
};

function when(iso: string): string {
  return new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
}

async function Enquiries() {
  await requireAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("leads")
    .select("id, name, phone, email, instrument, age_band, preferred_time, message, source, status, created_at")
    .in("source", ["website_trial", "website_contact", "portal_trial", "portal_plan"])
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) return <ErrorState title="Enquiries didn't load">Refresh the page to try again.</ErrorState>;
  if (!data.length) {
    return (
      <EmptyState title="No enquiries yet" action={<LinkButton href="/book-trial">Open the trial form</LinkButton>}>
        <p>Trial requests and contact messages from the website appear here, newest first.</p>
      </EmptyState>
    );
  }
  const fresh = data.filter((l) => l.status === "new").length;
  return (
    <Card>
      <p className="muted small" style={{ marginBottom: 8 }}>
        {fresh} new · showing the latest {data.length}
      </p>
      <div className="list">
        {data.map((lead) => {
          const name = lead.name ?? "Unnamed";
          const wa = whatsappLink(lead.phone);
          return (
            <div key={lead.id} className="li">
              <div className="grow">
                <div className="row" style={{ gap: 8 }}>
                  <b>{name}</b>
                  <Chip tone={STATUS_TONE[lead.status]}>{LEAD_STATUS_LABEL[lead.status]}</Chip>
                  <span className="muted small">{SOURCE_LABEL[lead.source ?? ""] ?? lead.source}</span>
                </div>
                <div className="lead-meta">
                  <span>{when(lead.created_at)}</span>
                  {lead.phone ? <span>{lead.phone}</span> : null}
                  {lead.email ? <span>{lead.email}</span> : null}
                  {lead.instrument ? <span>{lead.instrument}</span> : null}
                  {lead.age_band ? <span>{lead.age_band}</span> : null}
                  {lead.preferred_time ? <span>{lead.preferred_time}</span> : null}
                </div>
                {lead.message ? <p className="lead-msg">{lead.message}</p> : null}
              </div>
              <div className="row" style={{ gap: 8 }}>
                {wa ? (
                  <LinkButton href={wa} external size="sm" variant="brand">
                    WhatsApp
                  </LinkButton>
                ) : null}
                <LeadStatusForm id={lead.id} status={lead.status} name={name} />
              </div>
            </div>
          );
        })}
      </div>
    </Card>
  );
}

async function Reviews() {
  await requireAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("testimonials")
    .select("id, author_label, body, rating, video_url, is_published, created_at")
    .order("is_published", { ascending: true })
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) return <ErrorState title="Reviews didn't load">Refresh the page to try again.</ErrorState>;
  if (!data.length) {
    return (
      <EmptyState title="No reviews yet">
        <p>Add reviews from families below. Published reviews show on the home page and the showcase page.</p>
      </EmptyState>
    );
  }
  return (
    <Card>
      <div className="list">
        {data.map((t) => (
          <div key={t.id} className="li">
            <div className="grow">
              <div className="row" style={{ gap: 8 }}>
                <b>{t.author_label}</b>
                <Stars rating={t.rating} />
                <Chip tone={t.is_published ? "good" : "warn"}>{t.is_published ? "Published" : "Hidden"}</Chip>
                {t.video_url ? <Chip tone="brand">Video</Chip> : null}
              </div>
              <p className="lead-msg muted">{t.body}</p>
            </div>
            <PublishToggle id={t.id} published={t.is_published} author={t.author_label} />
          </div>
        ))}
      </div>
    </Card>
  );
}

export default function FeedbackPage() {
  return (
    <>
      <div className="pane-hd">
        <div>
          <h2>Feedback &amp; enquiries</h2>
          <p className="muted small" style={{ marginTop: 4 }}>
            Trial requests and messages from the website, and the reviews shown to visitors.
          </p>
        </div>
      </div>
      <h3>Enquiries</h3>
      <Suspense fallback={<PaneSkeleton cards={0} />}>
        <Enquiries />
      </Suspense>
      <h3 style={{ marginTop: 12 }}>Reviews</h3>
      <Suspense fallback={<PaneSkeleton cards={0} />}>
        <Reviews />
      </Suspense>
      <Card className="stack">
        <h3>Add a review</h3>
        <TestimonialForm />
      </Card>
    </>
  );
}

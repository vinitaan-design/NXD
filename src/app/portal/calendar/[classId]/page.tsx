import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { LockedFeature } from "@/components/locked-feature";
import { RescheduleForm } from "@/components/portal/reschedule-form";
import { Alert } from "@/components/ui/alert";
import { Card } from "@/components/ui/card";
import { PaneSkeleton } from "@/components/ui/states";
import { requireStudent } from "@/lib/auth/dal";
import { fmtShortDay, fmtTime } from "@/lib/admin/time";
import { findNavItem, PORTAL_NAV } from "@/lib/navigation";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Reschedule a class" };

type Params = Promise<{ classId: string }>;

async function Reschedule({ params }: { params: Params }) {
  const viewer = await requireStudent();
  const { classId } = await params;
  if (!z.uuid().safeParse(classId).success) notFound();
  const calendarItem = findNavItem(PORTAL_NAV, "calendar");
  if (viewer.tier === "free" && calendarItem) return <LockedFeature item={{ ...calendarItem, summary: "Moving live classes is part of paid plans." }} />;

  const supabase = await createClient();
  const { data: c } = await supabase
    .from("classes")
    .select("id, kind, title, starts_at, duration_min, status, teachers(name), enrollments(student_id, status, students(full_name)), reschedule_requests(status)")
    .eq("id", classId)
    .maybeSingle();
  if (!c) notFound();
  const enrolment = c.enrollments.find((e) => e.status === "scheduled");
  const studentId = enrolment?.student_id;

  const [options, rules] = await Promise.all([
    supabase.rpc("reschedule_options", { p_class_id: c.id }),
    studentId
      ? supabase
          .from("subscriptions")
          .select("plans(reschedules_per_month, reschedule_notice_hours)")
          .eq("student_id", studentId)
          .in("status", ["trialing", "active", "past_due"])
          .maybeSingle()
      : Promise.resolve(null),
  ]);
  const plan = rules?.data?.plans;
  const notice = plan?.reschedule_notice_hours ?? 24;
  const allowance = plan?.reschedules_per_month ?? 1;
  const tooLate = new Date(c.starts_at).getTime() < new Date().getTime() + notice * 3600_000;
  const pending = c.reschedule_requests.some((r) => r.status === "pending");

  let blocker: string | null = null;
  if (c.kind !== "one_on_one") blocker = "Group classes run at fixed times, so they can't be moved.";
  else if (c.status !== "scheduled" || !studentId) blocker = "This class has already happened or was cancelled.";
  else if (pending) blocker = "You've already asked to move this class. We'll reply on WhatsApp.";
  else if (tooLate) blocker = `Classes can be moved up to ${notice} hours before they start. Message us on WhatsApp if something came up.`;

  return (
    <>
      <div className="pane-hd">
        <div>
          <p className="small">
            <Link href="/portal/calendar">← Calendar</Link>
          </p>
          <h2>Move a class</h2>
        </div>
      </div>
      <Card className="stack">
        <p>
          <b>
            {fmtShortDay(c.starts_at)}, {fmtTime(c.starts_at)}
          </b>{" "}
          · {c.duration_min} min · {c.title ?? "Class"}
          {enrolment?.students ? ` · ${enrolment.students.full_name}` : ""}
          {c.teachers ? <span className="muted"> with {c.teachers.name}</span> : null}
        </p>
        {blocker ? (
          <Alert tone="warn">{blocker}</Alert>
        ) : (
          <RescheduleForm
            classId={c.id}
            studentId={studentId!}
            options={(options.data ?? []).map((o) => o.starts_at)}
            noticeHours={notice}
            allowance={allowance}
          />
        )}
      </Card>
    </>
  );
}

export default function ReschedulePage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<PaneSkeleton cards={0} />}>
      <Reschedule params={params} />
    </Suspense>
  );
}

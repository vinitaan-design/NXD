import type { Metadata } from "next";
import { Suspense } from "react";
import { ACheck, ActionForm, AInput, ASelect, ATextArea } from "@/components/admin/action-form";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { ErrorState, PaneSkeleton } from "@/components/ui/states";
import { requireStudent } from "@/lib/auth/dal";
import { fmtDate } from "@/lib/admin/time";
import { addStudent, saveAccount, saveStudent } from "@/lib/portal/actions";
import { getFamily, type FamilyStudent } from "@/lib/portal/queries";
import { AGE_BANDS } from "@/lib/portal/schemas";
import { toOptions, type StudentLevels } from "@/lib/students/levels";
import { getStudentLevels } from "@/lib/students/queries";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Profile" };

const STATUS: Record<string, { label: string; tone: "good" | "warn" | "brand" | "neutral" }> = {
  active: { label: "Enrolled", tone: "good" },
  payment_pending: { label: "Payment due", tone: "warn" },
  trial: { label: "Trial", tone: "brand" },
  lead: { label: "Getting started", tone: "brand" },
  paused: { label: "Paused", tone: "neutral" },
  recheck: { label: "On a break", tone: "neutral" },
  inactive: { label: "Not enrolled", tone: "neutral" },
};

type Option = { value: string; label: string };

/** The choices, plus the student's current value if an admin has since renamed or removed it. */
function withCurrent(choices: readonly string[], current: string | null): Option[] {
  return toOptions(current && !choices.includes(current) ? [...choices, current] : choices);
}

function StudentForm({ s, programs, choices }: { s: FamilyStudent; programs: Option[]; choices: StudentLevels }) {
  const canChangeInstrument = ["lead", "trial", "inactive"].includes(s.status);
  return (
    <ActionForm action={saveStudent} submitLabel="Save changes">
      <input type="hidden" name="studentId" value={s.id} />
      <div className="fgrid">
        <AInput name="fullName" label="Student name" defaultValue={s.name} required maxLength={120} autoComplete="off" />
        <AInput name="guardianName" label="Parent or guardian (for children)" defaultValue={s.guardianName ?? ""} maxLength={120} />
        <AInput name="contactPhone" label="Student WhatsApp (optional)" defaultValue={s.contactPhone ?? ""} inputMode="tel" placeholder="+91" />
        <ASelect name="ageBand" label="Age" options={AGE_BANDS.map((a) => ({ value: a, label: a }))} placeholder="Choose" defaultValue={s.ageBand ?? ""} />
        <ASelect name="grade" label="Exam grade" options={withCurrent(choices.grades, s.grade)} placeholder="Not sure" defaultValue={s.grade ?? ""} />
        <ASelect name="level" label="Level" options={withCurrent(choices.levels, s.level)} placeholder="Not sure" defaultValue={s.level ?? ""} />
        {canChangeInstrument ? (
          <ASelect name="programId" label="Instrument" options={programs} placeholder="Choose" defaultValue={s.programId ? String(s.programId) : ""} />
        ) : (
          <AInput name="instrumentShown" label="Instrument" defaultValue={s.programName ?? "Set by NXD"} disabled hint="Message us to change it." />
        )}
      </div>
      {canChangeInstrument ? null : <input type="hidden" name="programId" value={s.programId ? String(s.programId) : ""} />}
      <ATextArea name="goals" label="Goals" defaultValue={s.goals ?? ""} rows={2} maxLength={1000} placeholder="Songs you want to play, exams, performances…" />
      <fieldset className="stack" style={{ border: 0, padding: 0, margin: 0, gap: 0 }}>
        <legend className="small" style={{ fontWeight: 600 }}>
          Permissions
        </legend>
        <ACheck name="consentRecording" label="NXD may record live classes so we can watch them again" defaultChecked={s.consentRecording} />
        <ACheck name="consentShowcase" label="NXD may share performances on its website and social media" defaultChecked={s.consentShowcase} />
      </fieldset>
    </ActionForm>
  );
}

async function Profile() {
  const viewer = await requireStudent();
  const supabase = await createClient();
  const [family, profile, programs, choices] = await Promise.all([
    getFamily(),
    supabase.from("profiles").select("full_name, phone, email").eq("id", viewer.userId).maybeSingle(),
    supabase.from("programs").select("id, name").eq("category", "music").eq("is_active", true).order("sort_order").order("name"),
    getStudentLevels(),
  ]);
  if (!family.ok || profile.error) return <ErrorState title="Your profile didn't load">Refresh the page to try again.</ErrorState>;
  const programOptions = (programs.data ?? []).map((p) => ({ value: String(p.id), label: p.name }));

  return (
    <>
      <div className="pane-hd">
        <div>
          <h2>Profile &amp; students</h2>
          <p className="muted small">{family.data.name ? `${family.data.name} · ` : ""}Signed in as {profile.data?.email ?? viewer.email}</p>
        </div>
      </div>

      <Card className="stack">
        <h3>Your details</h3>
        <ActionForm action={saveAccount} submitLabel="Save details">
          <div className="fgrid">
            <AInput name="fullName" label="Your name" defaultValue={profile.data?.full_name ?? ""} required maxLength={120} autoComplete="name" />
            <AInput name="phone" label="WhatsApp number" defaultValue={profile.data?.phone ?? ""} inputMode="tel" autoComplete="tel" placeholder="+91" />
          </div>
          <p className="muted small">We send class reminders and payment receipts to this WhatsApp number.</p>
        </ActionForm>
      </Card>

      {family.data.students.map((s) => {
        const st = STATUS[s.status] ?? { label: s.status, tone: "neutral" as const };
        return (
          <Card key={s.id} className="stack">
            <div className="row between">
              <div>
                <h3>{s.name}</h3>
                <p className="muted small">
                  {s.programName ?? "Instrument not chosen"} · student since {fmtDate(s.createdAt)}
                </p>
              </div>
              <Chip tone={st.tone}>{st.label}</Chip>
            </div>
            <details className="disclose">
              <summary>Edit details</summary>
              <StudentForm s={s} programs={programOptions} choices={choices} />
            </details>
          </Card>
        );
      })}

      <Card className="stack">
        <h3>Add a student</h3>
        <p className="muted small">Add a child or family member. They start with the free getting-started lessons; ask us when they&rsquo;re ready for live classes.</p>
        <ActionForm action={addStudent} submitLabel="Add student" resetOnSuccess>
          <div className="fgrid">
            <AInput name="fullName" label="Student name" required maxLength={120} autoComplete="off" />
            <ASelect name="programId" label="Instrument" options={programOptions} placeholder="Choose" />
            <ASelect name="ageBand" label="Age" options={AGE_BANDS.map((a) => ({ value: a, label: a }))} placeholder="Choose" />
          </div>
          <ATextArea name="goals" label="Goals (optional)" rows={2} maxLength={1000} />
        </ActionForm>
      </Card>
    </>
  );
}

export default function ProfilePage() {
  return (
    <Suspense fallback={<PaneSkeleton cards={0} />}>
      <Profile />
    </Suspense>
  );
}

import Link from "next/link";
import { ActionForm } from "@/components/admin/action-form";
import { LinkButton } from "@/components/ui/button";
import { Chip, type Tone } from "@/components/ui/chip";
import { fmtShortDay, fmtTime } from "@/lib/admin/time";
import { withdrawReschedule } from "@/lib/portal/actions";
import type { PortalClass } from "@/lib/portal/queries";
import { CopyButton } from "./copy-button";
import { JoinButton } from "./join-button";

const ATTENDANCE: Record<string, { label: string; tone: Tone }> = {
  attended: { label: "Attended", tone: "good" },
  no_show: { label: "Missed", tone: "bad" },
  cancelled_by_nxd: { label: "Cancelled by NXD", tone: "neutral" },
  cancelled_by_student: { label: "Cancelled", tone: "neutral" },
};

function statusChip(c: PortalClass, past: boolean): { label: string; tone: Tone } {
  const att = c.students.map((s) => s.attendance).find((a) => a in ATTENDANCE);
  if (att) return ATTENDANCE[att] ?? { label: att, tone: "neutral" };
  if (c.status === "completed") return { label: "Done", tone: "good" };
  if (c.status === "cancelled_by_nxd") return { label: "Cancelled by NXD", tone: "neutral" };
  if (c.status === "cancelled_by_student") return { label: "Cancelled", tone: "neutral" };
  return past ? { label: "Awaiting update", tone: "neutral" } : { label: "Scheduled", tone: "brand" };
}

interface ClassRowProps {
  c: PortalClass;
  /** ISO time the page was made. */
  now: string;
  showDate?: boolean;
  /** Paid families can ask to move 1-on-1 classes. */
  canReschedule?: boolean;
}

export function ClassRow({ c, now, showDate = false, canReschedule = false }: ClassRowProps) {
  const end = new Date(c.startsAt).getTime() + c.durationMin * 60_000;
  const past = end < new Date(now).getTime();
  const live = c.status === "scheduled" && !past;
  const chip = statusChip(c, past);
  const who = c.students.map((s) => s.name.split(" ")[0]).join(", ");
  return (
    <div className="li">
      <div className="grow">
        <b>
          {showDate ? `${fmtShortDay(c.startsAt)}, ` : ""}
          {fmtTime(c.startsAt)}
        </b>{" "}
        <span className="muted small">· {c.durationMin} min</span>
        <div className="small">
          {c.title}
          {who ? ` · ${who}` : ""}
          {c.teacherName ? <span className="muted"> with {c.teacherName}</span> : null}
        </div>
        {c.pendingRequest ? (
          <div className="small muted">
            You asked to move this to {fmtShortDay(c.pendingRequest.requestedSlot)}, {fmtTime(c.pendingRequest.requestedSlot)}.
          </div>
        ) : null}
      </div>
      <div className="actions">
        <Chip tone={chip.tone}>{chip.label}</Chip>
        {c.pendingRequest ? <Chip tone="warn">Reschedule requested</Chip> : null}
        {c.locked ? (
          <>
            <Chip>
              <span aria-hidden="true">🔒</span> Link on paid plans
            </Chip>
            <LinkButton href="/portal/subscription" size="sm">
              Upgrade to join
            </LinkButton>
          </>
        ) : live ? (
          <>
            {c.meetUrl ? (
              <>
                <CopyButton text={c.meetUrl} />
                <JoinButton meetUrl={c.meetUrl} startsAt={c.startsAt} durationMin={c.durationMin} serverNow={now} />
              </>
            ) : (
              <span className="muted small">Meet link coming soon</span>
            )}
            {c.pendingRequest ? (
              <ActionForm action={withdrawReschedule} submitLabel="Withdraw request" variant="ghost" size="sm" inline pendingLabel="Withdrawing…">
                <input type="hidden" name="id" value={c.pendingRequest.id} />
              </ActionForm>
            ) : canReschedule && c.kind === "one_on_one" ? (
              <Link className="btn btn-sm btn-ghost" href={`/portal/calendar/${c.id}`}>
                Reschedule
              </Link>
            ) : null}
          </>
        ) : null}
      </div>
    </div>
  );
}

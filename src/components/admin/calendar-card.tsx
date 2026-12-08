import { Alert } from "@/components/ui/alert";
import { buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { ActionForm, ASelect } from "@/components/admin/action-form";
import { requireAdmin } from "@/lib/auth/dal";
import { disconnectCalendar, resolveCalendarChange, setCalendarTeacher, syncCalendarNow } from "@/lib/admin/calendar-actions";
import { teacherOptions } from "@/lib/admin/queries";
import { fmtShortDay, fmtTime } from "@/lib/admin/time";
import { readCalendarMode } from "@/lib/google/config";
import { CONNECT_RESULT_MESSAGE, isConnectResult } from "@/lib/google/oauth";
import { getCalendarLink, SYNC_DAYS, syncClasses, type DriftItem } from "@/lib/google/sync";

const BROKEN_REASON = {
  key: "The server's GOOGLE_TOKEN_KEY changed, so the saved sign-in can't be read.",
  revoked: "Google says the sign-in was removed or has expired.",
  unreachable: "Google didn't answer just now. Refresh in a minute.",
} as const;

function ConnectLink({ label }: { label: string }) {
  // A full page load, not client navigation: the route redirects to Google's sign-in.
  return (
    // eslint-disable-next-line @next/next/no-html-link-for-pages
    <a className={buttonClass({ variant: "brand" })} href="/admin/calendar/connect">
      {label}
    </a>
  );
}

function DriftRow({ d, canWrite }: { d: DriftItem; canWrite: boolean }) {
  const was = `${fmtShortDay(d.startsAt)}, ${fmtTime(d.startsAt)}`;
  return (
    <div className="li">
      <div className="grow">
        <b>{d.who}</b>
        <div className="small">
          NXD has {was}.{" "}
          {d.drift.kind === "deleted" ? (
            <>It was deleted in Google Calendar.</>
          ) : (
            <>
              Google Calendar now has{" "}
              <b>
                {fmtShortDay(d.drift.start)}, {fmtTime(d.drift.start)}
              </b>{" "}
              ({d.drift.durationMin} min).
            </>
          )}
        </div>
      </div>
      <div className="actions">
        {d.drift.kind === "moved" ? (
          <ActionForm action={resolveCalendarChange} submitLabel="Use new time" size="sm" inline pendingLabel="Moving…">
            <input type="hidden" name="classId" value={d.classId} />
            <input type="hidden" name="choice" value="use_google" />
          </ActionForm>
        ) : (
          <ActionForm action={resolveCalendarChange} submitLabel="Cancel class" size="sm" inline pendingLabel="Cancelling…">
            <input type="hidden" name="classId" value={d.classId} />
            <input type="hidden" name="choice" value="cancel" />
          </ActionForm>
        )}
        {canWrite ? (
          <ActionForm action={resolveCalendarChange} submitLabel="Put back" variant="default" size="sm" inline pendingLabel="Saving…">
            <input type="hidden" name="classId" value={d.classId} />
            <input type="hidden" name="choice" value="put_back" />
          </ActionForm>
        ) : null}
      </div>
    </div>
  );
}

/**
 * The class calendar link: connect, status, sync, and classes changed in
 * Google Calendar that need an admin's decision.
 */
export async function CalendarCard({ result }: { result?: string }) {
  await requireAdmin();
  const link = await getCalendarLink();
  const banner = isConnectResult(result) ? (
    <Alert tone={result === "connected" ? "good" : "warn"}>{CONNECT_RESULT_MESSAGE[result]}</Alert>
  ) : null;

  if (link.state === "off") {
    return (
      <Card className="stack" id="calendar">
        <h3>Google Calendar</h3>
        {banner}
        <p className="muted small">
          {link.reason === "missing" ? (
            <>Not set up on the server yet: {link.detail} is missing from the Vercel environment variables. Add it, then redeploy.</>
          ) : (
            <>
              Not set up on the server yet: {link.detail} {link.detail.includes(",") ? "aren't" : "isn't"} in the right format in Vercel.
              GOOGLE_TOKEN_KEY must be 32 random bytes in base64 (44 characters ending in &ldquo;=&rdquo;), and GOOGLE_CLIENT_ID ends in
              &ldquo;.apps.googleusercontent.com&rdquo;. Fix it, then redeploy.
            </>
          )}{" "}
          After that, the teacher can connect their calendar here.
        </p>
      </Card>
    );
  }

  if (link.state === "disconnected") {
    return (
      <Card className="stack" id="calendar">
        <h3>Google Calendar</h3>
        {banner}
        <p className="muted small">
          {readCalendarMode() === "sync" ? (
            <>
              Connect the teacher&rsquo;s Google Calendar once. NXD will then check it for personal events before booking, add classes with a
              Meet link and email invites, and flag classes moved or deleted there.
            </>
          ) : (
            <>
              Connect the teacher&rsquo;s Google Calendar once. NXD will only read it, to check for personal events before booking. It
              won&rsquo;t add, change or delete events or send invites, and Google will ask for view-only access.
            </>
          )}
        </p>
        <div>
          <ConnectLink label="Connect Google Calendar" />
        </div>
      </Card>
    );
  }

  if (link.state === "broken") {
    return (
      <Card className="stack" id="calendar">
        <div className="row between">
          <h3>Google Calendar</h3>
          <Chip tone="bad">Needs attention</Chip>
        </div>
        {banner}
        <p className="small">
          Connected to <b>{link.email}</b>, but it isn&rsquo;t working. {BROKEN_REASON[link.reason]} Bookings can still be made with &ldquo;Book
          anyway&rdquo;.
        </p>
        {link.reason !== "unreachable" ? (
          <div>
            <ConnectLink label="Reconnect Google Calendar" />
          </div>
        ) : null}
      </Card>
    );
  }

  const [report, teachers] = await Promise.all([syncClasses(), teacherOptions()]);
  const synced = new Date();
  return (
    <Card className="stack" id="calendar">
      <div className="row between">
        <h3>Google Calendar</h3>
        {link.canWrite ? (
          <Chip tone={report?.ok ? "good" : "warn"}>{report?.ok ? "In sync" : "Partly synced"}</Chip>
        ) : (
          <Chip tone={report?.ok ? "good" : "warn"}>{report?.ok ? "Read-only" : "Couldn't check"}</Chip>
        )}
      </div>
      {banner}
      {link.canWrite ? (
        <p className="small">
          Connected to <b>{link.email}</b>. Classes for the next {SYNC_DAYS / 7} weeks are on this calendar, and personal events there block
          booking. Checked at {fmtTime(synced.toISOString())}.
        </p>
      ) : (
        <p className="small">
          Connected to <b>{link.email}</b>, read-only. Personal events there block booking, but NXD doesn&rsquo;t add, change or delete events or
          send invites. Share each class&rsquo;s Meet link with the student on WhatsApp. Checked at {fmtTime(synced.toISOString())}.
        </p>
      )}
      {link.needsWriteAccess ? (
        <Alert tone="warn">
          Calendar sync is turned on, but this calendar was connected with view-only access. Reconnect it to let NXD add classes.
          <div style={{ marginTop: 8 }}>
            <ConnectLink label="Reconnect Google Calendar" />
          </div>
        </Alert>
      ) : null}
      {report && !report.ok && report.readOnly ? (
        <Alert tone="warn">Google Calendar couldn&rsquo;t be checked just now. Refresh in a minute.</Alert>
      ) : null}
      {report && !report.ok && !report.readOnly ? (
        <Alert tone="warn">Some classes didn&rsquo;t reach Google Calendar. They&rsquo;ll be retried on the next sync.</Alert>
      ) : null}
      {report?.drift.length ? (
        <div className="stack">
          <h4>Changed in Google Calendar</h4>
          <p className="muted small">
            These classes were moved or deleted in Google Calendar. Choose which time is right so the student&rsquo;s schedule and session count
            stay correct.{link.canWrite ? null : " To keep NXD's time, change it back in Google Calendar."}
          </p>
          <div className="list">
            {report.drift.map((d) => (
              <DriftRow key={d.classId} d={d} canWrite={link.canWrite} />
            ))}
          </div>
        </div>
      ) : null}
      {report?.clashes.length ? (
        <p className="small">
          Newly added classes that overlap a personal event:{" "}
          {report.clashes.map((c) => `${c.who} ${fmtShortDay(c.startsAt)} ${fmtTime(c.startsAt)}`).join("; ")}.
        </p>
      ) : null}
      <div className="row" style={{ gap: 8, flexWrap: "wrap", alignItems: "flex-end" }}>
        <ActionForm
          action={syncCalendarNow}
          submitLabel={link.canWrite ? "Sync now" : "Check now"}
          variant="default"
          size="sm"
          inline
          pendingLabel={link.canWrite ? "Syncing…" : "Checking…"}
        />
        <details>
          <summary className="btn btn-sm">Settings</summary>
          <div className="popover stack">
            <ActionForm action={setCalendarTeacher} submitLabel="Save" size="sm" pendingLabel="Saving…">
              <ASelect
                name="teacherId"
                label={link.canWrite ? "Whose classes go on this calendar" : "Whose classes are checked against this calendar"}
                options={teachers}
                placeholder="All classes"
                defaultValue={link.teacherId ?? ""}
                hint="Classes with no teacher set always go on it."
              />
            </ActionForm>
            <ActionForm action={disconnectCalendar} submitLabel="Disconnect" variant="danger" size="sm" pendingLabel="Disconnecting…">
              <p className="muted small">NXD stops reading{link.canWrite ? " and changing" : ""} the calendar. Events already on it stay there.</p>
            </ActionForm>
          </div>
        </details>
      </div>
    </Card>
  );
}

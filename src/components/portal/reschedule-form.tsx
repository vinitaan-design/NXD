"use client";

import { useState } from "react";
import { ActionForm, AInput, ATextArea } from "@/components/admin/action-form";
import { requestReschedule } from "@/lib/portal/actions";

const optFmt = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

interface RescheduleFormProps {
  classId: string;
  studentId: string;
  options: string[];
  noticeHours: number;
  allowance: number;
}

/** Pick one of the teacher's open times, or suggest another. The class stays put until NXD confirms. */
export function RescheduleForm({ classId, studentId, options, noticeHours, allowance }: RescheduleFormProps) {
  const [choice, setChoice] = useState(options[0] ?? "custom");
  return (
    <ActionForm action={requestReschedule} submitLabel="Send request" pendingLabel="Sending…">
      <input type="hidden" name="classId" value={classId} />
      <input type="hidden" name="studentId" value={studentId} />
      <p className="muted small">
        You can move {allowance === 1 ? "1 class" : `${allowance} classes`} a month with {noticeHours} hours&rsquo; notice. All times IST.
      </p>
      <fieldset className="stack" style={{ border: 0, padding: 0, margin: 0, gap: 4 }}>
        <legend className="small" style={{ fontWeight: 600, marginBottom: 4 }}>
          New time
        </legend>
        {options.map((o) => (
          <label key={o} className="check">
            <input type="radio" name="slot" value={o} checked={choice === o} onChange={() => setChoice(o)} />
            {optFmt.format(new Date(o))}
          </label>
        ))}
        <label className="check">
          <input type="radio" name="slot" value="custom" checked={choice === "custom"} onChange={() => setChoice("custom")} />
          {options.length ? "Suggest another time" : "Suggest a time"}
        </label>
      </fieldset>
      {choice === "custom" ? <AInput name="custom" label="Date and time (IST)" type="datetime-local" required /> : null}
      <ATextArea name="reason" label="Reason (optional)" rows={2} maxLength={500} />
    </ActionForm>
  );
}

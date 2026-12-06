"use client";

import { useMemo, useState } from "react";
import { recordPayment } from "@/lib/admin/payments-actions";
import { PAYMENT_METHODS, PAYMENT_METHOD_LABEL } from "@/lib/admin/core-schemas";
import { formatInr } from "@/lib/public/pricing";
import { ActionForm, AInput, ASelect } from "./action-form";

export interface PayableInvoice {
  id: string;
  number: string | null;
  balance: number;
  label: string;
}

export interface PayableStudent {
  id: string;
  name: string;
  programId: number | null;
  invoices: PayableInvoice[];
}

export interface PayableFamily {
  id: string;
  name: string;
  students: PayableStudent[];
}

interface Line {
  key: string;
  studentId: string;
  invoiceId: string;
  amount: string;
}

const methodOptions = PAYMENT_METHODS.map((m) => ({ value: m, label: PAYMENT_METHOD_LABEL[m] }));

/**
 * Records one payment from a family and splits it across its students
 * (and, optionally, their open invoices). The split is sent as JSON and
 * checked again on the server.
 */
export function PaymentForm({ families, today, fixedFamilyId }: { families: PayableFamily[]; today: string; fixedFamilyId?: string }) {
  const [familyId, setFamilyId] = useState(fixedFamilyId ?? "");
  const family = families.find((f) => f.id === familyId);
  const [lines, setLines] = useState<Line[]>([]);
  const [amount, setAmount] = useState("");

  const pickFamily = (id: string) => {
    setFamilyId(id);
    const f = families.find((x) => x.id === id);
    setLines(defaultLines(f));
  };
  const effectiveLines = lines.length || !family ? lines : defaultLines(family);

  const payload = useMemo(
    () =>
      JSON.stringify(
        effectiveLines
          .filter((l) => l.studentId && Number(l.amount) > 0)
          .map((l) => {
            const student = family?.students.find((s) => s.id === l.studentId);
            return { studentId: l.studentId, programId: student?.programId ?? null, amount: Number(l.amount), invoiceId: l.invoiceId || null };
          }),
      ),
    [effectiveLines, family],
  );
  const splitTotal = effectiveLines.reduce((sum, l) => sum + (Number(l.amount) || 0), 0);
  const total = Number(amount.replace(/[,₹\s]/g, "")) || 0;

  const update = (key: string, patch: Partial<Line>) => {
    setLines(
      effectiveLines.map((l) => {
        if (l.key !== key) return l;
        const next = { ...l, ...patch };
        if (patch.invoiceId !== undefined) {
          const inv = family?.students.find((s) => s.id === next.studentId)?.invoices.find((i) => i.id === patch.invoiceId);
          if (inv) next.amount = String(inv.balance);
        }
        if (patch.studentId !== undefined) next.invoiceId = "";
        return next;
      }),
    );
  };

  return (
    <ActionForm action={recordPayment} submitLabel="Record payment" pendingLabel="Recording…">
      {fixedFamilyId ? (
        <input type="hidden" name="householdId" value={fixedFamilyId} />
      ) : (
        <ASelect
          name="householdId"
          label="Family"
          placeholder="Choose a family"
          options={families.map((f) => ({ value: f.id, label: f.name }))}
          value={familyId}
          onChange={(e) => pickFamily(e.target.value)}
          required
        />
      )}
      <div className="fgrid">
        <AInput name="amount" label="Amount received (₹)" inputMode="decimal" required value={amount} onChange={(e) => setAmount(e.target.value)} />
        <AInput name="paidOn" label="Paid on" type="date" defaultValue={today} max={today} required />
        <ASelect name="method" label="Method" options={methodOptions} defaultValue="upi" />
        <AInput name="reference" label="UPI or bank reference (optional)" />
      </div>
      <AInput name="note" label="Note (optional)" placeholder="Paid for December, both kids" />
      <input type="hidden" name="allocations" value={payload} />
      {family ? (
        <fieldset className="stack" style={{ border: 0, padding: 0, margin: 0 }}>
          <legend className="small" style={{ fontWeight: 600, marginBottom: 6 }}>
            Split across students
          </legend>
          {family.students.length === 0 ? <p className="muted small">This family has no students yet.</p> : null}
          {effectiveLines.map((line, i) => {
            const student = family.students.find((s) => s.id === line.studentId);
            return (
              <div key={line.key} className="split-row">
                <div className="field">
                  <label htmlFor={`sl-s-${line.key}`}>Student {i + 1}</label>
                  <select id={`sl-s-${line.key}`} value={line.studentId} onChange={(e) => update(line.key, { studentId: e.target.value })}>
                    {family.students.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor={`sl-i-${line.key}`}>Pays invoice</label>
                  <select id={`sl-i-${line.key}`} value={line.invoiceId} onChange={(e) => update(line.key, { invoiceId: e.target.value })}>
                    <option value="">No invoice</option>
                    {(student?.invoices ?? []).map((inv) => (
                      <option key={inv.id} value={inv.id}>
                        {inv.label} · {formatInr(inv.balance)} due
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor={`sl-a-${line.key}`}>Amount (₹)</label>
                  <input id={`sl-a-${line.key}`} inputMode="decimal" value={line.amount} onChange={(e) => update(line.key, { amount: e.target.value })} />
                </div>
              </div>
            );
          })}
          <div className="row between small">
            {family.students.length ? (
              <button
                type="button"
                className="btn btn-sm btn-ghost"
                onClick={() =>
                  setLines([...effectiveLines, { key: crypto.randomUUID(), studentId: family.students[0]?.id ?? "", invoiceId: "", amount: "" }])
                }
              >
                Add another split
              </button>
            ) : (
              <span />
            )}
            <span className={total > 0 && Math.abs(splitTotal - total) > 0.01 ? "muted" : ""} aria-live="polite">
              Split {formatInr(splitTotal)} of {formatInr(total)}
              {total > 0 && splitTotal > total + 0.01 ? " · more than received" : ""}
            </span>
          </div>
        </fieldset>
      ) : null}
    </ActionForm>
  );
}

function defaultLines(family: PayableFamily | undefined): Line[] {
  if (!family) return [];
  const withInvoices = family.students.flatMap((s) =>
    s.invoices.map((inv) => ({ key: `${s.id}-${inv.id}`, studentId: s.id, invoiceId: inv.id, amount: String(inv.balance) })),
  );
  if (withInvoices.length) return withInvoices;
  return family.students.slice(0, 1).map((s) => ({ key: s.id, studentId: s.id, invoiceId: "", amount: "" }));
}

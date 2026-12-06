"use client";

import { useId, useState, type ChangeEvent } from "react";
import { useFieldError } from "@/components/admin/action-form";
import { createClient } from "@/lib/supabase/client";
import { FILE_RULES, SHEET_BUCKET, fileProblem, storagePath, type FileKind } from "@/lib/admin/sheet-music";

type Status = { state: "idle" } | { state: "uploading"; name: string } | { state: "done"; name: string } | { state: "error"; message: string };

interface FileUploadProps {
  /** Form field that receives the stored path. */
  name: string;
  kind: FileKind;
  label: string;
  hint?: string;
  /** Storage folder for this piece (its id, or a fresh id for a new piece). */
  folder: string;
  defaultPath?: string | null;
  /** Shown for the current file, e.g. "Current PDF". */
  currentLabel?: string;
  required?: boolean;
}

/**
 * Uploads straight from the browser to the private sheet-music bucket (the
 * admin's own session; storage rules allow admins only), then hands the
 * stored path to the form in a hidden field.
 */
export function FileUpload({ name, kind, label, hint, folder, defaultPath, currentLabel, required }: FileUploadProps) {
  const id = `${name}-${useId().replace(/:/g, "")}`;
  const [path, setPath] = useState(defaultPath ?? "");
  const [status, setStatus] = useState<Status>({ state: "idle" });
  const serverError = useFieldError(name);
  const error = status.state === "error" ? status.message : serverError;
  const rule = FILE_RULES[kind];

  async function onChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const problem = fileProblem(kind, file);
    if (problem) {
      setStatus({ state: "error", message: problem });
      e.target.value = "";
      return;
    }
    setStatus({ state: "uploading", name: file.name });
    const target = storagePath(folder, kind, file.name, Date.now());
    const { error: upError } = await createClient()
      .storage.from(SHEET_BUCKET)
      .upload(target, file, { contentType: file.type || undefined, upsert: false });
    if (upError) {
      setStatus({ state: "error", message: "The upload didn't go through. Check your connection and choose the file again." });
      e.target.value = "";
      return;
    }
    setPath(target);
    setStatus({ state: "done", name: file.name });
  }

  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const statusId = `${id}-status`;
  return (
    <div className="field">
      <label htmlFor={id}>
        {label}
        {required ? null : <span className="muted"> (optional)</span>}
      </label>
      <input type="hidden" name={name} value={path} />
      <input
        id={id}
        type="file"
        accept={rule.accept}
        onChange={onChange}
        disabled={status.state === "uploading"}
        aria-describedby={[hintId, statusId, error ? errorId : ""].filter(Boolean).join(" ")}
        aria-invalid={error ? true : undefined}
      />
      <span id={statusId} className="hint" role="status">
        {status.state === "uploading"
          ? `Uploading ${status.name}…`
          : status.state === "done"
            ? `Uploaded ${status.name}.`
            : path && currentLabel
              ? `${currentLabel} is saved. Choose a file only to replace it.`
              : ""}
      </span>
      {path && !required && status.state !== "uploading" ? (
        <button
          type="button"
          className="btn btn-sm btn-ghost"
          style={{ alignSelf: "flex-start" }}
          onClick={() => {
            setPath("");
            setStatus({ state: "idle" });
          }}
        >
          Remove {rule.label}
        </button>
      ) : null}
      <span id={hintId} className="hint">
        {hint ?? `Up to ${rule.maxMb} MB.`}
      </span>
      {error ? (
        <span id={errorId} className="error">
          {error}
        </span>
      ) : null}
    </div>
  );
}

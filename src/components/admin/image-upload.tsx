"use client";

import { useEffect, useId, useState, type ChangeEvent } from "react";
import { useFieldError } from "@/components/admin/action-form";
import { createClient } from "@/lib/supabase/client";
import { IMAGE_RULES, SITE_MEDIA_BUCKET, imageProblem, photoObjectName, type PhotoFolder } from "@/lib/admin/website";

type Status = { state: "idle" } | { state: "uploading"; name: string } | { state: "done"; name: string } | { state: "error"; message: string };

interface ImageUploadProps {
  /** Form field that receives the stored path ("site-media/…"). */
  name: string;
  label: string;
  folder: PhotoFolder;
  hint?: string;
  /** The photo shown now, if any, so the admin sees what they are replacing. */
  currentUrl?: string | null;
  required?: boolean;
}

/**
 * Uploads a photo straight from the browser to the public site-media bucket
 * (storage rules allow admins only), shows a preview, then hands the stored
 * path to the form in a hidden field. Nothing changes on the website until
 * the form is saved.
 */
export function ImageUpload({ name, label, folder, hint, currentUrl, required }: ImageUploadProps) {
  const id = `${name}-${useId().replace(/:/g, "")}`;
  const [path, setPath] = useState("");
  const [preview, setPreview] = useState<string | null>(null);
  const [status, setStatus] = useState<Status>({ state: "idle" });
  const serverError = useFieldError(name);
  const error = status.state === "error" ? status.message : serverError;

  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  async function onChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const problem = imageProblem(file);
    if (problem) {
      setStatus({ state: "error", message: problem });
      e.target.value = "";
      return;
    }
    setStatus({ state: "uploading", name: file.name });
    const objectName = photoObjectName(folder, file.name, Date.now(), crypto.randomUUID());
    const { error: upError } = await createClient()
      .storage.from(SITE_MEDIA_BUCKET)
      .upload(objectName, file, { contentType: file.type || undefined, upsert: false, cacheControl: "31536000" });
    if (upError) {
      setStatus({ state: "error", message: "The upload didn't go through. Check your connection and choose the photo again." });
      e.target.value = "";
      return;
    }
    setPath(`${SITE_MEDIA_BUCKET}/${objectName}`);
    setPreview(URL.createObjectURL(file));
    setStatus({ state: "done", name: file.name });
  }

  const shown = preview ?? currentUrl ?? null;
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const statusId = `${id}-status`;
  return (
    <div className="field">
      <label htmlFor={id}>
        {label}
        {required ? null : <span className="muted"> (optional)</span>}
      </label>
      <div className="row" style={{ gap: 12, alignItems: "center" }}>
        {shown ? (
          // A local preview (blob: URL) can't go through next/image.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={shown} alt="" className="thumb thumb-lg" />
        ) : (
          <span className="thumb thumb-lg" aria-hidden="true" />
        )}
        <input type="hidden" name={name} value={path} />
        <input
          id={id}
          type="file"
          accept={IMAGE_RULES.accept}
          onChange={onChange}
          disabled={status.state === "uploading"}
          aria-describedby={[hintId, statusId, error ? errorId : ""].filter(Boolean).join(" ")}
          aria-invalid={error ? true : undefined}
        />
      </div>
      <span id={statusId} className="hint" role="status">
        {status.state === "uploading"
          ? `Uploading ${status.name}…`
          : status.state === "done"
            ? `${status.name} is ready. Save to put it on the website.`
            : ""}
      </span>
      <span id={hintId} className="hint">
        {hint ?? `JPG, PNG or WebP, up to ${IMAGE_RULES.maxMb} MB.`}
      </span>
      {error ? (
        <span id={errorId} className="error">
          {error}
        </span>
      ) : null}
    </div>
  );
}

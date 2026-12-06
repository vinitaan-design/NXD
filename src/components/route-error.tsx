"use client";

import { useEffect } from "react";
import { ErrorState } from "@/components/ui/states";

/** Shared body for error.tsx boundaries: plain message plus Retry. */
export function RouteError({ error, retry }: { error: unknown; retry: () => void }) {
  const digest = error instanceof Error && "digest" in error && typeof error.digest === "string" ? error.digest : null;
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <ErrorState
      title="Something went wrong"
      action={
        <button type="button" className="btn btn-primary" onClick={() => retry()}>
          Try again
        </button>
      }
    >
      <p>This page didn&rsquo;t load. Try again, and if it keeps happening, message us on WhatsApp.</p>
      {digest ? <p className="small mono">Reference: {digest}</p> : null}
    </ErrorState>
  );
}

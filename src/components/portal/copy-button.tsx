"use client";

import { useState } from "react";
import { buttonClass } from "@/components/ui/button";

/** Copies text to the clipboard and says so; falls back to selecting nothing silently. */
export function CopyButton({ text, label = "Copy link" }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  };
  return (
    <button type="button" className={buttonClass({ size: "sm", variant: "ghost" })} onClick={copy}>
      <span aria-live="polite">{copied ? "Copied" : label}</span>
    </button>
  );
}

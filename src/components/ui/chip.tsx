import type { ReactNode } from "react";

export type Tone = "neutral" | "good" | "warn" | "bad" | "brand" | "accent";

export function Chip({ tone = "neutral", children }: { tone?: Tone; children: ReactNode }) {
  return <span className={tone === "neutral" ? "chip" : `chip chip-${tone}`}>{children}</span>;
}

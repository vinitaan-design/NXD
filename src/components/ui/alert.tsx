import type { ReactNode } from "react";

type AlertTone = "brand" | "good" | "warn" | "bad";

interface AlertProps {
  tone?: AlertTone;
  children: ReactNode;
  action?: ReactNode;
}

/** Inline message. Errors are announced to screen readers immediately. */
export function Alert({ tone = "brand", children, action }: AlertProps) {
  const urgent = tone === "bad";
  return (
    <div className={`alert alert-${tone}`} role={urgent ? "alert" : "status"}>
      <span>{children}</span>
      {action}
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";
import { buttonClass } from "@/components/ui/button";
import { joinState } from "@/lib/portal/rules";

const timeFmt = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit" });

interface JoinButtonProps {
  meetUrl: string;
  startsAt: string;
  durationMin: number;
  /** Server time when the page was made, so the first render matches. */
  serverNow: string;
  label?: string;
}

/** Join Google Meet: live from 10 minutes before class until it ends. Rechecks every 20 seconds. */
export function JoinButton({ meetUrl, startsAt, durationMin, serverNow, label = "Join Google Meet" }: JoinButtonProps) {
  const [now, setNow] = useState(() => new Date(serverNow));
  useEffect(() => {
    const tick = () => setNow(new Date());
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, 20_000);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, []);
  const state = joinState(startsAt, durationMin, now);
  if (state.kind === "open") {
    return (
      <a href={meetUrl} target="_blank" rel="noopener noreferrer" className={buttonClass({ size: "sm", variant: "brand" })}>
        {label}
        <span className="sr-only"> (opens in a new tab)</span>
      </a>
    );
  }
  if (state.kind === "ended") return null;
  return (
    <button type="button" className={buttonClass({ size: "sm" })} disabled title="Join opens 10 minutes before class">
      Join opens {timeFmt.format(state.opensAt)}
    </button>
  );
}

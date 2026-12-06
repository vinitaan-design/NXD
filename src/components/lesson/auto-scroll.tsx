"use client";

import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";

const SPEEDS = [10, 16, 24, 34, 46, 60, 78, 100] as const; // pixels per second
const DEFAULT_SPEED = 2;

/**
 * A reading pane that scrolls by itself while the student plays.
 * Play/Pause, speed, back to top and full screen. Scrolling by hand still works.
 */
export function AutoScroll({ label, children, height = "70vh" }: { label: string; children: ReactNode; height?: string }) {
  const paneRef = useRef<HTMLDivElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<number>(DEFAULT_SPEED);
  const [full, setFull] = useState(false);
  const speedId = useId();

  useEffect(() => {
    if (!playing) return;
    const pane = paneRef.current;
    if (!pane) return;
    let last = performance.now();
    let carry = 0;
    let frame = requestAnimationFrame(function step(now) {
      const dt = Math.min(now - last, 100) / 1000;
      last = now;
      carry += (SPEEDS[speed] ?? SPEEDS[DEFAULT_SPEED]) * dt;
      const whole = Math.floor(carry);
      if (whole > 0) {
        pane.scrollTop += whole;
        carry -= whole;
      }
      if (pane.scrollTop + pane.clientHeight >= pane.scrollHeight - 1) {
        setPlaying(false);
        return;
      }
      frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [playing, speed]);

  useEffect(() => {
    const onChange = () => setFull(document.fullscreenElement === wrapRef.current);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  const toggleFull = useCallback(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    if (document.fullscreenElement) void document.exitFullscreen();
    else if (wrap.requestFullscreen) void wrap.requestFullscreen().catch(() => setFull(false));
  }, []);

  const toTop = useCallback(() => {
    setPlaying(false);
    paneRef.current?.scrollTo({ top: 0 });
  }, []);

  return (
    <div ref={wrapRef} className={`autoscroll${full ? " is-full" : ""}`}>
      <div className="autoscroll-bar" role="group" aria-label={`${label} controls`}>
        <button type="button" className="btn btn-sm btn-brand" onClick={() => setPlaying((p) => !p)} aria-pressed={playing}>
          {playing ? "Pause" : "Play scroll"}
        </button>
        <label htmlFor={speedId} className="small">
          Speed
        </label>
        <input
          id={speedId}
          type="range"
          min={0}
          max={SPEEDS.length - 1}
          step={1}
          value={speed}
          onChange={(e) => setSpeed(Number(e.target.value))}
          aria-valuetext={`${speed + 1} of ${SPEEDS.length}`}
        />
        <button type="button" className="btn btn-sm btn-ghost" onClick={toTop}>
          Back to top
        </button>
        <button type="button" className="btn btn-sm btn-ghost" onClick={toggleFull}>
          {full ? "Exit full screen" : "Full screen"}
        </button>
      </div>
      <div
        ref={paneRef}
        className="autoscroll-pane"
        style={full ? undefined : { maxHeight: height }}
        tabIndex={0}
        role="region"
        aria-label={label}
        onContextMenu={(e) => e.preventDefault()}
      >
        {children}
      </div>
    </div>
  );
}

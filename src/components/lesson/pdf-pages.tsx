"use client";

import { useEffect, useRef, useState } from "react";

type State = { kind: "loading" } | { kind: "ready"; pages: number } | { kind: "error" };

/**
 * Draws every page of a PDF into the page itself (no browser PDF viewer, so
 * no download button or new tab). Redraws when the width changes.
 */
export function PdfPages({ url, title }: { url: string; title: string }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<State>({ kind: "loading" });
  const [width, setWidth] = useState(0);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const observer = new ResizeObserver(([entry]) => {
      const next = Math.round(entry?.contentRect.width ?? 0);
      clearTimeout(timer);
      timer = setTimeout(() => setWidth((prev) => (Math.abs(prev - next) > 24 ? next : prev)), 150);
    });
    observer.observe(host);
    return () => {
      observer.disconnect();
      clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    const host = hostRef.current;
    if (!host || width === 0) return;
    let cancelled = false;
    let destroy: (() => Promise<void>) | undefined;

    (async () => {
      try {
        const pdfjs = await import("pdfjs-dist");
        pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
        const task = pdfjs.getDocument({ url });
        destroy = () => task.destroy();
        const doc = await task.promise;
        if (cancelled) return;
        const ratio = Math.min(window.devicePixelRatio || 1, 2);
        const canvases: HTMLCanvasElement[] = [];
        for (let n = 1; n <= doc.numPages; n++) {
          const page = await doc.getPage(n);
          if (cancelled) return;
          const base = page.getViewport({ scale: 1 });
          const viewport = page.getViewport({ scale: (width / base.width) * ratio });
          const canvas = document.createElement("canvas");
          canvas.width = Math.floor(viewport.width);
          canvas.height = Math.floor(viewport.height);
          canvas.style.width = "100%";
          canvas.setAttribute("role", "img");
          canvas.setAttribute("aria-label", `${title}, page ${n} of ${doc.numPages}`);
          await page.render({ canvas, viewport }).promise;
          canvases.push(canvas);
        }
        if (cancelled) return;
        host.replaceChildren(...canvases);
        setState({ kind: "ready", pages: doc.numPages });
      } catch {
        if (!cancelled) setState({ kind: "error" });
      }
    })();

    return () => {
      cancelled = true;
      void destroy?.();
    };
  }, [url, title, width]);

  return (
    <div className="pdf-pages">
      {state.kind === "loading" ? (
        <div className="skeleton" style={{ height: 420 }} aria-label="Loading the sheet music" role="status" />
      ) : null}
      {state.kind === "error" ? (
        <p className="small" role="alert">
          The sheet music didn&apos;t load. Refresh the page to try again.
        </p>
      ) : null}
      <div ref={hostRef} className="pdf-pages-host" />
    </div>
  );
}

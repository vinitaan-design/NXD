import type { ReactNode } from "react";

interface StateProps {
  title: string;
  children?: ReactNode;
  action?: ReactNode;
  icon?: string;
}

/** Empty state: says what will appear here and offers the next step. */
export function EmptyState({ title, children, action, icon = "♪" }: StateProps) {
  return (
    <div className="card state">
      <span className="state-icon" aria-hidden="true">
        {icon}
      </span>
      <h3>{title}</h3>
      {children ? <div className="muted">{children}</div> : null}
      {action}
    </div>
  );
}

/** Error state: plain-language message and a way to retry. */
export function ErrorState({ title = "This didn't load", children, action }: Partial<StateProps>) {
  return (
    <div className="card state state-bad" role="alert">
      <span className="state-icon" aria-hidden="true">
        !
      </span>
      <h3>{title}</h3>
      <div className="muted">{children ?? "Check your connection and try again. If it keeps happening, message us on WhatsApp."}</div>
      {action}
    </div>
  );
}

export function Skeleton({ height = 16, width = "100%" }: { height?: number; width?: number | string }) {
  return <div className="skeleton" style={{ height, width }} aria-hidden="true" />;
}

/** Loading placeholder shaped like a page header plus cards. */
export function PaneSkeleton({ cards = 4 }: { cards?: number }) {
  return (
    <div className="pane" aria-busy="true" aria-live="polite">
      <span className="sr-only">Loading…</span>
      <div className="stack" style={{ gap: 8 }}>
        <Skeleton height={12} width={120} />
        <Skeleton height={30} width={260} />
      </div>
      <div className="grid g4">
        {Array.from({ length: cards }, (_, i) => (
          <div key={i} className="card stack">
            <Skeleton height={28} width="50%" />
            <Skeleton height={12} width="80%" />
          </div>
        ))}
      </div>
      <div className="card stack">
        <Skeleton height={18} width="40%" />
        <Skeleton />
        <Skeleton width="90%" />
      </div>
    </div>
  );
}

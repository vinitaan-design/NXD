import { Skeleton } from "@/components/ui/states";

/** Loading placeholder shaped like a row of cards. */
export function SectionSkeleton({ cards = 3 }: { cards?: number }) {
  return (
    <div className="grid g3" aria-busy="true">
      <span className="sr-only">Loading…</span>
      {Array.from({ length: cards }, (_, i) => (
        <div key={i} className="card stack" aria-hidden="true">
          <Skeleton height={22} width="60%" />
          <Skeleton height={12} />
          <Skeleton height={12} width="85%" />
          <Skeleton height={40} width="50%" />
        </div>
      ))}
    </div>
  );
}

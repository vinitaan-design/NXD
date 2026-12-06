import { PaneSkeleton, Skeleton } from "@/components/ui/states";

export function ShellSkeleton() {
  return (
    <>
      <div className="rail" aria-hidden="true">
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} height={36} />
        ))}
      </div>
      <PaneSkeleton />
    </>
  );
}

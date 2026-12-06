"use client";

import { RouteError } from "@/components/route-error";

export default function Error({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <div className="wrap" style={{ paddingBlock: 28 }}>
      <RouteError error={error} retry={retry} />
    </div>
  );
}

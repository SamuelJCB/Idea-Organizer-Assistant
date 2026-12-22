"use client";

import { IdeasView } from "@/components/ideas-view";
import { useLastDashboard } from "@/lib/snapshot";

/** Shown the moment Ideas opens, from data already loaded. Not editable until the fresh copy arrives. */
export function IdeasPreview() {
  const ideas = useLastDashboard()?.ideas;
  if (!ideas) return <div className="h-64 animate-pulse rounded-xl bg-border/60" />;
  return (
    <div inert>
      <IdeasView ideas={ideas} />
    </div>
  );
}

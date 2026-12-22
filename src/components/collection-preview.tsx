"use client";

import { CollectionView } from "@/components/collection-view";
import { useLastDashboard, useOpeningCollection } from "@/lib/snapshot";

/** Shown the moment a section opens, from data already loaded. Not editable until the fresh copy arrives. */
export function CollectionPreview() {
  const kind = useOpeningCollection();
  const items = useLastDashboard()?.items;
  if (!kind || !items) return <div className="h-64 animate-pulse rounded-xl bg-border/60" />;
  return (
    <div inert>
      <CollectionView kind={kind} items={items.filter((i) => i.collection === kind)} />
    </div>
  );
}

import Link from "next/link";
import { COLLECTION_KEYS, COLLECTIONS } from "@/lib/collections";
import { markOpeningCollection } from "@/lib/snapshot";

/** Books, Piano and Recipes: one bar each, under the to-do list. */
export function CollectionBars() {
  return (
    <nav aria-label="Collections" className="flex shrink-0 flex-col gap-2.5 pt-4">
      {COLLECTION_KEYS.map((key) => (
        <Link
          key={key}
          href={`/${key}`}
          onClick={() => markOpeningCollection(key)}
          className="flex items-center justify-between rounded-2xl bg-shelf px-4 py-3 text-sm font-medium transition-colors hover:bg-shelf-hover"
        >
          {COLLECTIONS[key].name}
          <span aria-hidden className="text-muted">
            ›
          </span>
        </Link>
      ))}
    </nav>
  );
}

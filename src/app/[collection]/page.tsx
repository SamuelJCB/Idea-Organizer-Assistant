import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CollectionPreview } from "@/components/collection-preview";
import { CollectionView } from "@/components/collection-view";
import { isCollection } from "@/lib/collections";
import { getCollection } from "@/lib/data";

export default function CollectionPage({ params }: PageProps<"/[collection]">) {
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-16">
      <nav className="pt-[max(1rem,env(safe-area-inset-top))] pb-3">
        <Link href="/" className="text-sm text-muted transition-colors hover:text-foreground">
          ← All projects
        </Link>
      </nav>
      <Suspense fallback={<CollectionPreview />}>
        <CollectionDetail params={params} />
      </Suspense>
    </main>
  );
}

async function CollectionDetail({ params }: Pick<PageProps<"/[collection]">, "params">) {
  const { collection } = await params;
  if (!isCollection(collection)) notFound();
  const items = await getCollection(collection);
  if (items === null) {
    return (
      <p className="text-sm text-muted">
        This section needs a one-time setup: run the SQL in supabase/migrations/20261222000000_collections.sql in
        Supabase.
      </p>
    );
  }
  return <CollectionView kind={collection} items={items} />;
}

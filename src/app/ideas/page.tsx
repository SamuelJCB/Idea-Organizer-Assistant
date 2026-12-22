import Link from "next/link";
import { Suspense } from "react";
import { IdeasPreview } from "@/components/ideas-preview";
import { IdeasView } from "@/components/ideas-view";
import { getIdeas } from "@/lib/data";

export default function IdeasPage() {
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-16">
      <nav className="pt-[max(1rem,env(safe-area-inset-top))] pb-3">
        <Link href="/" className="text-sm text-muted transition-colors hover:text-foreground">
          ← All projects
        </Link>
      </nav>
      <Suspense fallback={<IdeasPreview />}>
        <IdeasDetail />
      </Suspense>
    </main>
  );
}

async function IdeasDetail() {
  const ideas = await getIdeas();
  if (ideas === null) {
    return (
      <p className="text-sm text-muted">
        Ideas need a one-time setup: run the SQL in supabase/migrations/20261224000000_ideas.sql in Supabase.
      </p>
    );
  }
  return <IdeasView ideas={ideas} />;
}

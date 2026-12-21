import { Suspense } from "react";
import { signOut } from "@/app/actions";
import { Dashboard, LastDashboard } from "@/components/dashboard";
import { SaveDevice } from "@/components/save-device";
import { getDashboard } from "@/lib/data";

export default function Home() {
  return (
    <main className="flex min-h-0 flex-1 flex-col overflow-hidden px-4 lg:px-6">
      <header className="flex items-center justify-between pt-[max(1rem,env(safe-area-inset-top))] pb-4">
        <h1 className="text-lg font-semibold tracking-tight text-muted">Nova</h1>
        <div className="flex items-center gap-4">
          <SaveDevice />
          <form action={signOut}>
            <button type="submit" className="text-sm text-muted hover:text-foreground">
              Sign out
            </button>
          </form>
        </div>
      </header>

      <Suspense fallback={<LastDashboard />}>
        <FreshDashboard />
      </Suspense>
    </main>
  );
}

async function FreshDashboard() {
  return <Dashboard data={await getDashboard()} />;
}

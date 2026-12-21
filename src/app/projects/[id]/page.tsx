import Link from "next/link";
import { Suspense } from "react";
import { ProjectPreview, RememberProject } from "@/components/project-preview";
import { ProjectView } from "@/components/project-view";
import { getProjectWithLogs } from "@/lib/data";

export default function ProjectPage({ params }: PageProps<"/projects/[id]">) {
  return (
    <main className="mx-auto w-full max-w-2xl flex-1 md:max-w-6xl px-4 pb-16">
      <nav className="pt-[max(1rem,env(safe-area-inset-top))] pb-3">
        <Link href="/" className="text-sm text-muted transition-colors hover:text-foreground">
          ← All projects
        </Link>
      </nav>
      <Suspense fallback={<ProjectPreview />}>
        <ProjectDetail params={params} />
      </Suspense>
    </main>
  );
}

async function ProjectDetail({ params }: Pick<PageProps<"/projects/[id]">, "params">) {
  const { id } = await params;
  const { project, logs, now } = await getProjectWithLogs(id);
  return (
    <>
      <RememberProject project={project} />
      <ProjectView project={project} logs={logs} now={now} />
    </>
  );
}

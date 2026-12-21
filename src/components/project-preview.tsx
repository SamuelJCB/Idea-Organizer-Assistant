"use client";

import { useEffect } from "react";
import { ProjectView } from "@/components/project-view";
import { rememberProject, useLastDashboard, useOpeningProject } from "@/lib/snapshot";
import type { Project } from "@/lib/types";

/** Shown the moment a project is opened. Not editable until the fresh copy arrives. */
export function ProjectPreview() {
  const project = useOpeningProject();
  const now = useLastDashboard()?.now;
  if (!project || !now) return <div className="h-64 animate-pulse rounded-xl bg-border/60" />;
  return (
    <div inert>
      <ProjectView project={project} logs={null} now={now} />
    </div>
  );
}

/** Keeps edits made here visible the moment you go back to the board. */
export function RememberProject({ project }: { project: Project }) {
  useEffect(() => rememberProject(project), [project]);
  return null;
}

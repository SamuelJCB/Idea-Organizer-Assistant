"use client";

import { useTransition } from "react";
import { deleteProject } from "@/app/actions";
import { forgetProject } from "@/lib/snapshot";

export function DeleteProject({ projectId, title }: { projectId: string; title: string }) {
  const [pending, startTransition] = useTransition();

  function onClick() {
    if (!confirm(`Delete "${title}" and its whole log? To keep a record, set it to Killed instead.`)) {
      return;
    }
    forgetProject(projectId);
    startTransition(() => deleteProject(projectId));
  }

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={pending}
      className="text-sm text-red-600 disabled:opacity-50"
    >
      {pending ? "Deleting…" : "Delete project"}
    </button>
  );
}

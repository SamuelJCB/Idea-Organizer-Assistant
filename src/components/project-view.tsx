"use client";

import { useId } from "react";
import { DeleteProject } from "@/components/delete-project";
import { LocalTime } from "@/components/local-time";
import { LogForm } from "@/components/log-form";
import { ProjectForm } from "@/components/project-form";
import { StatusPicker } from "@/components/status-picker";
import { When } from "@/components/when";
import { ageLabel, durationLabel, isStale, STATUS_WORDS, statusSince } from "@/lib/time";
import type { Project, ProjectLog } from "@/lib/types";

/** A project's page. `logs` is null while they are still loading. */
export function ProjectView({ project, logs, now }: { project: Project; logs: ProjectLog[] | null; now: number }) {
  const stale = isStale(project, now);
  const formId = useId();
  const thoughtsId = useId();

  return (
    <div className="flex flex-col gap-8 md:flex-row">
      {/* On phones this wrapper disappears, so Thoughts can sit between the details and the log. */}
      <div className="contents md:flex md:min-w-0 md:flex-1 md:flex-col md:gap-8">
        <section className="flex flex-col gap-3">
          <h1 className="text-xl font-semibold leading-snug tracking-tight">{project.title}</h1>
          <p className="text-xs text-muted">
            {/* Finished projects show the date; the rest show how long they've been in their status. */}
            {project.status === "done" || project.status === "killed" ? (
              <>
                {STATUS_WORDS[project.status]} <When iso={statusSince(project)} />
              </>
            ) : (
              <>
                {STATUS_WORDS[project.status]} for {durationLabel(statusSince(project), now)}
              </>
            )}
            {" · "}Added <When iso={project.created_at} />
            {" · "}
            <span className={stale ? "font-medium text-amber-700" : ""}>
              {stale && "⚠ "}Last touched {ageLabel(project.last_touched, now)}
            </span>
          </p>
          <StatusPicker projectId={project.id} status={project.status} />
        </section>

        <section>
          <ProjectForm project={project} formId={formId} />
        </section>

        <section className="order-1 flex flex-col gap-3">
          <h2 className="text-sm font-semibold uppercase tracking-wide">
            Log {logs && <span className="font-normal text-muted">{logs.length}</span>}
          </h2>
          <LogForm projectId={project.id} />
          {logs && logs.length > 0 && (
            <ol className="flex flex-col divide-y divide-border rounded-xl border border-border bg-surface">
              {logs.map((log) => (
                <li key={log.id} className="p-3">
                  <p className="text-xs text-muted">
                    <LocalTime iso={log.created_at} />
                  </p>
                  <p className="mt-1 text-sm whitespace-pre-wrap">{log.body}</p>
                </li>
              ))}
            </ol>
          )}
        </section>

        <section className="order-2 border-t border-border pt-4">
          <DeleteProject projectId={project.id} title={project.title} />
        </section>
      </div>

      <aside className="flex h-80 flex-col gap-1.5 md:sticky md:top-6 md:h-[calc(100dvh-6rem)] md:w-1/3">
        <label htmlFor={thoughtsId} className="text-sm font-medium">
          Thoughts
        </label>
        {/* Saved in the project's "notes" column, by the same Save button as the other fields. */}
        <textarea
          id={thoughtsId}
          form={formId}
          name="notes"
          defaultValue={project.notes ?? ""}
          className="input flex-1 resize-none"
        />
      </aside>
    </div>
  );
}

"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { addTransitionType, startTransition, useEffect, useOptimistic, useState, type ReactNode } from "react";
import { createProject } from "@/app/actions";
import { AddProject } from "@/components/add-project";
import { CollectionBars } from "@/components/collection-bars";
import { DashboardShell } from "@/components/dashboard-shell";
import { ProjectBoard } from "@/components/project-board";
import { TodoPanel } from "@/components/todo-panel";
import { When } from "@/components/when";
import { markOpening, rememberDashboard, useLastDashboard } from "@/lib/snapshot";
import { isStale, STATUS_WORDS, statusSince } from "@/lib/time";
import { PENDING_PREFIX, type DashboardData, type Project } from "@/lib/types";

type View = "live" | "done" | "bin";

const EMPTY: Record<View, string> = {
  live: "No live projects yet. Tap + below to add one.",
  done: "No completed projects yet.",
  bin: "Nothing parked or thrown away.",
};

/** Shown the moment you return to the board, while the fresh data loads. */
export function LastDashboard() {
  const last = useLastDashboard();
  return last ? <Dashboard data={last} /> : <Skeleton />;
}

/** The board, lists and to-dos. Everything is already loaded, so switching views is instant. */
export function Dashboard({ data }: { data: DashboardData }) {
  const { archived, todos, order, now } = data;
  const router = useRouter();
  const param = useSearchParams().get("view");
  const view: View = param === "done" || param === "bin" ? param : "live";
  const [live, showNew] = useOptimistic(data.live, (current, added: Project) => [...current, added]);
  const [focus, setFocus] = useState(false);

  /** Turns focus mode on or off, with the to-do list gliding to or from the middle. */
  function changeFocus(next: boolean) {
    startTransition(() => {
      addTransitionType("todo-focus");
      setFocus(next);
    });
  }

  // Escape leaves focus mode.
  useEffect(() => {
    if (!focus) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      startTransition(() => {
        addTransitionType("todo-focus");
        setFocus(false);
      });
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [focus]);

  useEffect(() => rememberDashboard(data), [data]);

  // Every project shares one page outline, so fetching it once readies them all.
  const anyId = data.live[0]?.id ?? archived[0]?.id;
  useEffect(() => {
    if (anyId) router.prefetch(`/projects/${anyId}`);
  }, [router, anyId]);

  function add(formData: FormData) {
    const title = String(formData.get("title") ?? "").trim();
    if (!title) return;
    startTransition(async () => {
      const created = new Date().toISOString();
      showNew({
        id: `${PENDING_PREFIX}${crypto.randomUUID()}`,
        user_id: "",
        created_at: created,
        title,
        domain: null,
        status: "raw",
        next_action: null,
        notes: null,
        last_touched: created,
        status_changed_at: created,
      });
      await createProject(formData);
    });
  }

  const projects =
    view === "live"
      ? live
      : view === "done"
        ? archived.filter((p) => p.status === "done")
        : archived.filter((p) => p.status !== "done");
  const staleIds = live.filter((p) => isStale(p, now)).map((p) => p.id);
  const staleCount = staleIds.length;

  return (
    <DashboardShell
      openTodos={todos.filter((t) => !t.done).length}
      focus={focus}
      onExitFocus={() => changeFocus(false)}
      todos={
        <>
          <TodoPanel todos={todos} focus={focus} onToggleFocus={() => changeFocus(!focus)} />
          {!focus && <CollectionBars />}
        </>
      }
      grid={
        projects.length === 0 ? (
          <div className="flex flex-1 items-center justify-center rounded-2xl border border-dashed border-stone-300 p-6 text-center text-sm text-muted">
            {EMPTY[view]}
          </div>
        ) : view === "live" ? (
          <div className="min-h-0 flex-1">
            <ProjectBoard projects={projects} order={order} staleIds={staleIds} now={now} />
          </div>
        ) : (
          <ul className="min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain">
            {projects.map((p) => (
              <li key={p.id}>
                <Link
                  href={`/projects/${p.id}`}
                  onClick={() => markOpening(p.id)}
                  className="flex items-baseline justify-between gap-4 rounded-2xl bg-surface px-4 py-3 text-sm font-medium shadow-sm ring-1 ring-black/5 transition hover:ring-black/15"
                >
                  <span className="min-w-0 break-words">{p.title}</span>
                  <span className="shrink-0 text-xs font-normal text-muted">
                    {STATUS_WORDS[p.status]} <When iso={statusSince(p)} />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )
      }
      bar={
        <>
          <ViewLink href="/" active={view === "live"} label="Live">
            Live
          </ViewLink>
          <ViewLink href="/?view=done" active={view === "done"} label="Completed projects">
            <Icon d="M8.5 12.5l2.5 2.5 4.5-5M7 4h10a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3z" />
          </ViewLink>
          <ViewLink href="/?view=bin" active={view === "bin"} label="Parked and thrown-away projects">
            <Icon d="M4 7h16M10 11v6M14 11v6M5.5 7l1 12a2 2 0 0 0 2 1.8h7a2 2 0 0 0 2-1.8l1-12M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
          </ViewLink>
          <AddProject onAdd={add} />
          {view === "live" && staleCount > 0 && (
            <span className="hidden text-xs text-amber-600 sm:inline">
              {staleCount} untouched 14+ days
            </span>
          )}
        </>
      }
    />
  );
}

function ViewLink({
  href,
  active,
  label,
  children,
}: {
  href: string;
  active: boolean;
  label: string;
  children: ReactNode;
}) {
  return (
    <a
      href={href}
      onClick={(event) => {
        // Let the browser handle "open in new tab".
        if (event.metaKey || event.ctrlKey || event.shiftKey) return;
        event.preventDefault();
        if (!active) window.history.pushState(null, "", href);
      }}
      aria-current={active ? "page" : undefined}
      aria-label={label}
      title={label}
      className={`flex shrink-0 items-center ${active ? "font-medium text-foreground" : "text-muted hover:text-foreground"}`}
    >
      {children}
    </a>
  );
}

function Icon({ d }: { d: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className="size-[18px]"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d={d} />
    </svg>
  );
}

function Skeleton() {
  return (
    <div className="flex min-h-0 flex-1 gap-5 pb-12" aria-hidden>
      <div className="flex-1 animate-pulse rounded-2xl bg-stone-200/60" />
      <div className="hidden w-80 animate-pulse rounded-2xl bg-stone-200/60 lg:block xl:w-96" />
    </div>
  );
}

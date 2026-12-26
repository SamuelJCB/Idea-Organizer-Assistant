"use client";

import { useOptimistic, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { addTodo, deleteTodo, setTodoDone } from "@/app/actions";
import { When } from "@/components/when";
import type { Todo } from "@/lib/types";

/** How many finished to-dos "Past" shows. Older ones stay saved. */
const RECENT_DONE = 20;

type Change =
  | { type: "add"; todo: Todo }
  | { type: "toggle"; id: string; doneAt: string | null }
  | { type: "delete"; id: string };

function apply(todos: Todo[], change: Change): Todo[] {
  switch (change.type) {
    case "add":
      return [...todos, change.todo];
    case "toggle":
      return todos.map((t) =>
        t.id === change.id ? { ...t, done: change.doneAt !== null, done_at: change.doneAt } : t,
      );
    case "delete":
      return todos.filter((t) => t.id !== change.id);
  }
}

/** Open items, soonest due first, undated last. */
function openTodos(todos: Todo[]): Todo[] {
  return todos.filter((t) => !t.done).sort((a, b) => {
    if (a.due_date !== b.due_date) {
      if (!a.due_date) return 1;
      if (!b.due_date) return -1;
      return a.due_date < b.due_date ? -1 : 1;
    }
    return a.created_at < b.created_at ? -1 : 1;
  });
}

/**
 * Finished items, newest first. With no search, only the most recent few;
 * with a search, every finished item whose text contains it.
 */
function pastTodos(todos: Todo[], search: string): Todo[] {
  const words = search.trim().toLowerCase();
  const done = todos.filter((t) => t.done).sort((a, b) => (b.done_at ?? "").localeCompare(a.done_at ?? ""));
  if (!words) return done.slice(0, RECENT_DONE);
  return done.filter((t) => t.body.toLowerCase().includes(words));
}

/** Today's date in the viewer's own time zone, as "YYYY-MM-DD". */
function localToday(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
const noSubscribe = () => () => {};

/**
 * Reads today's date in the browser only. The server runs in a different time
 * zone, so it renders no due labels and the browser fills them in.
 */
function useToday(): string | null {
  return useSyncExternalStore(noSubscribe, localToday, () => null);
}

function parseDay(day: string): Date {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y, m - 1, d);
}

/** "Today", "Tomorrow", "Fri", "Nov 14", or "Overdue". */
function dueLabel(due: string, today: string): { text: string; tone: string } {
  const dueDate = parseDay(due);
  const days = Math.round((dueDate.getTime() - parseDay(today).getTime()) / 86_400_000);

  if (days < 0) return { text: "Overdue", tone: "text-red-800 font-medium" };
  if (days === 0) return { text: "Today", tone: "text-amber-800 font-medium" };
  if (days === 1) return { text: "Tomorrow", tone: "text-foreground" };
  if (days < 7) {
    return { text: dueDate.toLocaleDateString(undefined, { weekday: "short" }), tone: "text-muted" };
  }
  return {
    text: dueDate.toLocaleDateString(undefined, { month: "short", day: "numeric" }),
    tone: "text-muted",
  };
}

export function TodoPanel({
  todos,
  focus = false,
  onToggleFocus,
}: {
  todos: Todo[];
  /** Focus mode: only this list is on screen, and Past is hidden. */
  focus?: boolean;
  onToggleFocus?: () => void;
}) {
  const [shown, change] = useOptimistic(todos, apply);
  const today = useToday();
  const [, startTransition] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);
  const [showDone, setShowDone] = useState(false);
  const [search, setSearch] = useState("");
  const open = openTodos(shown);
  const done = pastTodos(shown, search);
  const hasPast = shown.some((t) => t.done);
  const visible = showDone ? done : open;

  function add(formData: FormData) {
    const body = String(formData.get("body") ?? "").trim();
    if (!body) return;
    const due = String(formData.get("due_date") ?? "");
    formRef.current?.reset();
    setShowDone(false);
    startTransition(async () => {
      change({
        type: "add",
        todo: {
          id: `pending-${crypto.randomUUID()}`,
          user_id: "",
          created_at: new Date().toISOString(),
          body,
          due_date: due || null,
          done: false,
          done_at: null,
        },
      });
      await addTodo(formData);
    });
  }

  function run(c: Change, action: () => Promise<void>) {
    startTransition(async () => {
      change(c);
      await action();
    });
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-baseline justify-between px-1 pt-1">
        <h2 className="font-semibold tracking-tight">
          {showDone ? (
            "Past"
          ) : (
            // Clicking the title switches focus mode on or off.
            <button
              type="button"
              onClick={onToggleFocus}
              aria-pressed={focus}
              title={focus ? "Show everything again" : "Focus on your to-dos"}
              className="rounded-md transition-colors hover:text-stone-500"
            >
              To do
            </button>
          )}
        </h2>
        <div className="flex items-baseline gap-3">
          {!showDone && <span className="text-xs text-muted">{open.length}</span>}
          {!focus && (showDone || hasPast) && (
            <button
              type="button"
              onClick={() => {
                setShowDone(!showDone);
                setSearch("");
              }}
              aria-pressed={showDone}
              className="text-xs text-muted transition-colors hover:text-foreground"
            >
              {showDone ? "To do" : "Past"}
            </button>
          )}
        </div>
      </div>

      {/* Past gets a search box instead of the add box. */}
      {showDone ? (
        <div className="pt-3 pb-2.5">
          <label htmlFor="todo-search" className="sr-only">
            Search past to-dos
          </label>
          <input
            id="todo-search"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            autoComplete="off"
            enterKeyHint="search"
            placeholder="Search past to-dos…"
            className="w-full rounded-2xl bg-surface px-4 py-3 text-sm text-foreground placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-accent/20"
          />
        </div>
      ) : (
        // The date row only appears while typing a to-do, to keep the panel clean.
        <form ref={formRef} action={add} className="group flex flex-col gap-2 pt-3 pb-2.5">
          <label htmlFor="todo-body" className="sr-only">
            New to-do
          </label>
          <input
            id="todo-body"
            name="body"
            required
            maxLength={500}
            autoComplete="off"
            enterKeyHint="done"
            placeholder="Add a to-do…"
            className="w-full rounded-2xl bg-surface px-4 py-3 text-sm text-foreground placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-accent/20"
          />
          <div className="hidden items-center gap-2 group-focus-within:flex">
            <label htmlFor="todo-due" className="text-xs text-muted">
              Due
            </label>
            <input
              id="todo-due"
              name="due_date"
              type="date"
              className="min-w-0 flex-1 rounded-lg bg-surface px-2 py-1 text-xs text-foreground"
            />
            <button
              type="submit"
              className="rounded-lg bg-accent px-3 py-1 text-xs font-medium text-accent-foreground"
            >
              Add
            </button>
          </div>
        </form>
      )}

      <ul className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto overscroll-contain">
        {visible.length === 0 && (
          <li className="px-4 py-6 text-center text-sm text-muted">
            {showDone ? (search.trim() ? "No past to-dos match." : "Nothing completed yet.") : "Nothing to do. Nice."}
          </li>
        )}
        {visible.map((todo) => {
          const due = todo.due_date && !todo.done && today ? dueLabel(todo.due_date, today) : null;
          const pending = todo.id.startsWith("pending-");
          return (
            <li key={todo.id} className="group flex shrink-0 items-start gap-3 rounded-2xl bg-surface px-4 py-3">
              <button
                type="button"
                role="checkbox"
                aria-checked={todo.done}
                aria-label={`Mark "${todo.body}" ${todo.done ? "not done" : "done"}`}
                disabled={pending}
                onClick={() =>
                  run({ type: "toggle", id: todo.id, doneAt: todo.done ? null : new Date().toISOString() }, () =>
                    setTodoDone(todo.id, !todo.done),
                  )
                }
                className={`mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border-2 text-xs ${
                  todo.done
                    ? "border-emerald-500 bg-emerald-500 text-white"
                    : "border-stone-300"
                }`}
              >
                {todo.done && "✓"}
              </button>
              <div className="min-w-0 flex-1">
                <p className={`text-sm leading-snug break-words ${todo.done ? "text-muted" : ""}`}>
                  {todo.body}
                </p>
                <p className="mt-0.5 text-xs text-muted">
                  {due && (
                    <>
                      <span className={due.tone}>{due.text}</span>
                      {" · "}
                    </>
                  )}
                  {todo.done && todo.done_at ? (
                    <>
                      Done <When iso={todo.done_at} />
                    </>
                  ) : (
                    <>
                      Added <When iso={todo.created_at} />
                    </>
                  )}
                </p>
              </div>
              <button
                type="button"
                aria-label={`Delete "${todo.body}"`}
                disabled={pending}
                onClick={() => run({ type: "delete", id: todo.id }, () => deleteTodo(todo.id))}
                className="shrink-0 px-1 text-lg leading-none text-muted opacity-60 hover:opacity-100 lg:opacity-0 lg:group-hover:opacity-100 lg:focus:opacity-100"
              >
                ×
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

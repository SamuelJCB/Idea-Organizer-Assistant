"use client";

import { useId, useOptimistic, useRef, useState, useTransition } from "react";
import { addIdea, deleteIdea, ideaToProject, updateIdea } from "@/app/actions";
import { When } from "@/components/when";
import { PENDING_PREFIX, type Idea } from "@/lib/types";

type Change =
  | { type: "add"; idea: Idea }
  | { type: "edit"; id: string; body: string }
  | { type: "done"; id: string; doneAt: string | null }
  | { type: "delete"; id: string };

function apply(ideas: Idea[], change: Change): Idea[] {
  switch (change.type) {
    case "add":
      return [change.idea, ...ideas];
    case "edit":
      return ideas.map((i) => (i.id === change.id ? { ...i, body: change.body } : i));
    case "done":
      return ideas.map((i) => (i.id === change.id ? { ...i, done_at: change.doneAt } : i));
    case "delete":
      return ideas.filter((i) => i.id !== change.id);
  }
}

/** Web addresses in an idea become clickable links. */
const LINK_RE = /(https?:\/\/[^\s]+)/g;

function WithLinks({ text }: { text: string }) {
  return (
    <>
      {text.split(LINK_RE).map((part, i) =>
        // split() with a (group) puts each matched address at an odd position.
        i % 2 === 1 ? (
          <a
            key={i}
            href={part}
            target="_blank"
            rel="noreferrer"
            onClick={(e) => e.stopPropagation()}
            className="break-all text-foreground underline decoration-stone-300 underline-offset-2 hover:decoration-stone-500"
          >
            {part}
          </a>
        ) : (
          part
        ),
      )}
    </>
  );
}

/** The Ideas page: write a thought down fast, find it again later. */
export function IdeasView({ ideas }: { ideas: Idea[] }) {
  const [shown, change] = useOptimistic(ideas, apply);
  const [, startTransition] = useTransition();
  const [showDone, setShowDone] = useState(false);
  const [search, setSearch] = useState("");
  const formRef = useRef<HTMLFormElement>(null);
  const inputId = useId();
  const searchId = useId();

  const open = shown.filter((i) => !i.done_at);
  const done = shown
    .filter((i) => i.done_at)
    .sort((a, b) => (b.done_at ?? "").localeCompare(a.done_at ?? ""));
  const words = search.trim().toLowerCase();
  const visible = (showDone ? done : open).filter((i) => !words || i.body.toLowerCase().includes(words));

  function add(formData: FormData) {
    const body = String(formData.get("body") ?? "").trim();
    if (!body) return;
    formRef.current?.reset();
    setShowDone(false);
    setSearch("");
    startTransition(async () => {
      change({
        type: "add",
        idea: {
          id: `${PENDING_PREFIX}${crypto.randomUUID()}`,
          user_id: "",
          created_at: new Date().toISOString(),
          body,
          done_at: null,
        },
      });
      await addIdea(formData);
    });
  }

  function run(c: Change, action: () => Promise<void>) {
    startTransition(async () => {
      change(c);
      await action();
    });
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-baseline justify-between px-1">
        <h1 className="text-xl font-semibold tracking-tight">Ideas</h1>
        <div className="flex items-baseline gap-1 text-xs">
          {/* Two piles: still open, and already looked into. */}
          {[
            { label: "Open", count: open.length, on: !showDone },
            { label: "Looked into", count: done.length, on: showDone },
          ].map((tab) => (
            <button
              key={tab.label}
              type="button"
              aria-pressed={tab.on}
              onClick={() => {
                setShowDone(tab.label !== "Open");
                setSearch("");
              }}
              className={`rounded-full px-3 py-1 transition-colors ${
                tab.on ? "bg-surface font-medium text-foreground shadow-sm" : "text-muted hover:text-foreground"
              }`}
            >
              {tab.label} <span className="text-muted">{tab.count}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Writing a new idea. Enter saves; Shift+Enter starts a new line. */}
      <form ref={formRef} action={add} className="group flex flex-col gap-2">
        <label htmlFor={inputId} className="sr-only">
          New idea
        </label>
        <textarea
          id={inputId}
          name="body"
          required
          rows={2}
          maxLength={20_000}
          placeholder="Jot down a thought, a question, something to look up…"
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              e.currentTarget.form?.requestSubmit();
            }
          }}
          className="field-sizing-content min-h-20 w-full resize-none rounded-2xl bg-surface px-4 py-3 text-sm leading-relaxed text-foreground shadow-sm ring-1 ring-black/5 placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-accent/20"
        />
        <div className="hidden items-center justify-end gap-3 group-focus-within:flex">
          <span className="text-xs text-muted">Enter to save · Shift+Enter for a new line</span>
          <button type="submit" className="rounded-lg bg-accent px-3 py-1 text-xs font-medium text-accent-foreground">
            Save
          </button>
        </div>
      </form>

      <div>
        <label htmlFor={searchId} className="sr-only">
          Search ideas
        </label>
        <input
          id={searchId}
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          autoComplete="off"
          enterKeyHint="search"
          placeholder={showDone ? "Search ideas you've looked into…" : "Search ideas…"}
          className="w-full rounded-xl bg-transparent px-4 py-2 text-sm text-foreground ring-1 ring-border placeholder:text-muted focus:bg-surface focus:outline-none focus:ring-2 focus:ring-accent/20"
        />
      </div>

      {visible.length === 0 ? (
        <p className="px-4 py-10 text-center text-sm text-muted">
          {words
            ? "No ideas match."
            : showDone
              ? "Ideas you mark as looked into end up here."
              : "Nothing here yet. Write down the next thing that crosses your mind."}
        </p>
      ) : (
        // Cards flow down in columns, so short and long ideas pack together without gaps.
        <ul className="columns-1 gap-3 sm:columns-2 lg:columns-3">
          {visible.map((idea) => (
            <IdeaCard
              key={idea.id}
              idea={idea}
              onEdit={(body) => run({ type: "edit", id: idea.id, body }, () => updateIdea(idea.id, { body }))}
              onToggleDone={() =>
                run({ type: "done", id: idea.id, doneAt: idea.done_at ? null : new Date().toISOString() }, () =>
                  updateIdea(idea.id, { done: !idea.done_at }),
                )
              }
              onDelete={() => run({ type: "delete", id: idea.id }, () => deleteIdea(idea.id))}
              onMakeProject={() => run({ type: "delete", id: idea.id }, () => ideaToProject(idea.id))}
            />
          ))}
        </ul>
      )}
    </div>
  );
}

function IdeaCard({
  idea,
  onEdit,
  onToggleDone,
  onDelete,
  onMakeProject,
}: {
  idea: Idea;
  onEdit: (body: string) => void;
  onToggleDone: () => void;
  onDelete: () => void;
  onMakeProject: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const pending = idea.id.startsWith(PENDING_PREFIX);

  function finishEditing(value: string) {
    setEditing(false);
    const body = value.trim();
    if (body && body !== idea.body) onEdit(body);
  }

  // Small text buttons along the bottom: always visible on touch screens, on hover with a mouse.
  const action =
    "rounded-md px-1.5 py-0.5 text-xs text-muted transition hover:bg-background hover:text-foreground disabled:opacity-40";

  return (
    <li className="group mb-3 break-inside-avoid rounded-2xl bg-surface px-4 pt-3 pb-2 shadow-sm ring-1 ring-black/5">
      {editing ? (
        <textarea
          aria-label="Edit idea"
          defaultValue={idea.body}
          autoFocus
          onBlur={(e) => finishEditing(e.currentTarget.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") setEditing(false);
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              e.currentTarget.blur();
            }
          }}
          className="field-sizing-content w-full resize-none rounded-lg bg-background px-2 py-1 text-sm leading-relaxed focus:outline-none"
        />
      ) : (
        <p
          role="button"
          tabIndex={pending ? -1 : 0}
          title="Click to edit"
          onClick={() => !pending && setEditing(true)}
          onKeyDown={(e) => e.key === "Enter" && !pending && setEditing(true)}
          className={`cursor-text text-sm leading-relaxed break-words whitespace-pre-wrap ${
            idea.done_at ? "text-muted" : ""
          }`}
        >
          <WithLinks text={idea.body} />
        </p>
      )}
      <div className="mt-2 flex items-center justify-between gap-2">
        <span className="text-xs text-muted">
          {idea.done_at ? (
            <>
              Looked into <When iso={idea.done_at} />
            </>
          ) : (
            <When iso={idea.created_at} />
          )}
        </span>
        <div className="flex items-center gap-0.5 lg:opacity-0 lg:group-focus-within:opacity-100 lg:group-hover:opacity-100">
          <button type="button" disabled={pending} onClick={onToggleDone} className={action}>
            {idea.done_at ? "Reopen" : "✓ Looked into"}
          </button>
          {!idea.done_at && (
            <button type="button" disabled={pending} onClick={onMakeProject} className={action}>
              → Project
            </button>
          )}
          <button
            type="button"
            aria-label="Delete idea"
            disabled={pending}
            onClick={onDelete}
            className={`${action} text-base leading-none`}
          >
            ×
          </button>
        </div>
      </div>
    </li>
  );
}

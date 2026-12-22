"use client";

import { startTransition, useOptimistic, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { addItem, deleteItem, updateItem } from "@/app/actions";
import { COLLECTIONS, isList, LIST_KEYS, type CollectionItem, type CollectionKey, type ListKey } from "@/lib/collections";
import { When } from "@/components/when";
import { PENDING_PREFIX } from "@/lib/types";

/** A mouse drag starts after moving this far, in pixels. */
const DRAG_START_PX = 6;
/** On a touch screen, hold this long before dragging, so a normal swipe still scrolls. */
const HOLD_MS = 250;
/** Moving further than this before the hold ends counts as scrolling. */
const HOLD_SLOP_PX = 8;

type Changes = { title?: string; note?: string | null; list?: ListKey; list_changed_at?: string };
type Change =
  | { type: "add"; item: CollectionItem }
  | { type: "update"; id: string; changes: Changes }
  | { type: "delete"; id: string };

function apply(items: CollectionItem[], change: Change): CollectionItem[] {
  switch (change.type) {
    case "add":
      return [...items, change.item];
    case "update":
      return items.map((i) => (i.id === change.id ? { ...i, ...change.changes } : i));
    case "delete":
      return items.filter((i) => i.id !== change.id);
  }
}

type Run = (change: Change, save: () => Promise<void>) => void;
/** What is being dragged, where the pointer is, and which column it is over. */
type Drag = { id: string; title: string; x: number; y: number; over: ListKey | null };
type Press = (event: ReactPointerEvent, item: CollectionItem) => void;

/** The column under a point on the screen, if any. */
function listAt(x: number, y: number): ListKey | null {
  const value = document.elementFromPoint(x, y)?.closest("[data-list]")?.getAttribute("data-list");
  return isList(value) ? value : null;
}

/** One collection's page: three lists side by side, each one stacked on phones. */
export function CollectionView({ kind, items }: { kind: CollectionKey; items: CollectionItem[] }) {
  const [shown, change] = useOptimistic(items, apply);
  const [drag, setDrag] = useState<Drag | null>(null);
  // A drag ends with a click on the entry; this stops that click from opening the editor.
  const justDragged = useRef(false);

  // Show the change at once, then save it in the background.
  const run: Run = (c, save) => {
    startTransition(async () => {
      change(c);
      await save();
    });
  };

  const press: Press = (event, item) => {
    if (event.button !== 0 || item.id.startsWith(PENDING_PREFIX)) return;
    justDragged.current = false;
    const pointerId = event.pointerId;
    const touch = event.pointerType !== "mouse";
    const startX = event.clientX;
    const startY = event.clientY;
    let active = false;

    const begin = (x: number, y: number) => {
      active = true;
      setDrag({ id: item.id, title: item.title, x, y, over: listAt(x, y) });
    };
    const hold = touch ? setTimeout(() => begin(startX, startY), HOLD_MS) : undefined;

    const onMove = (e: PointerEvent) => {
      if (e.pointerId !== pointerId) return;
      if (!active) {
        const moved = Math.hypot(e.clientX - startX, e.clientY - startY);
        // A finger that moves before the hold ends is scrolling, not dragging.
        if (touch) {
          if (moved > HOLD_SLOP_PX) stop();
          return;
        }
        if (moved < DRAG_START_PX) return;
        begin(e.clientX, e.clientY);
      }
      setDrag((d) => d && { ...d, x: e.clientX, y: e.clientY, over: listAt(e.clientX, e.clientY) });
    };

    const onUp = (e: PointerEvent) => {
      if (e.pointerId !== pointerId) return;
      const target = active ? listAt(e.clientX, e.clientY) : null;
      const dragged = active;
      stop();
      if (!dragged) return;
      justDragged.current = true;
      if (target && target !== item.list) {
        const changes = { list: target, list_changed_at: new Date().toISOString() };
        run({ type: "update", id: item.id, changes }, () => updateItem(item.id, { list: target }));
      }
    };

    // While dragging with a finger, the page must not scroll along with it.
    const onTouchMove = (e: TouchEvent) => {
      if (active) e.preventDefault();
    };

    function stop() {
      clearTimeout(hold);
      active = false;
      setDrag(null);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", stop);
      document.removeEventListener("touchmove", onTouchMove);
    }

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", stop);
    document.addEventListener("touchmove", onTouchMove, { passive: false });
  };

  const consumeDragClick = () => {
    const was = justDragged.current;
    justDragged.current = false;
    return was;
  };

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-xl font-semibold tracking-tight">{COLLECTIONS[kind].name}</h1>
      <div className="grid gap-6 md:grid-cols-3">
        {LIST_KEYS.map((list) => (
          <ListColumn
            key={list}
            kind={kind}
            list={list}
            items={shown.filter((i) => i.list === list)}
            run={run}
            press={press}
            draggingId={drag?.id ?? null}
            highlighted={drag?.over === list}
            consumeDragClick={consumeDragClick}
          />
        ))}
      </div>

      {/* The entry being dragged follows the pointer. */}
      {drag && (
        <div
          className="pointer-events-none fixed z-50 max-w-64 -translate-x-1/2 -translate-y-1/2 rounded-2xl bg-surface px-4 py-3 text-sm shadow-lg"
          style={{ left: drag.x, top: drag.y }}
        >
          {drag.title}
        </div>
      )}
    </div>
  );
}

function ListColumn({
  kind,
  list,
  items,
  run,
  press,
  draggingId,
  highlighted,
  consumeDragClick,
}: {
  kind: CollectionKey;
  list: ListKey;
  items: CollectionItem[];
  run: Run;
  press: Press;
  draggingId: string | null;
  highlighted: boolean;
  consumeDragClick: () => boolean;
}) {
  const formRef = useRef<HTMLFormElement>(null);

  function add(formData: FormData) {
    const title = String(formData.get("title") ?? "").trim();
    if (!title) return;
    formRef.current?.reset();
    const item: CollectionItem = {
      id: `${PENDING_PREFIX}${crypto.randomUUID()}`,
      user_id: "",
      created_at: new Date().toISOString(),
      collection: kind,
      list,
      title,
      note: null,
      list_changed_at: new Date().toISOString(),
    };
    run({ type: "add", item }, () => addItem(kind, list, formData));
  }

  return (
    // data-list marks this column as a place to drop entries.
    <section
      data-list={list}
      className={`-m-2 flex flex-col gap-2.5 rounded-3xl p-2 transition-colors md:min-h-64 ${highlighted ? "bg-[var(--board-target)] ring-2 ring-[var(--board-held-line)]/40" : ""}`}
    >
      <h2 className="flex items-baseline justify-between px-1 font-semibold tracking-tight">
        {COLLECTIONS[kind].lists[list]}
        <span className="text-xs font-normal text-muted">{items.length}</span>
      </h2>
      <form ref={formRef} action={add}>
        <input
          name="title"
          required
          maxLength={200}
          autoComplete="off"
          aria-label={`Add to ${COLLECTIONS[kind].lists[list]}`}
          placeholder={`Add a ${COLLECTIONS[kind].thing}…`}
          className="w-full rounded-2xl bg-surface px-4 py-3 text-sm text-foreground placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-accent/20"
        />
      </form>
      <ul className="flex flex-col gap-2.5">
        {items.map((item) => (
          <ItemRow
            key={item.id}
            kind={kind}
            item={item}
            run={run}
            press={press}
            dragging={item.id === draggingId}
            consumeDragClick={consumeDragClick}
          />
        ))}
      </ul>
    </section>
  );
}

function ItemRow({
  kind,
  item,
  run,
  press,
  dragging,
  consumeDragClick,
}: {
  kind: CollectionKey;
  item: CollectionItem;
  run: Run;
  press: Press;
  dragging: boolean;
  consumeDragClick: () => boolean;
}) {
  const [editing, setEditing] = useState(false);
  const pending = item.id.startsWith(PENDING_PREFIX);

  function save(formData: FormData) {
    const title = String(formData.get("title") ?? "").trim();
    if (!title) return;
    const note = String(formData.get("note") ?? "").trim() || null;
    setEditing(false);
    run({ type: "update", id: item.id, changes: { title, note } }, () => updateItem(item.id, { title, note }));
  }

  if (editing) {
    return (
      <li className="rounded-2xl bg-surface p-3">
        <form action={save} className="flex flex-col gap-2">
          <input name="title" required maxLength={200} defaultValue={item.title} aria-label="Name" className="input" />
          <textarea name="note" rows={3} defaultValue={item.note ?? ""} placeholder="Note" aria-label="Note" className="input" />
          <div className="flex gap-2">
            <button type="submit" className="btn-primary py-1.5">
              Save
            </button>
            <button type="button" onClick={() => setEditing(false)} className="btn-secondary py-1.5">
              Cancel
            </button>
          </div>
        </form>
      </li>
    );
  }

  return (
    <li
      onPointerDown={(e) => press(e, item)}
      // select-none and the callout setting stop a long press from selecting text instead of dragging.
      className={`group flex cursor-grab items-start gap-2 rounded-2xl bg-surface px-4 py-3 select-none [-webkit-touch-callout:none] ${dragging ? "opacity-40" : ""}`}
    >
      <button
        type="button"
        disabled={pending}
        onClick={() => !consumeDragClick() && setEditing(true)}
        aria-label={`Edit "${item.title}"`}
        className="min-w-0 flex-1 cursor-grab text-left"
      >
        <p className="text-sm leading-snug break-words">{item.title}</p>
        {item.note && <p className="mt-0.5 text-xs whitespace-pre-wrap break-words text-muted">{item.note}</p>}
        <p className="mt-0.5 text-xs text-muted">
          {COLLECTIONS[kind].stamps[item.list]} <When iso={item.list_changed_at ?? item.created_at} />
        </p>
      </button>
      <button
        type="button"
        disabled={pending}
        aria-label={`Delete "${item.title}"`}
        // Pressing × shouldn't start a drag.
        onPointerDown={(e) => e.stopPropagation()}
        onClick={() => run({ type: "delete", id: item.id }, () => deleteItem(item.id))}
        className="shrink-0 px-1 text-lg leading-none text-muted opacity-60 hover:opacity-100 lg:opacity-0 lg:group-hover:opacity-100 lg:focus:opacity-100"
      >
        ×
      </button>
    </li>
  );
}

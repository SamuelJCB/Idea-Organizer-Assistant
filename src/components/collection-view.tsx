"use client";

import { startTransition, useOptimistic, useRef, useState } from "react";
import { addItem, deleteItem, updateItem } from "@/app/actions";
import { COLLECTIONS, LIST_KEYS, type CollectionItem, type CollectionKey, type ListKey } from "@/lib/collections";
import { PENDING_PREFIX } from "@/lib/types";

type Changes = { title?: string; note?: string | null; list?: ListKey };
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

/** One collection's page: three lists side by side, each one stacked on phones. */
export function CollectionView({ kind, items }: { kind: CollectionKey; items: CollectionItem[] }) {
  const [shown, change] = useOptimistic(items, apply);
  // Show the change at once, then save it in the background.
  const run: Run = (c, save) => {
    startTransition(async () => {
      change(c);
      await save();
    });
  };

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-xl font-semibold tracking-tight">{COLLECTIONS[kind].name}</h1>
      <div className="grid gap-6 md:grid-cols-3">
        {LIST_KEYS.map((list) => (
          <ListColumn key={list} kind={kind} list={list} items={shown.filter((i) => i.list === list)} run={run} />
        ))}
      </div>
    </div>
  );
}

function ListColumn({ kind, list, items, run }: { kind: CollectionKey; list: ListKey; items: CollectionItem[]; run: Run }) {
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
    };
    run({ type: "add", item }, () => addItem(kind, list, formData));
  }

  return (
    <section className="flex flex-col gap-2.5">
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
          <ItemRow key={item.id} kind={kind} item={item} run={run} />
        ))}
      </ul>
    </section>
  );
}

function ItemRow({ kind, item, run }: { kind: CollectionKey; item: CollectionItem; run: Run }) {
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
    <li className="group flex items-start gap-2 rounded-2xl bg-surface px-4 py-3">
      <button
        type="button"
        disabled={pending}
        onClick={() => setEditing(true)}
        aria-label={`Edit "${item.title}"`}
        className="min-w-0 flex-1 text-left"
      >
        <p className="text-sm leading-snug break-words">{item.title}</p>
        {item.note && <p className="mt-0.5 text-xs whitespace-pre-wrap break-words text-muted">{item.note}</p>}
      </button>
      <select
        value={item.list}
        disabled={pending}
        aria-label={`Move "${item.title}"`}
        onChange={(e) => {
          const list = e.target.value as ListKey;
          run({ type: "update", id: item.id, changes: { list } }, () => updateItem(item.id, { list }));
        }}
        className="max-w-24 shrink-0 bg-transparent text-xs text-muted focus:outline-none"
      >
        {LIST_KEYS.map((list) => (
          <option key={list} value={list}>
            {COLLECTIONS[kind].lists[list]}
          </option>
        ))}
      </select>
      <button
        type="button"
        disabled={pending}
        aria-label={`Delete "${item.title}"`}
        onClick={() => run({ type: "delete", id: item.id }, () => deleteItem(item.id))}
        className="shrink-0 px-1 text-lg leading-none text-muted opacity-60 hover:opacity-100 lg:opacity-0 lg:group-hover:opacity-100 lg:focus:opacity-100"
      >
        ×
      </button>
    </li>
  );
}

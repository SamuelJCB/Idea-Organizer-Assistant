"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { COLLECTION_KEYS, COLLECTIONS } from "@/lib/collections";
import { markOpeningCollection } from "@/lib/snapshot";

/**
 * One button under the to-do list. Hovering it (or tapping it, on a touch
 * screen) shows Books, Piano and Recipes above it.
 */
export function CollectionBars() {
  const [open, setOpen] = useState(false);
  const outerRef = useRef<HTMLDivElement>(null);
  const lastPointer = useRef("mouse");

  // While open, a tap anywhere else or the Escape key closes it.
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!outerRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div ref={outerRef} className="relative mt-4 shrink-0">
      {/* Hover is tracked on this inner box, which holds the button and the menu, so moving onto the menu keeps it open. */}
      <div
        className="inline-block"
        onPointerEnter={(e) => e.pointerType === "mouse" && setOpen(true)}
        onPointerLeave={(e) => e.pointerType === "mouse" && setOpen(false)}
      >
        {open && (
          // pb-2.5 leaves a see-through gap that still counts as part of the menu.
          <nav aria-label="Library" className="absolute right-0 bottom-full left-0 flex flex-col gap-2.5 pb-2.5">
            {COLLECTION_KEYS.map((key) => (
              <Link
                key={key}
                href={`/${key}`}
                onClick={() => {
                  markOpeningCollection(key);
                  setOpen(false);
                }}
                className="flex items-center justify-between rounded-2xl bg-shelf px-4 py-3 text-sm font-medium shadow-sm transition-colors hover:bg-shelf-hover"
              >
                {COLLECTIONS[key].name}
                <span aria-hidden className="text-muted">
                  ›
                </span>
              </Link>
            ))}
          </nav>
        )}
        <button
          type="button"
          aria-expanded={open}
          onPointerDown={(e) => {
            lastPointer.current = e.pointerType;
          }}
          // A mouse already opened it by hovering; taps and the keyboard open and close it here.
          onClick={() => lastPointer.current !== "mouse" && setOpen(!open)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") lastPointer.current = "keyboard";
          }}
          className="rounded-full bg-shelf px-4 py-2 text-sm font-medium transition-colors hover:bg-shelf-hover"
        >
          Library
        </button>
      </div>
    </div>
  );
}

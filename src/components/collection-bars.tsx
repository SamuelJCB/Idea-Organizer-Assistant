"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { COLLECTION_KEYS, COLLECTIONS } from "@/lib/collections";
import { markOpeningCollection } from "@/lib/snapshot";

/** How far the small circles sit from the middle of the button, in pixels. */
const SPREAD = 100;
/** Where each small circle sits: straight up, up and to the right, then to the right. */
const ANGLES = [90, 45, 0];

/**
 * A round button under the to-do list. Hovering it (or tapping it, on a touch
 * screen) fans Books, Piano and Recipes out around it.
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
    <div ref={outerRef} className="mt-4 shrink-0">
      {/* Hover is tracked on this box, which holds the button and the small circles. */}
      <div
        className="relative z-10 size-12"
        onPointerEnter={(e) => e.pointerType === "mouse" && setOpen(true)}
        onPointerLeave={(e) => e.pointerType === "mouse" && setOpen(false)}
      >
        {/* An invisible disc under the circles, so the mouse can cross the gaps without closing them. */}
        {open && (
          <div
            aria-hidden
            className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full"
            style={{ width: SPREAD * 2 + 80, height: SPREAD * 2 + 80 }}
          />
        )}

        <nav aria-label="Library">
          {COLLECTION_KEYS.map((key, i) => {
            const angle = (ANGLES[i] * Math.PI) / 180;
            const x = open ? Math.cos(angle) * SPREAD : 0;
            const y = open ? -Math.sin(angle) * SPREAD : 0;
            return (
              <Link
                key={key}
                href={`/${key}`}
                tabIndex={open ? 0 : -1}
                aria-hidden={!open}
                onClick={() => {
                  markOpeningCollection(key);
                  setOpen(false);
                }}
                className={`absolute top-1/2 left-1/2 flex size-16 items-center justify-center rounded-full bg-shelf text-xs font-medium shadow-sm transition duration-200 ease-out hover:bg-shelf-hover ${
                  open ? "opacity-100" : "pointer-events-none opacity-0"
                }`}
                style={{
                  transform: `translate(-50%, -50%) translate(${x}px, ${y}px) scale(${open ? 1 : 0.4})`,
                  // Each circle starts a moment after the one before, so they fan out in turn.
                  transitionDelay: open ? `${i * 40}ms` : "0ms",
                }}
              >
                {COLLECTIONS[key].name}
              </Link>
            );
          })}
        </nav>

        <button
          type="button"
          aria-expanded={open}
          aria-label="Library: books, piano and recipes"
          title="Library"
          onPointerDown={(e) => {
            lastPointer.current = e.pointerType;
          }}
          // A mouse already opened it by hovering; taps and the keyboard open and close it here.
          onClick={() => lastPointer.current !== "mouse" && setOpen(!open)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") lastPointer.current = "keyboard";
          }}
          className="relative flex size-12 items-center justify-center rounded-full bg-shelf text-foreground transition-colors hover:bg-shelf-hover"
        >
          {/* An open book. */}
          <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M12 6.5C10.5 5.3 8.4 4.75 4 4.75v13c4.4 0 6.5.55 8 1.75 1.5-1.2 3.6-1.75 8-1.75v-13c-4.4 0-6.5.55-8 1.75zM12 6.5v13" />
          </svg>
        </button>
      </div>
    </div>
  );
}

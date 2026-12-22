"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { COLLECTION_KEYS, COLLECTIONS } from "@/lib/collections";
import { markOpeningCollection } from "@/lib/snapshot";

/** How far the small circles sit from the middle of the button, in pixels. */
const SPREAD = 90;
/**
 * Where each small circle sits, in degrees (90 is straight up, 0 is to the right).
 * A wide arc, 45° apart, centred on up-and-right, keeps the circles close to the button without touching.
 */
const ANGLES = [112.5, 67.5, 22.5, -22.5];
/** What the small circles open, in fan order. */
const LINKS = [
  { href: "/ideas", name: "Ideas", key: null },
  ...COLLECTION_KEYS.map((key) => ({ href: `/${key}`, name: COLLECTIONS[key].name, key })),
];
/** Half the button's width: the button's middle stays at least this far inside the screen. */
const BUTTON_RADIUS = 24;
/** The small circles' middles stay at least this far inside the screen. */
const CIRCLE_EDGE = 40;
/** Moving further than this while pressing counts as a drag, not a click. */
const DRAG_START_PX = 6;
/** This device's chosen spot, saved in the browser. */
const SPOT_KEY = "nova-library-spot";

/** Where the button sits, as fractions of the screen's width and height, so it keeps its place when the window resizes. */
type Spot = { x: number; y: number };

// --- Reading and saving the spot -------------------------------------------

const spotListeners = new Set<() => void>();

function readSpot(): string | null {
  try {
    return localStorage.getItem(SPOT_KEY);
  } catch {
    // Storage can be unavailable, e.g. in a private window. The button then stays in its usual place.
    return null;
  }
}

function saveSpot(spot: Spot) {
  try {
    localStorage.setItem(SPOT_KEY, JSON.stringify(spot));
  } catch {
    // Not saved, but the button still moves for now.
  }
  spotListeners.forEach((listener) => listener());
}

function parseSpot(raw: string | null): Spot | null {
  if (!raw) return null;
  try {
    const { x, y } = JSON.parse(raw) as Partial<Spot>;
    return typeof x === "number" && typeof y === "number" ? { x, y } : null;
  } catch {
    return null;
  }
}

function subscribeSpot(listener: () => void) {
  spotListeners.add(listener);
  return () => spotListeners.delete(listener);
}

/** The window's size as "width x height", so the button redraws when it changes. */
function subscribeWindow(listener: () => void) {
  window.addEventListener("resize", listener);
  return () => window.removeEventListener("resize", listener);
}
const windowSize = () => `${window.innerWidth}x${window.innerHeight}`;

// --- Geometry -----------------------------------------------------------------

/** Keeps the button's middle on screen. */
function clampToScreen(x: number, y: number) {
  return {
    x: Math.min(Math.max(x, BUTTON_RADIUS), window.innerWidth - BUTTON_RADIUS),
    y: Math.min(Math.max(y, BUTTON_RADIUS), window.innerHeight - BUTTON_RADIUS),
  };
}

const toRadians = (degrees: number) => (degrees * Math.PI) / 180;

/** How far apart two directions are, in degrees, going the short way round. */
const angleGap = (a: number, b: number) => Math.abs((((a - b) % 360) + 540) % 360 - 180);

/** Where each small circle's middle lands, relative to the button's middle, for a set of directions. */
const offsets = (angles: number[], spread = SPREAD) =>
  angles.map((a) => ({ x: Math.cos(toRadians(a)) * spread, y: -Math.sin(toRadians(a)) * spread }));

/** The distance between neighbouring circles' middles in the usual fan; kept the same when the fan has to change shape. */
const NEIGHBOUR_DISTANCE = 2 * SPREAD * Math.sin(toRadians(Math.abs(ANGLES[0] - ANGLES[1]) / 2));
/** How much further out the circles may go when the usual fan doesn't fit, e.g. in a corner. */
const MAX_EXTRA_SPREAD = 80;

/**
 * Where the small circles go around a button whose middle is at (cx, cy), relative to it.
 * The usual fan if it fits on screen. Otherwise, near an edge or corner, the fan turns to face
 * the middle of the screen, and if it still doesn't fit it moves outward and narrows, keeping
 * the same gap between circles so they never overlap. Any circle still off screen is nudged back on.
 */
function fanOffsets(cx: number, cy: number, width: number, height: number) {
  // How far a set of circles would stick out past the screen's edges, in pixels.
  const overflow = (spots: { x: number; y: number }[]) =>
    spots.reduce((sum, o) => {
      const x = cx + o.x;
      const y = cy + o.y;
      return (
        sum +
        Math.max(0, CIRCLE_EDGE - x) +
        Math.max(0, x - (width - CIRCLE_EDGE)) +
        Math.max(0, CIRCLE_EDGE - y) +
        Math.max(0, y - (height - CIRCLE_EDGE))
      );
    }, 0);

  let best = offsets(ANGLES);
  if (overflow(best) > 0) {
    // The direction from the button toward the middle of the screen. Screen y grows downward, hence the minus.
    const toward = (Math.atan2(-(height / 2 - cy), width / 2 - cx) * 180) / Math.PI;
    // Every 15°, the ones facing the middle of the screen tried first.
    const directions = Array.from({ length: 24 }, (_, i) => i * 15).sort(
      (a, b) => angleGap(a, toward) - angleGap(b, toward),
    );
    let least = Infinity;
    search: for (let spread = SPREAD; spread <= SPREAD + MAX_EXTRA_SPREAD; spread += 10) {
      // Further out, the circles need less of a turn between them to stay the same distance apart.
      const step = 2 * Math.asin(NEIGHBOUR_DISTANCE / (2 * spread)) * (180 / Math.PI);
      for (const middle of directions) {
        const angles = ANGLES.map((_, i) => middle + ((ANGLES.length - 1) / 2 - i) * step);
        const spots = offsets(angles, spread);
        const out = overflow(spots);
        if (out < least) {
          least = out;
          best = spots;
        }
        // The closest fan that fits wins.
        if (out === 0) break search;
      }
    }
  }
  return best.map((o) => ({
    x: Math.min(Math.max(cx + o.x, CIRCLE_EDGE), width - CIRCLE_EDGE) - cx,
    y: Math.min(Math.max(cy + o.y, CIRCLE_EDGE), height - CIRCLE_EDGE) - cy,
  }));
}

/**
 * A round button, under the to-do list until you drag it somewhere else.
 * Hovering it (or tapping it, on a touch screen) fans Ideas, Books, Piano and Recipes out around it.
 */
export function CollectionBars() {
  const [open, setOpen] = useState(false);
  /** Where the button's middle is while it's being dragged, in pixels. */
  const [dragAt, setDragAt] = useState<{ x: number; y: number } | null>(null);
  const outerRef = useRef<HTMLDivElement>(null);
  const lastPointer = useRef("mouse");
  const press = useRef<{ id: number; x: number; y: number; dragging: boolean } | null>(null);
  const justDragged = useRef(false);

  const spot = parseSpot(useSyncExternalStore(subscribeSpot, readSpot, () => null));
  const size = useSyncExternalStore(subscribeWindow, windowSize, () => null);

  // The button's middle in pixels, or null while it's in its usual place under the to-do list.
  const center = useMemo(() => {
    if (dragAt) return dragAt;
    if (!spot || !size) return null;
    const [width, height] = size.split("x").map(Number);
    return clampToScreen(spot.x * width, spot.y * height);
  }, [dragAt, spot, size]);

  const spots = useMemo(() => {
    if (!center || !size) return offsets(ANGLES);
    const [width, height] = size.split("x").map(Number);
    return fanOffsets(center.x, center.y, width, height);
  }, [center, size]);

  /** How far the furthest circle's middle is from the button's middle. */
  const reach = Math.max(...spots.map((o) => Math.hypot(o.x, o.y)));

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
    <div
      ref={outerRef}
      // Once moved, the button floats over the page at its saved spot.
      className={center ? "fixed z-40" : "mt-4 shrink-0"}
      style={center ? { left: center.x - BUTTON_RADIUS, top: center.y - BUTTON_RADIUS } : undefined}
    >
      {/* Hover is tracked on this box, which holds the button and the small circles. */}
      <div
        className="relative z-10 size-12"
        onPointerEnter={(e) => e.pointerType === "mouse" && !press.current && setOpen(true)}
        onPointerLeave={(e) => e.pointerType === "mouse" && !press.current && setOpen(false)}
      >
        {/* An invisible disc under the circles, so the mouse can cross the gaps without closing them. */}
        {open && (
          <div
            aria-hidden
            className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full"
            // Reaches past the furthest circle, which is further out in a corner.
            style={{ width: reach * 2 + 80, height: reach * 2 + 80 }}
          />
        )}

        <nav aria-label="Library">
          {LINKS.map((link, i) => {
            const x = open ? spots[i].x : 0;
            const y = open ? spots[i].y : 0;
            return (
              <Link
                key={link.href}
                href={link.href}
                tabIndex={open ? 0 : -1}
                aria-hidden={!open}
                onClick={() => {
                  if (link.key) markOpeningCollection(link.key);
                  setOpen(false);
                }}
                className={`absolute top-1/2 left-1/2 flex size-14 items-center justify-center rounded-full bg-shelf text-xs font-medium shadow-sm transition duration-200 ease-out hover:bg-shelf-hover ${
                  open ? "opacity-100" : "pointer-events-none opacity-0"
                }`}
                style={{
                  transform: `translate(-50%, -50%) translate(${x}px, ${y}px) scale(${open ? 1 : 0.4})`,
                  // Each circle starts a moment after the one before, so they fan out in turn.
                  transitionDelay: open ? `${i * 40}ms` : "0ms",
                }}
              >
                {link.name}
              </Link>
            );
          })}
        </nav>

        <button
          type="button"
          aria-expanded={open}
          aria-label="Library: ideas, books, piano and recipes. Drag to move."
          title="Library"
          onPointerDown={(e) => {
            if (e.button !== 0) return;
            lastPointer.current = e.pointerType;
            justDragged.current = false;
            press.current = { id: e.pointerId, x: e.clientX, y: e.clientY, dragging: false };
            // Keeps receiving the pointer's moves even when it slides off the button.
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            const held = press.current;
            if (!held || held.id !== e.pointerId) return;
            if (!held.dragging) {
              if (Math.hypot(e.clientX - held.x, e.clientY - held.y) < DRAG_START_PX) return;
              held.dragging = true;
              setOpen(false);
            }
            setDragAt(clampToScreen(e.clientX, e.clientY));
          }}
          onPointerUp={(e) => {
            const held = press.current;
            press.current = null;
            if (!held?.dragging) return;
            const at = clampToScreen(e.clientX, e.clientY);
            saveSpot({ x: at.x / window.innerWidth, y: at.y / window.innerHeight });
            setDragAt(null);
            // Letting go also counts as a click; this stops that click from opening the menu.
            justDragged.current = true;
          }}
          onPointerCancel={() => {
            press.current = null;
            setDragAt(null);
          }}
          onClick={() => {
            if (justDragged.current) {
              justDragged.current = false;
              return;
            }
            // A mouse opens it (hovering may not have, e.g. right after moving it); a tap or the keyboard toggles it.
            setOpen(lastPointer.current === "mouse" ? true : !open);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") lastPointer.current = "keyboard";
          }}
          className={`relative flex size-12 touch-none items-center justify-center rounded-full bg-shelf text-foreground transition-colors hover:bg-shelf-hover ${
            dragAt ? "cursor-grabbing shadow-lg" : "cursor-grab"
          }`}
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

import { STALE_DAYS, LIVE_STATUSES, type Project, type Status } from "@/lib/types";

const DAY = 24 * 60 * 60 * 1000;

export function daysSince(iso: string, now: number): number {
  return Math.floor((now - new Date(iso).getTime()) / DAY);
}

/** Short, phone-friendly age: "today", "3d ago", "2w ago", "5mo ago". */
export function ageLabel(iso: string, now: number): string {
  const days = daysSince(iso, now);
  if (days < 1) return "today";
  if (days < 14) return `${days}d ago`;
  if (days < 60) return `${Math.floor(days / 7)}w ago`;
  if (days < 365) return `${Math.floor(days / 30)}mo ago`;
  return `${Math.floor(days / 365)}y ago`;
}

/** How long something has lasted: "less than a day", "3 days", "2 weeks", "4 months", "1 year". */
export function durationLabel(iso: string, now: number): string {
  const days = daysSince(iso, now);
  const plural = (n: number, unit: string) => `${n} ${unit}${n === 1 ? "" : "s"}`;
  if (days < 1) return "less than a day";
  if (days < 14) return plural(days, "day");
  if (days < 60) return plural(Math.floor(days / 7), "week");
  if (days < 365) return plural(Math.floor(days / 30), "month");
  return plural(Math.floor(days / 365), "year");
}

/** How a status reads before "for 3 weeks" or before a date. */
export const STATUS_WORDS: Record<Status, string> = {
  raw: "Raw idea",
  exploring: "Exploring",
  active: "Active",
  parked: "Parked",
  done: "Completed",
  killed: "Thrown away",
};

/** When a project entered its status. Before the timestamps SQL, its creation date stands in. */
export function statusSince(project: Pick<Project, "status_changed_at" | "created_at">): string {
  return project.status_changed_at ?? project.created_at;
}

/** Flag live projects that have gone quiet. Parked/done/killed are quiet on purpose. */
export function isStale(project: Pick<Project, "status" | "last_touched">, now: number): boolean {
  return LIVE_STATUSES.includes(project.status) && daysSince(project.last_touched, now) >= STALE_DAYS;
}

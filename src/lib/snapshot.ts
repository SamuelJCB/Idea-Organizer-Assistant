import { useSyncExternalStore } from "react";
import type { CollectionKey } from "@/lib/collections";
import { LIVE_STATUSES, type DashboardData, type Project } from "@/lib/types";

/**
 * The last data this tab saw, kept in memory only. Pages show it immediately
 * while the fresh version loads, so a click never waits on the database.
 */
let dashboard: DashboardData | null = null;
let openProjectId: string | null = null;
let openCollection: CollectionKey | null = null;

export function rememberDashboard(data: DashboardData) {
  dashboard = data;
}

export function rememberProject(project: Project) {
  if (!dashboard) return;
  replaceProjects((all) => all.map((p) => (p.id === project.id ? project : p)));
}

export function forgetProject(id: string) {
  replaceProjects((all) => all.filter((p) => p.id !== id));
}

/** Call just before opening a project, so its page knows what to show first. */
export function markOpening(id: string) {
  openProjectId = id;
}

/** Call just before opening Books, Piano or Recipes. */
export function markOpeningCollection(key: CollectionKey) {
  openCollection = key;
}

export function clearSnapshot() {
  dashboard = null;
  openProjectId = null;
  openCollection = null;
}

function replaceProjects(change: (all: Project[]) => Project[]) {
  if (!dashboard) return;
  const all = change([...dashboard.live, ...dashboard.archived]);
  dashboard = {
    ...dashboard,
    live: all.filter((p) => LIVE_STATUSES.includes(p.status)),
    archived: all.filter((p) => !LIVE_STATUSES.includes(p.status)),
  };
}

const noSubscribe = () => () => {};

export function useLastDashboard() {
  return useSyncExternalStore(noSubscribe, () => dashboard, () => null);
}

export function useOpeningCollection() {
  return useSyncExternalStore(noSubscribe, () => openCollection, () => null);
}

export function useOpeningProject() {
  return useSyncExternalStore(
    noSubscribe,
    () => [...(dashboard?.live ?? []), ...(dashboard?.archived ?? [])].find((p) => p.id === openProjectId) ?? null,
    () => null,
  );
}

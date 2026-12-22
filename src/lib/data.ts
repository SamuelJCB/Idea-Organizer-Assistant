import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import type { CollectionItem, CollectionKey } from "@/lib/collections";
import { cleanOrder, LIVE_STATUSES, STATUS_ORDER, type DashboardData, type Idea, type Project, type ProjectLog } from "@/lib/types";

/**
 * Returns a Supabase client plus the verified user id, or sends the visitor
 * to /login. Every read and write goes through this, so each one checks the
 * session itself instead of trusting the proxy alone.
 */
export async function requireUser() {
  // Per-request work: Supabase checks the login's expiry against the clock.
  await connection();
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) redirect("/login");
  return { supabase, userId };
}

/**
 * Everything the dashboard needs. Projects are split into live
 * (active/exploring/raw) and archived (parked/done/killed), each sorted by
 * status, then most recently touched.
 */
export async function getDashboard(): Promise<DashboardData> {
  const { supabase } = await requireUser();
  const [projectsRes, todosRes, orderRes, itemsRes, ideasRes] = await Promise.all([
    supabase.from("projects").select("*").order("last_touched", { ascending: false }),
    supabase.from("todos").select("*").order("created_at", { ascending: true }),
    supabase.from("project_order").select("ids").maybeSingle(),
    supabase.from("collection_items").select("*").order("created_at", { ascending: true }),
    supabase.from("ideas").select("*").order("created_at", { ascending: false }),
  ]);
  if (projectsRes.error) throw new Error(`Could not load projects: ${projectsRes.error.message}`);
  if (todosRes.error) throw new Error(`Could not load to-dos: ${todosRes.error.message}`);

  let order = orderRes.data?.ids ?? [];
  if (!orderRes.data) {
    const { data: account } = await supabase.auth.getUser();
    order = cleanOrder(account.user?.user_metadata?.board_order);
  }

  const rank = (p: Project) => STATUS_ORDER.indexOf(p.status);
  const sorted = [...projectsRes.data].sort((a, b) => rank(a) - rank(b));
  return {
    live: sorted.filter((p) => LIVE_STATUSES.includes(p.status)),
    archived: sorted.filter((p) => !LIVE_STATUSES.includes(p.status)),
    todos: todosRes.data,
    // Until the collections table is set up, the sections are just empty.
    items: itemsRes.data ?? [],
    // The same for ideas, so the Ideas page can open instantly from this copy.
    ideas: ideasRes.data ?? [],
    order,
    now: Date.now(),
  };
}

/** All ideas, newest first, or null if the ideas table isn't set up yet. */
export async function getIdeas(): Promise<Idea[] | null> {
  const { supabase } = await requireUser();
  const { data, error } = await supabase.from("ideas").select("*").order("created_at", { ascending: false });
  if (error?.code === "PGRST205") return null;
  if (error) throw new Error(`Could not load ideas: ${error.message}`);
  return data;
}

/** One section's items, oldest first, or null if its table isn't set up yet. */
export async function getCollection(collection: CollectionKey): Promise<CollectionItem[] | null> {
  const { supabase } = await requireUser();
  const { data, error } = await supabase
    .from("collection_items")
    .select("*")
    .eq("collection", collection)
    .order("created_at", { ascending: true });
  if (error?.code === "PGRST205") return null;
  if (error) throw new Error(`Could not load ${collection}: ${error.message}`);
  return data;
}

export async function getProjectWithLogs(
  id: string,
): Promise<{ project: Project; logs: ProjectLog[]; now: number }> {
  const { supabase } = await requireUser();
  const [projectRes, logsRes] = await Promise.all([
    supabase.from("projects").select("*").eq("id", id).maybeSingle(),
    supabase
      .from("project_logs")
      .select("*")
      .eq("project_id", id)
      .order("created_at", { ascending: false }),
  ]);
  // A malformed id comes back as an error from Postgres; treat it as missing.
  if (projectRes.error?.code === "22P02") notFound();
  if (projectRes.error) throw new Error(`Could not load project: ${projectRes.error.message}`);
  if (!projectRes.data) notFound();
  if (logsRes.error) throw new Error(`Could not load log: ${logsRes.error.message}`);
  return { project: projectRes.data, logs: logsRes.data, now: Date.now() };
}

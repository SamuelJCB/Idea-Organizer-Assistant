"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/data";
import { isCollection, isList, type ListKey } from "@/lib/collections";
import { cleanOrder, isStatus, type Status } from "@/lib/types";

const MAX_TITLE = 200;
const MAX_TEXT = 20_000;

function text(formData: FormData, field: string, max = MAX_TEXT): string {
  const value = formData.get(field);
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function orNull(value: string): string | null {
  return value === "" ? null : value;
}

export async function createProject(formData: FormData): Promise<void> {
  const title = text(formData, "title", MAX_TITLE);
  if (!title) return;
  const { supabase, userId } = await requireUser();
  const { error } = await supabase.from("projects").insert({ title, user_id: userId });
  if (error) throw new Error(`Could not create project: ${error.message}`);
  refresh();
}

export type SaveState = { ok: boolean; message: string } | null;

export async function updateProject(
  id: string,
  _prev: SaveState,
  formData: FormData,
): Promise<SaveState> {
  const title = text(formData, "title", MAX_TITLE);
  if (!title) return { ok: false, message: "Title can't be empty." };

  const { supabase } = await requireUser();
  const { error } = await supabase
    .from("projects")
    .update({
      title,
      domain: orNull(text(formData, "domain", 100)),
      next_action: orNull(text(formData, "next_action")),
      notes: orNull(text(formData, "notes")),
    })
    .eq("id", id);
  if (error) return { ok: false, message: error.message };
  refresh();
  return { ok: true, message: "Saved" };
}

export async function setStatus(id: string, status: Status): Promise<void> {
  if (!isStatus(status)) throw new Error("Unknown status");
  const { supabase } = await requireUser();
  const { error } = await supabase.from("projects").update({ status }).eq("id", id);
  if (error) throw new Error(`Could not change status: ${error.message}`);
  refresh();
}

/**
 * Saves a drag on the board. The inner ring means active; leaving it makes a
 * project exploring. Positions live in their own table so moves don't count as work.
 */
export async function moveProject(
  id: string,
  ring: "inner" | "outer" | "corner",
  ids: string[],
): Promise<void> {
  const { supabase, userId } = await requireUser();
  const status = { inner: "active", outer: "exploring", corner: "raw" }[ring] as Status | undefined;
  if (!status) throw new Error("Unknown board ring");
  // Only live projects move, and a project already in this ring keeps its row untouched.
  const { error } = await supabase
    .from("projects")
    .update({ status })
    .eq("id", id)
    .in("status", ["raw", "exploring", "active"])
    .neq("status", status);
  if (error) throw new Error(`Could not move project: ${error.message}`);

  const order = cleanOrder(ids);
  const { error: orderError } = await supabase
    .from("project_order")
    .upsert({ user_id: userId, ids: order, updated_at: new Date().toISOString() });
  if (orderError) {
    // Without the project_order table, the position is kept on the user's account instead.
    const { error: accountError } = await supabase.auth.updateUser({ data: { board_order: order } });
    if (accountError) console.error("Could not save board order", accountError.message);
  }
  refresh();
}

export async function addLog(projectId: string, formData: FormData): Promise<void> {
  const body = text(formData, "body");
  if (!body) return;
  const { supabase, userId } = await requireUser();
  const { error } = await supabase
    .from("project_logs")
    .insert({ project_id: projectId, body, user_id: userId });
  if (error) throw new Error(`Could not add log entry: ${error.message}`);
  refresh();
}

export async function deleteProject(id: string): Promise<void> {
  const { supabase } = await requireUser();
  const { error } = await supabase.from("projects").delete().eq("id", id);
  if (error) throw new Error(`Could not delete project: ${error.message}`);
  redirect("/");
}

export async function signOut(): Promise<void> {
  const { supabase } = await requireUser();
  await supabase.auth.signOut();
  // Tells the login page not to open Touch ID right after signing out.
  redirect("/login?signedout=1");
}

// ---------------------------------------------------------------------------
// Books, piano and recipes
// ---------------------------------------------------------------------------

export async function addItem(collection: string, list: string, formData: FormData): Promise<void> {
  if (!isCollection(collection) || !isList(list)) throw new Error("Unknown section");
  const title = text(formData, "title", MAX_TITLE);
  if (!title) return;
  const { supabase, userId } = await requireUser();
  const { error } = await supabase.from("collection_items").insert({ collection, list, title, user_id: userId });
  if (error) throw new Error(`Could not add: ${error.message}`);
  refresh();
}

export async function updateItem(
  id: string,
  changes: { title?: string; note?: string | null; list?: string },
): Promise<void> {
  // Anyone can call an action with any values, so each field is checked here.
  const update: { title?: string; note?: string | null; list?: ListKey } = {};
  if (typeof changes.title === "string") {
    const title = changes.title.trim().slice(0, MAX_TITLE);
    if (!title) throw new Error("Name can't be empty.");
    update.title = title;
  }
  if (changes.note === null || typeof changes.note === "string") {
    update.note = changes.note?.trim().slice(0, MAX_TEXT) || null;
  }
  if (changes.list !== undefined) {
    if (!isList(changes.list)) throw new Error("Unknown list");
    update.list = changes.list;
  }
  const { supabase } = await requireUser();
  const { error } = await supabase.from("collection_items").update(update).eq("id", id);
  if (error) throw new Error(`Could not save: ${error.message}`);
  refresh();
}

export async function deleteItem(id: string): Promise<void> {
  const { supabase } = await requireUser();
  const { error } = await supabase.from("collection_items").delete().eq("id", id);
  if (error) throw new Error(`Could not delete: ${error.message}`);
  refresh();
}

// ---------------------------------------------------------------------------
// Ideas
// ---------------------------------------------------------------------------

export async function addIdea(formData: FormData): Promise<void> {
  const body = text(formData, "body");
  if (!body) return;
  const { supabase, userId } = await requireUser();
  const { error } = await supabase.from("ideas").insert({ body, user_id: userId });
  if (error) throw new Error(`Could not save idea: ${error.message}`);
  refresh();
}

export async function updateIdea(id: string, changes: { body?: string; done?: boolean }): Promise<void> {
  // Anyone can call an action with any values, so each field is checked here.
  const update: { body?: string; done_at?: string | null } = {};
  if (typeof changes.body === "string") {
    const body = changes.body.trim().slice(0, MAX_TEXT);
    if (!body) throw new Error("An idea can't be empty.");
    update.body = body;
  }
  if (typeof changes.done === "boolean") update.done_at = changes.done ? new Date().toISOString() : null;
  const { supabase } = await requireUser();
  const { error } = await supabase.from("ideas").update(update).eq("id", id);
  if (error) throw new Error(`Could not save idea: ${error.message}`);
  refresh();
}

export async function deleteIdea(id: string): Promise<void> {
  const { supabase } = await requireUser();
  const { error } = await supabase.from("ideas").delete().eq("id", id);
  if (error) throw new Error(`Could not delete idea: ${error.message}`);
  refresh();
}

/** Turns an idea into a new "raw idea" project, then opens it. The first line becomes the title. */
export async function ideaToProject(id: string): Promise<void> {
  const { supabase, userId } = await requireUser();
  const { data: idea, error: readError } = await supabase.from("ideas").select("body").eq("id", id).maybeSingle();
  if (readError) throw new Error(`Could not read idea: ${readError.message}`);
  if (!idea) return;

  const title = idea.body.split("\n")[0].trim().slice(0, MAX_TITLE);
  // The whole text goes into the project's notes, unless the title already holds all of it.
  const notes = idea.body.trim() === title ? null : idea.body;
  const { data: project, error } = await supabase
    .from("projects")
    .insert({ title, notes, user_id: userId })
    .select("id")
    .single();
  if (error) throw new Error(`Could not create project: ${error.message}`);

  await supabase.from("ideas").delete().eq("id", id);
  redirect(`/projects/${project.id}`);
}

// ---------------------------------------------------------------------------
// To-dos
// ---------------------------------------------------------------------------

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export async function addTodo(formData: FormData): Promise<void> {
  const body = text(formData, "body", 500);
  if (!body) return;
  const due = text(formData, "due_date", 10);
  const { supabase, userId } = await requireUser();
  const { error } = await supabase.from("todos").insert({
    body,
    due_date: DATE_RE.test(due) ? due : null,
    user_id: userId,
  });
  if (error) throw new Error(`Could not add to-do: ${error.message}`);
  refresh();
}

export async function setTodoDone(id: string, done: boolean): Promise<void> {
  const { supabase } = await requireUser();
  const { error } = await supabase
    .from("todos")
    .update({ done, done_at: done ? new Date().toISOString() : null })
    .eq("id", id);
  if (error) throw new Error(`Could not update to-do: ${error.message}`);
  refresh();
}

export async function deleteTodo(id: string): Promise<void> {
  const { supabase } = await requireUser();
  const { error } = await supabase.from("todos").delete().eq("id", id);
  if (error) throw new Error(`Could not delete to-do: ${error.message}`);
  refresh();
}
